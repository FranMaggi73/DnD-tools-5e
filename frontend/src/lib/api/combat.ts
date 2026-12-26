import {byInitiative,publicCombatant,publicState,publicTurn,stepTurn,creatureSpec,templateCreatures,type CreatureSpec} from '$lib/rules/tablePlay';
import { challenge, monsterDefenses, monsterInitiative, monsterLegendary, type Defenses } from '$lib/rules/monsters';
import { creaturesApi, getCreature } from './creatures';
import { isOwn } from '$lib/rules/creatures';
import { CatalogMissing, missingSheetNote } from '$lib/rules/catalogMissing';
import {logActivity} from './activity';
import { combatActionsApi } from './combatActions';
import { collection, deleteField, doc, getDocs, query, runTransaction, Timestamp, serverTimestamp, setDoc, where, type Transaction } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { encodeSkills, fromDoc, list, read, writePublicCharacter } from './firestore';
import type { Campaign, Character, Combatant, Encounter, EncounterTurn } from '$lib/types';
import { savedStep, undoneEvent, type StepEvent } from '$lib/rules/activity';
import { changeOf, conditionStep, healthStep, leaving, pushUndo, readUndo, returning, revert, turnPoint, type RosterChange, type Tracked, type UndoChange, type UndoStep } from '$lib/rules/undo';
import { armorOf } from '$lib/rules/forms';
import { m } from '$lib/i18n';
import { errorText } from '$lib/i18n/errors';
import { advanceEffects, applyHealthAction, creatureFalls, encodeRules, encodeSheetRules, normalizeHealth, normalizeRules, type HealthAction, type HealthState, type ConditionName, type DamageType, type TimedEffect } from '$lib/rules/2024';

const now = () => Timestamp.now();
/** Título para los jugadores cuando el DM no eligió mostrar el nombre del encuentro. */
export const PUBLIC_TITLE = 'Combate';

// El turno real, con las criaturas ocultas incluidas, vive en `encounter_turns` y solo lo lee el DM.
// `encounters` lo leen todos: guarda nada más que el turno que los jugadores pueden ver.
const turnRef = (id: string) => doc(db, 'encounter_turns', id);
async function active(tx: Transaction, id: string) {
  const encounter = fromDoc<Encounter>(await tx.get(doc(db, 'encounters', id)));
  const campaign = fromDoc<Campaign & { activeEncounterId?: string }>(await tx.get(doc(db, 'events', encounter.campaignId)));
  if (!encounter.isActive || campaign.activeEncounterId !== id) throw new Error(m.combat.errors.ended);
  const snapshot = await tx.get(turnRef(id));
  // Los encuentros anteriores guardaban todo en el documento público.
  const turn: EncounterTurn = snapshot.exists() ? fromDoc<EncounterTurn>(snapshot) : {
    id, encounterId: id, title: encounter.name, round: encounter.round, turnIndex: encounter.turnIndex || 0,
    activeCombatantId: encounter.activeCombatantId || '', rosterVersion: encounter.rosterVersion || 0, started: true };
  return { encounter, turn, saved: snapshot.exists() };
}
/** Suma un paso a los que el DM puede deshacer. */
function remember(tx: Transaction, { turn, saved }: { turn: EncounterTurn; saved: boolean }, step: { id: string; event: StepEvent; fighters: (UndoChange | null)[] }) {
  const undoJson = pushUndo(turn.undoJson, { ...step, label: savedStep(step.event) });
  if (saved && undoJson !== (turn.undoJson || '[]')) tx.update(turnRef(turn.encounterId), { undoJson, updatedAt: now() });
}
const stepId = () => doc(collection(db, 'encounter_turns')).id;
async function roster(id: string) {
  // Every roster mutation also writes the turn's rosterVersion. Reading the
  // turn first makes concurrent additions/removals retry the transaction.
  const snapshot = await getDocs(query(collection(db, 'combatants'), where('encounterId', '==', id)));
  return snapshot.docs.map(entry => fromDoc<Combatant>(entry)).sort(byInitiative);
}
function indexOfTurn(fighters: Combatant[], turn: EncounterTurn) {
  const index = fighters.findIndex(entry => entry.id === turn.activeCombatantId);
  return index >= 0 ? index : fighters.length ? turn.turnIndex % fighters.length : 0;
}
function turnAfter(before: Combatant[], after: Combatant[], turn: EncounterTurn): EncounterTurn {
  const rosterVersion = turn.rosterVersion + 1;
  // Hasta que alguien pasa el primer turno, empieza el de mayor iniciativa, sin importar en qué orden se agregaron.
  if (!turn.started || !before.length) {
    const first = after.length ? stepTurn(after, after.length - 1, 0) : { index: 0 };
    return { ...turn, rosterVersion, turnIndex: first.index, activeCombatantId: after[first.index]?.id || '' };
  }
  const index = indexOfTurn(before, turn);
  const id = before[index].id;
  const preserved = after.findIndex(entry => entry.id === id);
  if (preserved >= 0) return { ...turn, rosterVersion, turnIndex: preserved, activeCombatantId: id };
  if (!after.length) return { ...turn, rosterVersion, turnIndex: 0, activeCombatantId: '' };
  // Se fue el que tenía el turno: sigue el que ocupó su lugar, salvo que esté muerto.
  const next = stepTurn(after, index - 1 < 0 ? after.length - 1 : index - 1, index - 1 < 0 ? turn.round - 1 : turn.round);
  return { ...turn, rosterVersion, turnIndex: next.index, round: next.round, activeCombatantId: after[next.index].id };
}
/** El turno que queda al cambiar quiénes pelean o en qué orden, con el paso para volver atrás. */
function turnWith(before: Combatant[], after: Combatant[], turn: EncounterTurn, step: { id?: string; event: StepEvent; roster: RosterChange }): EncounterTurn {
  const next = turnAfter(before, after, turn);
  return { ...next, undoJson: pushUndo(turn.undoJson, { id: step.id || stepId(), label: savedStep(step.event), event: step.event, roster: step.roster, fighters: [], turn: [turnPoint(turn), turnPoint(next)] }) };
}
/** Vuelve atrás una alta, una baja o un cambio de iniciativa. */
async function undoRoster(tx: Transaction, { encounter, turn }: { encounter: Encounter; turn: EncounterTurn }, steps: UndoStep[]) {
  const step = steps.at(-1)!;
  const { order = [], added = [], removed = [] } = step.roster!;
  const before = await roster(encounter.id);
  const here = (id: string) => before.find(fighter => fighter.id === id);
  const missed: string[] = [];
  const back: Combatant[] = [];
  // Primero las lecturas: una transacción no puede leer después de escribir.
  for (const saved of removed) {
    const sheet = saved.characterId ? await tx.get(doc(db, 'characters', saved.characterId)) : null;
    const fighter = here(saved.id) ? null : returning(saved, sheet?.exists() ? fromDoc<Character>(sheet) : null);
    if (fighter) back.push(fighter); else missed.push(saved.name);
  }
  const out = added.flatMap(({ id }) => here(id) || []);
  for (const fighter of out) {
    tx.delete(doc(db, 'combatants', fighter.id));
    if (!fighter.hidden) tx.delete(doc(db, 'combat_public', fighter.id));
  }
  let after = before.filter(fighter => !out.includes(fighter));
  for (const { id, name, was, is } of order) {
    const fighter = here(id);
    if (!fighter || fighter.initiative !== is) { missed.push(name); continue; }
    const moved = { ...fighter, initiative: was };
    tx.update(doc(db, 'combatants', id), { initiative: was });
    writePublic(tx, moved);
    after = after.map(entry => entry.id === id ? moved : entry);
  }
  for (const fighter of back) {
    tx.set(doc(db, 'combatants', fighter.id), { ...fighter, rules: encodeRules(fighter.rules), createdAt: Timestamp.fromDate(new Date(fighter.createdAt)) });
    writePublic(tx, fighter, true);
    after = [...after, fighter];
  }
  after = [...after].sort(byInitiative);
  // Si nadie pasó el turno desde entonces, también vuelve a quien le tocaba.
  const [was, is] = step.turn!;
  const index = turn.activeCombatantId === is.activeCombatantId && turn.round === is.round ? after.findIndex(fighter => fighter.id === was.activeCombatantId) : -1;
  const next = index >= 0 ? { ...turn, ...was, turnIndex: index, rosterVersion: turn.rosterVersion + 1 } : turnAfter(before, after, turn);
  const shown = writeTurn(tx, encounter, after, { ...next, undoJson: JSON.stringify(steps.slice(0, -1)) });
  for (const fighter of out) logActivity(tx, encounter.campaignId, { kind: 'left', params: { name: fighter.name, undone: true } }, fighter.hidden ? 'dm' : 'public');
  for (const fighter of back) logActivity(tx, encounter.campaignId, { kind: 'returned', params: { name: fighter.name } }, fighter.hidden ? 'dm' : 'public');
  if (shown.moved && shown.name) logActivity(tx, encounter.campaignId, { kind: 'turn', params: { name: shown.name, round: shown.round, back: true } });
  logActivity(tx, encounter.campaignId, undoneEvent(step), 'dm');
  return missed;
}
/** Guarda el turno del DM y, solo si cambió, lo que ven los jugadores. Devuelve el turno visible. */
function writeTurn(tx: Transaction, encounter: Pick<Encounter, 'id' | 'round' | 'activeCombatantId' | 'characterIds' | 'publicVersion'>, fighters: Combatant[], turn: EncounterTurn) {
  tx.set(turnRef(encounter.id), { encounterId: encounter.id, title: turn.title, round: turn.round, turnIndex: turn.turnIndex,
    activeCombatantId: turn.activeCombatantId, rosterVersion: turn.rosterVersion, started: turn.started, undoJson: turn.undoJson || '[]', updatedAt: now() });
  const shown = publicTurn(fighters, turn.turnIndex, turn.round);
  const characterIds = [...new Set(fighters.map(entry => entry.characterId).filter(Boolean))] as string[];
  const moved = shown.id !== (encounter.activeCombatantId || '') || shown.round !== encounter.round;
  if (moved || encounter.publicVersion !== 2 || characterIds.join() !== (encounter.characterIds || []).join()) {
    tx.update(doc(db, 'encounters', encounter.id), { activeCombatantId: shown.id, round: shown.round, characterIds, publicVersion: 2,
      turnIndex: deleteField(), rosterVersion: deleteField(), updatedAt: now() });
  }
  return { ...shown, moved };
}
async function characterLink(tx: Transaction, combatant: Combatant) {
  if (!combatant.characterId) return null;
  const ref = doc(db, 'characters', combatant.characterId);
  const snapshot = await tx.get(ref);
  if (!snapshot.exists()) return null;
  const character = fromDoc<Character>(snapshot);
  const identity = character.instanceId || character.createdAt;
  const same = combatant.characterInstanceId ? combatant.characterInstanceId === identity :
    new Date(character.createdAt).getTime() <= new Date(combatant.createdAt).getTime();
  return same ? { ref, character } : null;
}
function healthFields(data: HealthState) {
  return { currentHp: data.currentHp, temporaryHp: data.temporaryHp, deathSaves: data.deathSaves, conditions: data.conditions, rules: encodeRules(data.rules) };
}
/** El combatiente de este personaje en el combate en curso, o '' si no está peleando. */
export async function fighterOf(tx: Transaction, character: Character) {
  const campaign = fromDoc<Campaign & { activeEncounterId?: string }>(await tx.get(doc(db, 'events', character.campaignId)));
  if (!campaign.activeEncounterId) return '';
  const encounter = fromDoc<Encounter>(await tx.get(doc(db, 'encounters', campaign.activeEncounterId)));
  return encounter.characterIds?.includes(character.id) ? `${encounter.id}_${character.id}` : '';
}
export const sheetHealth = (data: HealthState) => ({ ...healthFields(data), rules: encodeSheetRules(data.rules) });
/** Lo que se lleva en el combatiente y no es vida: CA, reacción y acciones legendarias. */
const tracked = ({ armorClass, reactionUsed, legendaryUsed }: Tracked) => ({ armorClass, reactionUsed: !!reactionUsed, legendaryUsed: legendaryUsed || 0 });
/** Las defensas y la iniciativa salen de la ficha de la criatura; si no se puede leer, quedan las que ya tenía. Si la quitaron del catálogo, el DM lo ve en las notas. */
async function fromCatalog(spec: CreatureSpec, keepBonus = false): Promise<CreatureSpec & Partial<Defenses>> {
  if (!spec.monsterSlug) return spec;
  try {
    const monster = await getCreature(spec.monsterSlug);
    const plain = Math.floor((monster.dexterity - 10) / 2);
    return { ...spec, cr: spec.cr || challenge(monster.challenge_rating), legendaryMax: spec.legendaryMax ?? monsterLegendary(monster),
      ...monsterDefenses(monster), // Las plantillas viejas guardaron solo la Destreza.
      initiativeBonus: !keepBonus && spec.initiativeBonus === plain ? monsterInitiative(monster) : spec.initiativeBonus };
  } catch (cause) { return cause instanceof CatalogMissing ? { ...spec, notes: missingSheetNote(spec.notes) } : spec; }
}
function creatureFighter({ resistances = [], vulnerabilities = [], immunities = [], ...spec }: CreatureSpec & Partial<Defenses>, id: string, encounterId: string, initiative: number) {
  return { ...spec, id, encounterId, initiative, type: 'creature' as const, characterId: '', characterInstanceId: '', currentHp: spec.maxHp,
    temporaryHp: 0, conditions: [] as string[], deathSaves: { successes: 0, failures: 0 },
    rules: normalizeRules({ currentHp: spec.maxHp, rules: { resistances, vulnerabilities, immunities } }), imageUrl: '', isNpc: true, createdAt: now() };
}
const rollFor = (bonus: number) => 1 + Math.floor(Math.random() * 20) + bonus;
function writePublic(tx:Transaction,f:any,created=false) {const ref=doc(db,'combat_public',f.id);if(f.hidden){if(!created)tx.delete(ref);}else tx.set(ref,publicCombatant(f));}
function writeHealth(tx: Transaction, combatant: Combatant, next: HealthState, linked: Awaited<ReturnType<typeof characterLink>>) {
  const patch = healthFields(next);
  tx.update(doc(db, 'combatants', combatant.id), patch);
  writePublic(tx,{...combatant,...next});
  if (linked) {
    tx.update(linked.ref, { ...sheetHealth(next), skillRanks: encodeSkills(linked.character.skills), skills: deleteField(), updatedAt: now() });
    // Solo la vida: `next` es el combatiente entero, con su propio identificador.
    const { currentHp, temporaryHp, conditions, rules } = next;
    writePublicCharacter(tx, { ...linked.character, currentHp, temporaryHp, conditions, rules });
  }
}
async function mutate(id: string, event: (name: string) => StepEvent, transform: (combatant: Combatant) => HealthState) {
  const step = stepId();
  await runTransaction(db, async tx => {
    const combatant = fromDoc<Combatant>(await tx.get(doc(db, 'combatants', id)));
    const state = await active(tx, combatant.encounterId);
    const linked = await characterLink(tx, combatant);
    const changed = transform(combatant);
    const next = combatant.type === 'creature' ? creatureFalls(combatant, changed) : changed;
    writeHealth(tx, combatant, next, linked);
    remember(tx, state, { id: step, event: event(combatant.name), fighters: [changeOf(combatant, { ...combatant, ...next })] });
    logActivity(tx,state.encounter.campaignId,{kind:'fighterHealth',params:{name:combatant.name,from:combatant.currentHp,to:next.currentHp,temporary:next.temporaryHp,conditions:next.conditions.length}},combatant.type==='creature'?'dm':'public');
  });
  return read<Combatant>('combatants', id);
}

/** Las criaturas juntas y los personajes de a cuatro. */
function inGroups<T>(list: T[], isCharacter: (entry: T) => boolean): T[][] {
  const characters = list.filter(isCharacter);
  const groups = [list.filter(entry => !isCharacter(entry)).concat(characters.slice(0, 4))];
  for (let index = 4; index < characters.length; index += 4) groups.push(characters.slice(index, index + 4));
  return groups.filter(group => group.length);
}

/** Las fichas de este combatiente, en cualquiera de los mapas de la campaña. */
async function tokensOf(campaignId: string, fighter: Pick<Combatant, 'id' | 'characterId'>) {
  const link = fighter.characterId ? where('characterId', '==', fighter.characterId) : where('combatantId', '==', fighter.id);
  return (await getDocs(query(collection(db, 'map_tokens'), where('campaignId', '==', campaignId), link))).docs.map(({ ref }) => ref);
}

export const combatApi = {
  async createEncounter(campaignId: string, name: string, showName = false) {
    const ref = doc(collection(db, 'encounters'));
    await runTransaction(db, async tx => {
      const campaignRef = doc(db, 'events', campaignId);
      const campaign = fromDoc<Campaign & { activeEncounterId?: string }>(await tx.get(campaignRef));
      if (campaign.activeEncounterId) throw new Error(m.combat.errors.alreadyActive);
      const shown = showName ? name.trim() : PUBLIC_TITLE;
      tx.set(ref, { id: ref.id, campaignId, name: shown, isActive: true, round: 1, activeCombatantId: '', publicVersion: 2, characterIds: [], createdAt: now(), updatedAt: now() });
      tx.set(turnRef(ref.id), { encounterId: ref.id, title: name.trim(), round: 1, turnIndex: 0, activeCombatantId: '', rosterVersion: 0, started: false, updatedAt: now() });
      tx.update(campaignRef, { activeEncounterId: ref.id });
      logActivity(tx,campaignId,{kind:'encounterStarted',params:showName?{name:shown}:{}});
    });
    return read<Encounter>('encounters', ref.id);
  },
  getEncounterTurn: (id: string) => read<EncounterTurn>('encounter_turns', id),
  async getActiveEncounter(id: string) {
    const encounters = await list<Encounter>('encounters', where('campaignId', '==', id), where('isActive', '==', true));
    if (!encounters.length) throw new Error(m.combat.errors.noneActive);
    return encounters[0];
  },
  async endEncounter(id: string) {
    let campaignId = '';
    await runTransaction(db, async tx => {
      const encounter = fromDoc<Encounter>(await tx.get(doc(db, 'encounters', id)));
      // Idempotent: a delayed retry must never clear a newer encounter.
      if (!encounter.isActive) return;
      const campaign = fromDoc<Campaign & { activeEncounterId?: string }>(await tx.get(doc(db, 'events', encounter.campaignId)));
      if (campaign.activeEncounterId !== id) throw new Error(m.combat.errors.notActive);
      campaignId = encounter.campaignId;
      const requestRef = doc(db, 'roll_requests', encounter.campaignId);
      const request = await tx.get(requestRef);
      // Lo que se pidió para este combate termina con él.
      if (request.data()?.encounterId === id) { tx.delete(requestRef); tx.delete(doc(db, 'roll_secrets', encounter.campaignId)); }
      tx.update(doc(db, 'encounters', id), { isActive: false, updatedAt: now() });
      tx.update(doc(db, 'events', encounter.campaignId), { activeEncounterId: '' });
      logActivity(tx,encounter.campaignId,{kind:'encounterEnded',params:{}});
    });
    // Lo que quedó sin resolver termina con el combate. Si no se puede borrar, no molesta: nadie lo aplica.
    if (campaignId) await combatActionsApi.clearActions(campaignId).catch(() => {});
    return { message: 'Encuentro finalizado' };
  },
  async resetEncounter(id: string) {
    await runTransaction(db, async tx => {
      const { encounter, turn } = await active(tx, id);
      const fighters=await roster(id);
      const first = fighters.length ? stepTurn(fighters, fighters.length - 1, 0).index : 0;
      const next = { ...turn, round: 1, turnIndex: first, activeCombatantId: fighters[first]?.id || '', started: false };
      const restart: StepEvent = { kind: 'restart', params: {} };
      writeTurn(tx, encounter, fighters, { ...next, undoJson: pushUndo(turn.undoJson, { id: stepId(), label: savedStep(restart), event: restart, fighters: [], turn: [turnPoint(turn), turnPoint(next)] }) });
    });
    return { message: 'Encuentro reiniciado' };
  },
  async addCombatant(encounterId: string, data: { type: Combatant['type']; characterId?: string; name?: string; initiative: number;
    maxHp: number; currentHp?: number; armorClass: number; imageUrl?: string; isNpc?: boolean; creatureSource?: string; monsterSlug?: string; answered?: boolean;
    /** Los que se suman juntos se deshacen juntos. */
    undo?: { id: string; count: number } }) {
    const ref = data.type !== 'creature' && data.characterId ? doc(db, 'combatants', `${encounterId}_${data.characterId}`) : doc(collection(db, 'combatants'));
    await runTransaction(db, async tx => {
      const { encounter, turn } = await active(tx, encounterId);
      const before = await roster(encounterId);
      let character: Character | undefined;
      if (data.type !== 'creature') {
        if (!data.characterId) throw new Error(m.combat.errors.chooseCharacter);
        character = fromDoc<Character>(await tx.get(doc(db, 'characters', data.characterId)));
        if (character.campaignId !== encounter.campaignId) throw new Error(m.combat.errors.otherCampaign);
        if (before.some(entry => entry.characterId === character!.id)) throw new Error(m.combat.errors.alreadyIn);
      }
      const base = character || { currentHp: data.currentHp ?? data.maxHp, class: '', deathSaves: { successes: 0, failures: 0 } };
      const fighter = {
        id: ref.id, encounterId, type: character ? 'character' : 'creature', characterId: character?.id || '',
        characterInstanceId: character ? character.instanceId || character.createdAt : '',
        name: character?.name || data.name || '', initiative: data.initiative,
        maxHp: character?.maxHp ?? data.maxHp, currentHp: base.currentHp, armorClass: character ? armorOf(character) : data.armorClass,
        conditions: character?.conditions || [], temporaryHp: character?.temporaryHp || 0,
        deathSaves: character?.deathSaves || { successes: 0, failures: 0 }, rules: normalizeRules(base),
        imageUrl: character?.imageUrl || data.imageUrl || '', isNpc: data.isNpc ?? !character,
        creatureSource: data.creatureSource || '', ...(data.monsterSlug ? { monsterSlug: data.monsterSlug } : {}), createdAt: now()
      };
      tx.set(ref, { ...fighter, rules: encodeRules(fighter.rules) });
      writePublic(tx,fighter,true);
      if (character && data.answered) tx.update(doc(db, 'roll_answers', character.id), { applied: true });
      logActivity(tx,encounter.campaignId,{kind:'joined',params:{name:fighter.name}});
      const joined: StepEvent = data.undo && data.undo.count > 1 ? { kind: 'addCharacters', params: { count: data.undo.count } } : { kind: 'add', params: { name: fighter.name } };
      const after = [...before, fighter as unknown as Combatant].sort(byInitiative);
      writeTurn(tx, encounter, after, turnWith(before, after, turn, { id: data.undo?.id, event: joined, roster: { added: [{ id: ref.id, name: fighter.name }] } }));
    });
    return read<Combatant>('combatants', ref.id);
  },
  newUndoId: stepId,
  getCombatants: (id: string) => roster(id),
  getPublicCombatants:(id:string)=>list<import('$lib/rules/tablePlay').PublicCombatant>('combat_public',where('encounterId','==',id)),
  async updateCombatant(id: string, data: Partial<Pick<Combatant, 'currentHp' | 'conditions' | 'initiative' | 'deathSaves' | 'temporaryHp'>>, answered = false) {
    if (data.initiative === undefined) return mutate(id, name => ({ kind: 'change', params: { name } }), fighter => normalizeHealth({ ...fighter, ...data }));
    await runTransaction(db, async tx => {
      const fighter = fromDoc<Combatant>(await tx.get(doc(db, 'combatants', id)));
      const { encounter, turn } = await active(tx, fighter.encounterId);
      const before = await roster(fighter.encounterId);
      const linked = await characterLink(tx, fighter);
      const changed = normalizeHealth({ ...fighter, ...data });
      const next = fighter.type === 'creature' ? creatureFalls(fighter, changed) : changed;
      writeHealth(tx, fighter, next, linked);
      tx.update(doc(db, 'combatants', id), { initiative: data.initiative });
      if (answered && fighter.characterId) tx.update(doc(db, 'roll_answers', fighter.characterId), { applied: true });
      writePublic(tx,{...fighter,...next,initiative:data.initiative});
      // Las invocaciones que actuaban con él se mueven con él.
      const together = before.filter(entry => entry.allyId && entry.allyId === fighter.characterId && entry.initiative === fighter.initiative).map(entry => ({ ...entry, initiative: data.initiative! }));
      for (const ally of together) { tx.update(doc(db, 'combatants', ally.id), { initiative: ally.initiative }); writePublic(tx, ally); }
      const after = before.map(entry => entry.id === id ? { ...entry, ...next, initiative: data.initiative! } : together.find(ally => ally.id === entry.id) || entry).sort(byInitiative);
      const order = data.initiative === fighter.initiative ? [] : [fighter, ...together].map(({ id, name }) => ({ id, name, was: fighter.initiative, is: data.initiative! }));
      writeTurn(tx, encounter, after, order.length ? turnWith(before, after, turn, { event: { kind: 'initiative', params: { name: fighter.name } }, roster: { order } }) : turnAfter(before, after, turn));
    });
    return read<Combatant>('combatants', id);
  },
  /** La iniciativa que tiró un jugador: lo suma al combate o, si ya estaba, lo acomoda en el orden. */
  async takeInitiative(encounterId: string, characterId: string, initiative: number) {
    const inside = (await roster(encounterId)).find(fighter => fighter.characterId === characterId);
    if (inside) await combatApi.updateCombatant(inside.id, { initiative }, true);
    else await combatApi.addCombatant(encounterId, { type: 'character', characterId, initiative, maxHp: 1, armorClass: 1, answered: true });
  },
  applyCombatantHealth: (id: string, action: HealthAction) => mutate(id, name => healthStep(action, name), fighter => applyHealthAction(fighter, action)),
  async addCondition(id: string, condition: ConditionName, source: string, rounds: number | null, expires: 'start' | 'end') {
    if (source.trim().length > 100 || (rounds !== null && (!Number.isInteger(rounds) || rounds < 1 || rounds > 1000000))) throw new Error(m.combat.errors.effect);
    const effect: TimedEffect = { id: doc(collection(db, 'combatants')).id, condition, source: source.trim(), rounds, expires };
    return mutate(id, name => conditionStep(condition, name, true), fighter => {
      if (fighter.rules.effects.length >= 10) throw new Error(m.combat.errors.effectLimit);
      return normalizeHealth({ ...fighter,
      conditions: [...new Set([...fighter.conditions, condition])], rules: { ...fighter.rules, effects: [...fighter.rules.effects, effect] }
      });
    });
  },
  removeCondition: (id: string, name: string) => mutate(id, fighterName => conditionStep(name, fighterName, false), fighter => normalizeHealth({ ...fighter,
    conditions: fighter.conditions.filter(condition => condition !== name),
    rules: { ...fighter.rules, effects: fighter.rules.effects.filter(effect => effect.condition !== name) }
  })),
  async removeCombatant(id: string) {
    await runTransaction(db, async tx => {
      const fighter = fromDoc<Combatant>(await tx.get(doc(db, 'combatants', id)));
      const { encounter, turn } = await active(tx, fighter.encounterId);
      const before = await roster(encounter.id);
      tx.delete(doc(db, 'combatants', id));
      tx.delete(doc(db,'combat_public',id));
      logActivity(tx,encounter.campaignId,{kind:'left',params:{name:fighter.name}},fighter.hidden?'dm':'public');
      const after = before.filter(entry => entry.id !== id);
      writeTurn(tx, encounter, after, turnWith(before, after, turn, { event: { kind: 'remove', params: { name: fighter.name } }, roster: { removed: [leaving(fighter)] } }));
    });
    return { message: 'Combatiente eliminado' };
  },
  /** Lo que el DM acomoda de un combatiente en este combate. La ficha del personaje no cambia. */
  async setCombatVisibility(id:string,settings:{hidden:boolean;hideStats:boolean;notes:string;armorClass?:number;legendaryMax?:number;cr?:string}) {
    await runTransaction(db,async tx=>{const fighter=fromDoc<Combatant>(await tx.get(doc(db,'combatants',id)));const {encounter,turn}=await active(tx,fighter.encounterId);const fighters=await roster(encounter.id);
     // Su ficha se oculta o se muestra con él, en la misma operación: nunca queda una cosa sin la otra.
     for(const ref of await tokensOf(encounter.campaignId,fighter))tx.update(ref,{hidden:settings.hidden===true});
     const patch={hidden:settings.hidden===true,hideStats:settings.hideStats===true,notes:settings.notes.slice(0,4000),
      ...(settings.armorClass!==undefined?{armorClass:settings.armorClass}:{}),...(settings.legendaryMax!==undefined?{legendaryMax:settings.legendaryMax,legendaryUsed:Math.min(fighter.legendaryUsed||0,settings.legendaryMax)}:{}),...(settings.cr!==undefined?{cr:challenge(settings.cr)}:{})};tx.update(doc(db,'combatants',id),patch);writePublic(tx,{...fighter,...patch});
     // Al ocultar o mostrar a quien tiene el turno, también cambia el turno que ven los jugadores.
     writeTurn(tx,encounter,fighters.map(f=>f.id===id?{...f,...patch}:f),{...turn,turnIndex:indexOfTurn(fighters,turn)});
     if(patch.armorClass!==undefined&&patch.armorClass!==fighter.armorClass)logActivity(tx,encounter.campaignId,{kind:'fighterArmor',params:{name:fighter.name,from:fighter.armorClass,to:patch.armorClass}},'dm');
     logActivity(tx,encounter.campaignId,{kind:'fighterSettings',params:{name:fighter.name}},'dm');});
  },
  /** Lleva un encuentro anterior al formato actual, cuando el DM lo abre. */
  async syncPublicCombat(id: string) {
    await runTransaction(db, async tx => {
      const { encounter, turn } = await active(tx, id);
      const saved = await roster(id);
      const publicRows = await getDocs(query(collection(db, 'combat_public'), where('encounterId', '==', id)));
      const links = await Promise.all(saved.map(fighter => characterLink(tx, fighter)));
      const existing = new Set(publicRows.docs.map(entry => entry.id));
      const fighters = saved.map(fighter => {
        // Antes, un monstruo con 0 de vida quedaba inconsciente y seguía teniendo turnos.
        if (fighter.type !== 'creature' || fighter.rules.lifeState !== 'unconscious') return fighter;
        return { ...fighter, ...creatureFalls({ ...fighter, rules: { ...fighter.rules, lifeState: 'alive' } }, fighter) };
      });
      fighters.forEach((fighter, index) => {
        if (fighter !== saved[index]) tx.update(doc(db, 'combatants', fighter.id), healthFields(fighter));
        writePublic(tx, fighter, !existing.has(fighter.id));
        // El origen de los efectos ya no se copia a la ficha, que el jugador puede leer.
        const linked = links[index];
        if (linked?.character.rules.effects.some(effect => effect.source)) tx.update(linked.ref, { rules: encodeSheetRules(linked.character.rules), updatedAt: now() });
      });
      const index = indexOfTurn(saved, turn);
      writeTurn(tx, encounter, fighters, { ...turn, turnIndex: index, activeCombatantId: fighters[index]?.id || '' });
    });
  },
  async addCreatureGroup(encounterId: string, input: any) {
    const spec = await fromCatalog(creatureSpec(input), Number.isInteger(input.initiativeBonus));
    const count = input.count ?? 1;
    if (!Number.isInteger(count) || count < 1 || count > 20) throw Error(m.combat.errors.creatureCount);
    const refs = Array.from({ length: count }, () => doc(collection(db, 'combatants')));
    if (spec.allyId && isOwn(spec.monsterSlug)) await creaturesApi.shareCreature(spec.monsterSlug);
    // Las criaturas iguales comparten una sola tirada.
    const rolled = input.rollInitiative ? rollFor(spec.initiativeBonus) : spec.initiative;
    await runTransaction(db, async tx => {
      const { encounter, turn } = await active(tx, encounterId);
      const before = await roster(encounterId);
      // Casi todas las invocaciones actúan en el turno de quien las trajo, justo después.
      const summoner = input.followAlly ? before.find(entry => entry.characterId === spec.allyId) : undefined;
      const initiative = summoner ? summoner.initiative : rolled;
      const prefix = spec.name.slice(0, 90);
      let number = 1;
      const fighters = refs.map(ref => {
        let name = spec.name;
        if (count > 1 || before.some(f => f.name === name)) {
          while (before.some(f => f.name === `${prefix} ${number}`)) number++;
          name = `${prefix} ${number++}`;
        }
        return creatureFighter({ ...spec, name }, ref.id, encounterId, initiative);
      });
      for (const fighter of fighters) {
        tx.set(doc(db, 'combatants', fighter.id), { ...fighter, rules: encodeRules(fighter.rules) });
        writePublic(tx, fighter, true);
      }
      const after = [...before, ...fighters as any[]].sort(byInitiative);
      writeTurn(tx, encounter, after, turnWith(before, after, turn, { event: count === 1 ? { kind: 'add', params: { name: fighters[0].name } } : { kind: 'addCreatures', params: { count, name: spec.name } }, roster: { added: fighters.map(({ id, name }) => ({ id, name })) } }));
      logActivity(tx, encounter.campaignId, { kind: 'creaturesJoined', params: { name: spec.name, count, ally: spec.allyName || undefined } }, spec.hidden ? 'dm' : 'public');
    });
    return refs.map(({ id }) => id);
  },
  /** Las criaturas que ya tienen su ficha en el mapa entran al combate con su nombre, sin moverse. Las iguales comparten la tirada de iniciativa. */
  async addFromMap(encounterId: string, entries: { tokenId: string; input: any }[]) {
    const specs = await Promise.all(entries.map(({ input }) => fromCatalog(creatureSpec(input), Number.isInteger(input.initiativeBonus))));
    const rolls = new Map<string, number>();
    const undoId = stepId();
    for (let from = 0; from < entries.length; from += 15) {
      const group = entries.slice(from, from + 15).map(({ tokenId }, index) => ({ tokenId, spec: specs[from + index], ref: doc(collection(db, 'combatants')) }));
      await runTransaction(db, async tx => {
        const { encounter, turn } = await active(tx, encounterId);
        const before = await roster(encounterId);
        const used = new Set(before.map(({ name }) => name));
        const fighters = group.map(({ spec, ref }) => {
          const kind = `${spec.monsterSlug || spec.name}|${spec.initiativeBonus}`;
          if (!rolls.has(kind)) rolls.set(kind, rollFor(spec.initiativeBonus));
          let name = spec.name;
          for (let number = 2; used.has(name); number++) name = `${spec.name.slice(0, 90)} ${number}`;
          used.add(name);
          return creatureFighter({ ...spec, name }, ref.id, encounterId, rolls.get(kind)!);
        });
        fighters.forEach((fighter, index) => {
          tx.set(doc(db, 'combatants', fighter.id), { ...fighter, rules: encodeRules(fighter.rules) });
          writePublic(tx, fighter, true);
          tx.update(doc(db, 'map_tokens', group[index].tokenId), { combatantId: fighter.id, hidden: fighter.hidden });
        });
        const after = [...before, ...fighters as any[]].sort(byInitiative);
        writeTurn(tx, encounter, after, turnWith(before, after, turn, { id: undoId, event: { kind: 'add', params: { name: fighters.map(({ name }) => name).join(', ').slice(0, 300) } }, roster: { added: fighters.map(({ id, name }) => ({ id, name })) } }));
        for (const fighter of fighters) logActivity(tx, encounter.campaignId, { kind: 'joined', params: { name: fighter.name } }, fighter.hidden ? 'dm' : 'public');
      });
    }
  },
  async saveEncounterTemplate(campaignId:string,name:string,creatures:unknown) {
   const rows=templateCreatures(creatures);if(name.trim().length<3||name.length>100)throw Error(m.combat.errors.templateName);const ref=doc(collection(db,'encounter_templates'));await setDoc(ref,{id:ref.id,campaignId,name:name.trim(),creaturesJson:JSON.stringify(rows.map((row,i)=>({...row,showStats:(creatures as any[])[i].hideStats!==true}))),updatedAt:serverTimestamp()});
  },
  async startEncounterTemplate(id: string, rollInitiative = false) {
    const template = await read<any>('encounter_templates', id);
    const creatures = await Promise.all(templateCreatures(template.creaturesJson).map((spec) => fromCatalog(spec)));
    const ref = doc(collection(db, 'encounters'));
    const refs = creatures.map(() => doc(collection(db, 'combatants')));
    // «Goblin 1» y «Goblin 2» son el mismo grupo: tiran una vez.
    const rolls = new Map<string, number>();
    const initiativeOf = (spec: CreatureSpec) => {
      const group = `${spec.monsterSlug || spec.name.replace(/\s\d{1,3}$/, '')}|${spec.initiativeBonus}`;
      if (!rolls.has(group)) rolls.set(group, rollFor(spec.initiativeBonus));
      return rolls.get(group)!;
    };
    const initiatives = creatures.map(spec => (rollInitiative ? initiativeOf(spec) : spec.initiative));
    await runTransaction(db, async tx => {
      const campaign = fromDoc<Campaign & { activeEncounterId?: string }>(await tx.get(doc(db, 'events', template.campaignId)));
      if (campaign.activeEncounterId) throw Error(m.combat.errors.endFirst);
      const fighters = creatures.map((spec, i) => creatureFighter(spec, refs[i].id, ref.id, initiatives[i])).sort(byInitiative);
      const shown = publicTurn(fighters, 0, 1);
      // El nombre de la plantilla es para el DM: puede contar de más.
      tx.set(ref, { id: ref.id, campaignId: template.campaignId, name: PUBLIC_TITLE, isActive: true, round: 1, activeCombatantId: shown.id, publicVersion: 2, characterIds: [], createdAt: now(), updatedAt: now() });
      tx.set(turnRef(ref.id), { encounterId: ref.id, title: template.name, round: 1, turnIndex: 0, activeCombatantId: fighters[0]?.id || '', rosterVersion: 1, started: false, updatedAt: now() });
      tx.update(doc(db, 'events', template.campaignId), { activeEncounterId: ref.id });
      for (const fighter of fighters) {
        tx.set(doc(db, 'combatants', fighter.id), { ...fighter, rules: encodeRules(fighter.rules) });
        writePublic(tx, fighter, true);
      }
      logActivity(tx, template.campaignId, { kind: 'encounterStarted', params: {} });
    });
    return read<Encounter>('encounters', ref.id);
  },
  /**
   * El mismo daño, o la misma curación, a varios de una vez. Con `half` recibe la mitad, como quien supera la salvación.
   * Los personajes van de a pocos por operación: cada uno trae su ficha, y Firestore limita cuántas se pueden comprobar juntas.
   */
  async applyGroupHealth(encounterId: string, action: { type: 'damage' | 'heal'; amount: number; damageType?: DamageType }, targets: { id: string; half?: boolean }[]) {
    if (!Number.isInteger(action.amount) || action.amount < 1 || action.amount > 9999) throw new Error(m.combat.errors.amount);
    const share = new Map(targets.map(({ id, half }) => [id, half ? Math.floor(action.amount / 2) : action.amount]));
    const chosen = (await roster(encounterId)).filter(fighter => share.has(fighter.id));
    if (!chosen.length) throw new Error(m.combat.errors.chooseTarget);
    const waiting = action.type === 'damage' ? chosen.filter(fighter => fighter.rules.concentrationSaveDC !== null) : [];
    if (waiting.length) throw new Error(m.combat.errors.concentrationFirst(waiting.map(fighter => fighter.name).join(m.combat.separator)));
    const step = stepId();
    const event: StepEvent = { kind: 'group', params: { amount: action.amount, heal: action.type === 'heal', type: action.type === 'damage' ? action.damageType || undefined : undefined,
      name: chosen.length === 1 ? chosen[0].name : undefined, count: chosen.length } };
    const done: string[] = [];
    for (const group of inGroups(chosen, fighter => !!fighter.characterId)) {
      try {
        await runTransaction(db, async tx => {
          const state = await active(tx, encounterId);
          const fresh = await Promise.all(group.map(async fighter => fromDoc<Combatant>(await tx.get(doc(db, 'combatants', fighter.id)))));
          const links = await Promise.all(fresh.map(fighter => characterLink(tx, fighter)));
          const lines = { creature: [] as [string, number, number][], character: [] as [string, number, number][] };
          const changes = fresh.map((fighter, index) => {
            const changed = applyHealthAction(fighter, { ...action, amount: share.get(fighter.id)! });
            const next = fighter.type === 'creature' ? creatureFalls(fighter, changed) : changed;
            writeHealth(tx, fighter, next, links[index]);
            lines[fighter.type === 'creature' ? 'creature' : 'character'].push([fighter.name, fighter.currentHp, next.currentHp]);
            return changeOf(fighter, { ...fighter, ...next });
          });
          remember(tx, state, { id: step, event, fighters: changes });
          const heal = action.type === 'heal';
          // Las criaturas van en un suceso aparte, que solo lee el DM.
          if (lines.character.length) logActivity(tx, state.encounter.campaignId, { kind: 'groupHealth', params: { heal, changes: lines.character } });
          if (lines.creature.length) logActivity(tx, state.encounter.campaignId, { kind: 'groupHealth', params: { heal, changes: lines.creature } }, 'dm');
        });
      } catch (cause) {
        const why = errorText(cause, m.combat.saveFailed);
        throw new Error(done.length ? m.combat.errors.partial(done.join(m.combat.separator), why) : why);
      }
      done.push(...group.map(fighter => fighter.name));
    }
  },
  /** Marca o devuelve la reacción, y gasta o devuelve acciones legendarias. */
  async spendAction(id: string, change: { reactionUsed?: boolean; legendaryUsed?: number }) {
    const step = stepId();
    await runTransaction(db, async tx => {
      const fighter = fromDoc<Combatant>(await tx.get(doc(db, 'combatants', id)));
      const state = await active(tx, fighter.encounterId);
      const next: Tracked = { ...fighter, ...change };
      if ((next.legendaryUsed || 0) < 0 || (next.legendaryUsed || 0) > (fighter.legendaryMax || 0)) throw new Error(m.combat.errors.noLegendary);
      const { reactionUsed, legendaryUsed } = tracked(next);
      tx.update(doc(db, 'combatants', id), { reactionUsed, legendaryUsed });
      remember(tx, state, { id: step, event: { kind: change.legendaryUsed === undefined ? 'reaction' : 'legendary', params: { name: fighter.name } }, fighters: [changeOf(fighter, next)] });
    });
  },
  /**
   * Vuelve atrás el último paso del DM. Solo toca a quien sigue como lo dejó ese paso: si después pasó otra cosa,
   * lo saltea y devuelve su nombre para que el DM lo acomode a mano.
   */
  async undoCombat(encounterId: string, id: string): Promise<string[]> {
    const skipped: string[] = [];
    for (let pass = 0; ; pass++) {
      const result = await runTransaction(db, async tx => {
        const { encounter, turn } = await active(tx, encounterId);
        const steps = readUndo(turn.undoJson);
        const step = steps.at(-1);
        if (!step || step.id !== id) {
          if (pass) return { left: false, skipped: [] };
          throw new Error(m.combat.errors.undoChanged);
        }
        if (step.roster) return { left: false, skipped: await undoRoster(tx, { encounter, turn }, steps) };
        const [group, ...rest] = inGroups(step.fighters, change => change.id.startsWith(`${encounterId}_`));
        const missed: string[] = [];
        const back = step.turn;
        const fighters = back ? await roster(encounterId) : [];
        const index = back ? fighters.findIndex(fighter => fighter.id === back[0].activeCombatantId) : -1;
        if (back && (turn.activeCombatantId !== back[1].activeCombatantId || turn.round !== back[1].round || index < 0)) {
          tx.update(turnRef(encounterId), { undoJson: JSON.stringify(steps.slice(0, -1)), updatedAt: now() });
          return { left: false, skipped: [m.combat.theTurn] };
        }
        const current = await Promise.all((group || []).map(async change => {
          const snapshot = await tx.get(doc(db, 'combatants', change.id));
          const fighter = snapshot.exists() ? fromDoc<Combatant>(snapshot) : null;
          return { change, fighter, linked: fighter && await characterLink(tx, fighter) };
        }));
        for (const { change, fighter, linked } of current) {
          const before = fighter && revert(fighter, change);
          if (!fighter || !before) { missed.push(change.name); continue; }
          writeHealth(tx, { ...fighter, armorClass: before.armorClass }, before, linked);
          tx.update(doc(db, 'combatants', fighter.id), tracked(before));
          if (before.currentHp !== fighter.currentHp) logActivity(tx, encounter.campaignId, { kind: 'healthUndone', params: { name: fighter.name, from: fighter.currentHp, to: before.currentHp } }, fighter.type === 'creature' ? 'dm' : 'public');
        }
        const undoJson = JSON.stringify(rest.length ? [...steps.slice(0, -1), { ...step, fighters: rest.flat() }] : steps.slice(0, -1));
        if (back) {
          const shown = writeTurn(tx, encounter, fighters, { ...turn, ...back[0], turnIndex: index, undoJson });
          if (shown.moved) logActivity(tx, encounter.campaignId, { kind: 'turn', params: { name: shown.name, round: shown.round, back: true } });
        } else tx.update(turnRef(encounterId), { undoJson, updatedAt: now() });
        if (!pass) logActivity(tx, encounter.campaignId, undoneEvent(step), 'dm');
        return { left: rest.length > 0, skipped: missed };
      });
      skipped.push(...result.skipped);
      if (!result.left) return skipped;
    }
  },
  async nextTurn(id: string) {
    const undoId = stepId();
    await runTransaction(db, async tx => {
      const { encounter, turn } = await active(tx, id);
      const fighters = await roster(id);
      if (!fighters.length) throw new Error(m.combat.errors.empty);
      const index = indexOfTurn(fighters, turn);
      const step = stepTurn(fighters, index, turn.round);
      // Transaction reads ensure concurrent health changes are not overwritten by timers.
      const previous = fromDoc<Combatant>(await tx.get(doc(db, 'combatants', fighters[index].id)));
      const next = step.index === index ? previous : fromDoc<Combatant>(await tx.get(doc(db, 'combatants', fighters[step.index].id)));
      const previousLink = await characterLink(tx, previous);
      const nextLink = next === previous ? previousLink : await characterLink(tx, next);
      const changes: (UndoChange | null)[] = [];
      const save = (fighter: Combatant, health: HealthState, linked: Awaited<ReturnType<typeof characterLink>>, starts = false) => {
        // La reacción y las acciones legendarias vuelven al empezar su propio turno.
        const spent = starts && (fighter.reactionUsed || !!fighter.legendaryUsed);
        const next: Tracked = { ...fighter, ...health, ...(spent ? { reactionUsed: false, legendaryUsed: 0 } : {}) };
        changes.push(changeOf(fighter, next));
        if (spent) tx.update(doc(db, 'combatants', fighter.id), { reactionUsed: false, legendaryUsed: 0 });
        if (JSON.stringify(healthFields(health)) !== JSON.stringify(healthFields(fighter))) writeHealth(tx, fighter, health, linked);
      };
      const afterEnd = advanceEffects(previous, 'end');
      if (next === previous) save(previous, advanceEffects(afterEnd, 'start'), previousLink, true);
      else {
        save(previous, afterEnd, previousLink);
        save(next, advanceEffects(next, 'start'), nextLink, true);
      }
      const event: StepEvent = { kind: 'turn', params: { name: previous.name } };
      const undoJson = pushUndo(turn.undoJson, { id: undoId, label: savedStep(event), event, fighters: changes,
        turn: [{ round: turn.round, activeCombatantId: previous.id, started: turn.started }, { round: step.round, activeCombatantId: next.id, started: true }] });
      const shown = writeTurn(tx, encounter, fighters, { ...turn, turnIndex: step.index, round: step.round, activeCombatantId: next.id, started: true, undoJson });
      // Un turno que el grupo no ve pasar tampoco queda en la bitácora común.
      if (shown.moved) logActivity(tx, encounter.campaignId, { kind: 'turn', params: { name: shown.name, round: shown.round } });
      if (shown.id !== next.id) logActivity(tx, encounter.campaignId, { kind: 'turn', params: { name: next.name, round: step.round } }, 'dm');
    });
    return read<Encounter>('encounters', id);
  },
  /**
   * El jugador resuelve sus propias salvaciones durante el combate. No puede leer el combatiente, que guarda
   * datos del DM: parte de su ficha, que tiene la misma vida, y toca solo los campos de esa salvación.
   */
  async resolveOwnSave(characterId: string, action: Extract<HealthAction, { type: 'deathSave' | 'concentrationResult' }>) {
    await runTransaction(db, async tx => {
      const ref = doc(db, 'characters', characterId);
      const character = fromDoc<Character>(await tx.get(ref));
      const campaign = fromDoc<Campaign & { activeEncounterId?: string }>(await tx.get(doc(db, 'events', character.campaignId)));
      const encounterId = campaign.activeEncounterId || '';
      const encounter = encounterId ? fromDoc<Encounter>(await tx.get(doc(db, 'encounters', encounterId))) : null;
      if (!encounter?.characterIds?.includes(characterId)) throw new Error(m.combat.errors.notFighting);
      if (action.type === 'concentrationResult' && character.rules.concentrationSaveDC === null) throw new Error(m.combat.errors.alreadyResolved);
      const next = applyHealthAction(character, action);
      const fighterId = `${encounterId}_${characterId}`;
      const publicRef = doc(db, 'combat_public', fighterId);
      const shown = await tx.get(publicRef);
      tx.update(doc(db, 'combatants', fighterId), action.type === 'deathSave'
        ? { currentHp: next.currentHp, deathSaves: next.deathSaves, 'rules.lifeState': next.rules.lifeState }
        : { 'rules.concentration': next.rules.concentration, 'rules.concentrationSaveDC': next.rules.concentrationSaveDC });
      if (shown.exists() && action.type === 'deathSave') {
        tx.update(publicRef, { currentHp: shown.data().currentHp === null ? null : next.currentHp, state: publicState({ ...character, ...next, characterId }) });
      }
      tx.update(ref, { ...sheetHealth(next), skillRanks: encodeSkills(character.skills), skills: deleteField(), updatedAt: now() });
      writePublicCharacter(tx, { ...character, ...next });
      logActivity(tx, character.campaignId, action.type === 'deathSave'
        ? { kind: 'deathSave', params: { name: character.name, state: next.rules.lifeState, successes: next.deathSaves.successes, failures: next.deathSaves.failures } }
        : { kind: 'concentrationSave', params: { name: character.name, kept: action.success } });
    });
    return read<Character>('characters', characterId);
  }
};
