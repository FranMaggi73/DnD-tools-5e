import {byInitiative,publicCombatant,publicState,publicTurn,stepTurn,creatureSpec,templateCreatures,type CreatureSpec} from '$lib/rules/tablePlay';
import { monsterDefenses, monsterInitiative, type Defenses } from '$lib/rules/monsters';
import { catalogApi } from './catalog';
import {logActivity} from './activity';
import { collection, deleteField, doc, getDocs, query, runTransaction, Timestamp, serverTimestamp, setDoc, where, type Transaction } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { encodeSkills, fromDoc, list, read, writePublicCharacter } from './firestore';
import type { Campaign, Character, Combatant, Encounter, EncounterTurn } from '$lib/types';
import { advanceEffects, applyHealthAction, creatureFalls, encodeRules, encodeSheetRules, normalizeHealth, normalizeRules, type HealthAction, type HealthState, type ConditionName, type TimedEffect } from '$lib/rules/2024';

const now = () => Timestamp.now();
/** Título para los jugadores cuando el DM no eligió mostrar el nombre del encuentro. */
export const PUBLIC_TITLE = 'Combate';

// El turno real, con las criaturas ocultas incluidas, vive en `encounter_turns` y solo lo lee el DM.
// `encounters` lo leen todos: guarda nada más que el turno que los jugadores pueden ver.
const turnRef = (id: string) => doc(db, 'encounter_turns', id);
async function active(tx: Transaction, id: string) {
  const encounter = fromDoc<Encounter>(await tx.get(doc(db, 'encounters', id)));
  const campaign = fromDoc<Campaign & { activeEncounterId?: string }>(await tx.get(doc(db, 'events', encounter.campaignId)));
  if (!encounter.isActive || campaign.activeEncounterId !== id) throw new Error('El encuentro ya finalizó o fue reemplazado.');
  const snapshot = await tx.get(turnRef(id));
  // Los encuentros anteriores guardaban todo en el documento público.
  const turn: EncounterTurn = snapshot.exists() ? fromDoc<EncounterTurn>(snapshot) : {
    id, encounterId: id, title: encounter.name, round: encounter.round, turnIndex: encounter.turnIndex || 0,
    activeCombatantId: encounter.activeCombatantId || '', rosterVersion: encounter.rosterVersion || 0, started: true };
  return { encounter, turn };
}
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
/** Guarda el turno del DM y, solo si cambió, lo que ven los jugadores. Devuelve el turno visible. */
function writeTurn(tx: Transaction, encounter: Pick<Encounter, 'id' | 'round' | 'activeCombatantId' | 'characterIds' | 'publicVersion'>, fighters: Combatant[], turn: EncounterTurn) {
  tx.set(turnRef(encounter.id), { encounterId: encounter.id, title: turn.title, round: turn.round, turnIndex: turn.turnIndex,
    activeCombatantId: turn.activeCombatantId, rosterVersion: turn.rosterVersion, started: turn.started, updatedAt: now() });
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
export const sheetHealth = (data: HealthState) => ({ ...healthFields(data), rules: encodeSheetRules(data.rules) });
/** Las defensas y la iniciativa salen de la ficha del catálogo; si no se puede leer, quedan las que ya tenía. */
async function fromCatalog(spec: CreatureSpec, keepBonus = false): Promise<CreatureSpec & Partial<Defenses>> {
  if (!spec.monsterSlug) return spec;
  try {
    const monster = await catalogApi.getMonster(spec.monsterSlug);
    const plain = Math.floor((monster.dexterity - 10) / 2);
    return { ...spec, ...monsterDefenses(monster), // Las plantillas viejas guardaron solo la Destreza.
      initiativeBonus: !keepBonus && spec.initiativeBonus === plain ? monsterInitiative(monster) : spec.initiativeBonus };
  } catch { return spec; }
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
async function mutate(id: string, transform: (combatant: Combatant) => HealthState, extra: Record<string, unknown> = {}) {
  await runTransaction(db, async tx => {
    const combatant = fromDoc<Combatant>(await tx.get(doc(db, 'combatants', id)));
    const { encounter } = await active(tx, combatant.encounterId);
    const linked = await characterLink(tx, combatant);
    const changed = transform(combatant);
    const next = combatant.type === 'creature' ? creatureFalls(combatant, changed) : changed;
    writeHealth(tx, combatant, next, linked);
    logActivity(tx,encounter.campaignId,`${combatant.name}: vida ${combatant.currentHp} → ${next.currentHp}; temporales ${next.temporaryHp}; ${next.conditions.length} condiciones.`,combatant.type==='creature'?'dm':'public');
    if (Object.keys(extra).length) tx.update(doc(db, 'combatants', id), extra);
  });
  return read<Combatant>('combatants', id);
}

export const combatApi = {
  async createEncounter(campaignId: string, name: string, showName = false) {
    const ref = doc(collection(db, 'encounters'));
    await runTransaction(db, async tx => {
      const campaignRef = doc(db, 'events', campaignId);
      const campaign = fromDoc<Campaign & { activeEncounterId?: string }>(await tx.get(campaignRef));
      if (campaign.activeEncounterId) throw new Error('Ya hay un encuentro activo.');
      const shown = showName ? name.trim() : PUBLIC_TITLE;
      tx.set(ref, { id: ref.id, campaignId, name: shown, isActive: true, round: 1, activeCombatantId: '', publicVersion: 2, characterIds: [], createdAt: now(), updatedAt: now() });
      tx.set(turnRef(ref.id), { encounterId: ref.id, title: name.trim(), round: 1, turnIndex: 0, activeCombatantId: '', rosterVersion: 0, started: false, updatedAt: now() });
      tx.update(campaignRef, { activeEncounterId: ref.id });
      logActivity(tx,campaignId,showName?`Comenzó el encuentro ${shown}.`:'Comenzó un combate.');
    });
    return read<Encounter>('encounters', ref.id);
  },
  getEncounterTurn: (id: string) => read<EncounterTurn>('encounter_turns', id),
  async getActiveEncounter(id: string) {
    const encounters = await list<Encounter>('encounters', where('campaignId', '==', id), where('isActive', '==', true));
    if (!encounters.length) throw new Error('No hay encuentro activo.');
    return encounters[0];
  },
  async endEncounter(id: string) {
    await runTransaction(db, async tx => {
      const encounter = fromDoc<Encounter>(await tx.get(doc(db, 'encounters', id)));
      // Idempotent: a delayed retry must never clear a newer encounter.
      if (!encounter.isActive) return;
      const campaign = fromDoc<Campaign & { activeEncounterId?: string }>(await tx.get(doc(db, 'events', encounter.campaignId)));
      if (campaign.activeEncounterId !== id) throw new Error('Este encuentro ya no es el activo.');
      tx.update(doc(db, 'encounters', id), { isActive: false, updatedAt: now() });
      tx.update(doc(db, 'events', encounter.campaignId), { activeEncounterId: '' });
      logActivity(tx,encounter.campaignId,'El DM finalizó el encuentro.');
    });
    return { message: 'Encuentro finalizado' };
  },
  async resetEncounter(id: string) {
    await runTransaction(db, async tx => {
      const { encounter, turn } = await active(tx, id);
      const fighters=await roster(id);
      const first = fighters.length ? stepTurn(fighters, fighters.length - 1, 0).index : 0;
      writeTurn(tx, encounter, fighters, { ...turn, round: 1, turnIndex: first, activeCombatantId: fighters[first]?.id || '', started: false });
    });
    return { message: 'Encuentro reiniciado' };
  },
  async addCombatant(encounterId: string, data: { type: Combatant['type']; characterId?: string; name?: string; initiative: number;
    maxHp: number; currentHp?: number; armorClass: number; imageUrl?: string; isNpc?: boolean; creatureSource?: string; monsterSlug?: string }) {
    const ref = data.type !== 'creature' && data.characterId ? doc(db, 'combatants', `${encounterId}_${data.characterId}`) : doc(collection(db, 'combatants'));
    await runTransaction(db, async tx => {
      const { encounter, turn } = await active(tx, encounterId);
      const before = await roster(encounterId);
      let character: Character | undefined;
      if (data.type !== 'creature') {
        if (!data.characterId) throw new Error('Seleccioná un personaje.');
        character = fromDoc<Character>(await tx.get(doc(db, 'characters', data.characterId)));
        if (character.campaignId !== encounter.campaignId) throw new Error('El personaje pertenece a otra campaña.');
        if (before.some(entry => entry.characterId === character!.id)) throw new Error('Ese personaje ya participa en el encuentro.');
      }
      const base = character || { currentHp: data.currentHp ?? data.maxHp, class: '', deathSaves: { successes: 0, failures: 0 } };
      const fighter = {
        id: ref.id, encounterId, type: character ? 'character' : 'creature', characterId: character?.id || '',
        characterInstanceId: character ? character.instanceId || character.createdAt : '',
        name: character?.name || data.name || '', initiative: data.initiative,
        maxHp: character?.maxHp ?? data.maxHp, currentHp: base.currentHp, armorClass: character?.armorClass ?? data.armorClass,
        conditions: character?.conditions || [], temporaryHp: character?.temporaryHp || 0,
        deathSaves: character?.deathSaves || { successes: 0, failures: 0 }, rules: normalizeRules(base),
        imageUrl: character?.imageUrl || data.imageUrl || '', isNpc: data.isNpc ?? !character,
        creatureSource: data.creatureSource || '', ...(data.monsterSlug ? { monsterSlug: data.monsterSlug } : {}), createdAt: now()
      };
      tx.set(ref, { ...fighter, rules: encodeRules(fighter.rules) });
      writePublic(tx,fighter,true);
      logActivity(tx,encounter.campaignId,`${fighter.name} se incorporó al combate.`);
      const after = [...before, fighter as unknown as Combatant].sort(byInitiative);
      writeTurn(tx, encounter, after, turnAfter(before, after, turn));
    });
    return read<Combatant>('combatants', ref.id);
  },
  getCombatants: (id: string) => roster(id),
  getPublicCombatants:(id:string)=>list<import('$lib/rules/tablePlay').PublicCombatant>('combat_public',where('encounterId','==',id)),
  async updateCombatant(id: string, data: Partial<Pick<Combatant, 'currentHp' | 'conditions' | 'initiative' | 'deathSaves' | 'temporaryHp'>>) {
    if (data.initiative === undefined) return mutate(id, fighter => normalizeHealth({ ...fighter, ...data }));
    await runTransaction(db, async tx => {
      const fighter = fromDoc<Combatant>(await tx.get(doc(db, 'combatants', id)));
      const { encounter, turn } = await active(tx, fighter.encounterId);
      const before = await roster(fighter.encounterId);
      const linked = await characterLink(tx, fighter);
      const changed = normalizeHealth({ ...fighter, ...data });
      const next = fighter.type === 'creature' ? creatureFalls(fighter, changed) : changed;
      writeHealth(tx, fighter, next, linked);
      tx.update(doc(db, 'combatants', id), { initiative: data.initiative });
      writePublic(tx,{...fighter,...next,initiative:data.initiative});
      const after = before.map(entry => entry.id === id ? { ...entry, ...next, initiative: data.initiative! } : entry).sort(byInitiative);
      writeTurn(tx, encounter, after, turnAfter(before, after, turn));
    });
    return read<Combatant>('combatants', id);
  },
  applyCombatantHealth: (id: string, action: HealthAction) => mutate(id, fighter => applyHealthAction(fighter, action)),
  async addCondition(id: string, condition: ConditionName, source: string, rounds: number | null, expires: 'start' | 'end') {
    if (source.trim().length > 100 || (rounds !== null && (!Number.isInteger(rounds) || rounds < 1 || rounds > 1000000))) throw new Error('Origen o duración del efecto inválidos.');
    const effect: TimedEffect = { id: doc(collection(db, 'combatants')).id, condition, source: source.trim(), rounds, expires };
    return mutate(id, fighter => {
      if (fighter.rules.effects.length >= 10) throw new Error('Se permiten hasta 10 efectos simultáneos. Quitá uno antes de agregar otro.');
      return normalizeHealth({ ...fighter,
      conditions: [...new Set([...fighter.conditions, condition])], rules: { ...fighter.rules, effects: [...fighter.rules.effects, effect] }
      });
    });
  },
  removeCondition: (id: string, name: string) => mutate(id, fighter => normalizeHealth({ ...fighter,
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
      logActivity(tx,encounter.campaignId,`${fighter.name} salió del combate.`,fighter.hidden?'dm':'public');
      const after = before.filter(entry => entry.id !== id);
      writeTurn(tx, encounter, after, turnAfter(before, after, turn));
    });
    return { message: 'Combatiente eliminado' };
  },
  async setCombatVisibility(id:string,settings:{hidden:boolean;hideStats:boolean;notes:string}) {
    await runTransaction(db,async tx=>{const fighter=fromDoc<Combatant>(await tx.get(doc(db,'combatants',id)));const {encounter,turn}=await active(tx,fighter.encounterId);const fighters=await roster(encounter.id);
     const patch={hidden:settings.hidden===true,hideStats:settings.hideStats===true,notes:settings.notes.slice(0,4000)};tx.update(doc(db,'combatants',id),patch);writePublic(tx,{...fighter,...patch});
     // Al ocultar o mostrar a quien tiene el turno, también cambia el turno que ven los jugadores.
     writeTurn(tx,encounter,fighters.map(f=>f.id===id?{...f,...patch}:f),{...turn,turnIndex:indexOfTurn(fighters,turn)});
     logActivity(tx,encounter.campaignId,`Cambió la visibilidad o notas de ${fighter.name}.`,'dm');});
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
    if (!Number.isInteger(count) || count < 1 || count > 20) throw Error('Elegí entre 1 y 20 criaturas.');
    const refs = Array.from({ length: count }, () => doc(collection(db, 'combatants')));
    // Las criaturas iguales comparten una sola tirada.
    const initiative = input.rollInitiative ? rollFor(spec.initiativeBonus) : spec.initiative;
    await runTransaction(db, async tx => {
      const { encounter, turn } = await active(tx, encounterId);
      const before = await roster(encounterId);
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
      writeTurn(tx, encounter, after, turnAfter(before, after, turn));
      logActivity(tx, encounter.campaignId, `Se ${count === 1 ? 'sumó' : 'sumaron'} al combate: ${count === 1 ? '' : `${count} × `}${spec.name}.`, spec.hidden ? 'dm' : 'public');
    });
  },
  async saveEncounterTemplate(campaignId:string,name:string,creatures:unknown) {
   const rows=templateCreatures(creatures);if(name.trim().length<3||name.length>100)throw Error('La plantilla necesita un nombre de 3 a 100 caracteres.');const ref=doc(collection(db,'encounter_templates'));await setDoc(ref,{id:ref.id,campaignId,name:name.trim(),creaturesJson:JSON.stringify(rows.map((row,i)=>({...row,showStats:(creatures as any[])[i].hideStats!==true}))),updatedAt:serverTimestamp()});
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
      if (campaign.activeEncounterId) throw Error('Finalizá el encuentro activo antes de usar una plantilla.');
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
      logActivity(tx, template.campaignId, 'Comenzó un combate.');
    });
    return read<Encounter>('encounters', ref.id);
  },
  async nextTurn(id: string) {
    await runTransaction(db, async tx => {
      const { encounter, turn } = await active(tx, id);
      const fighters = await roster(id);
      if (!fighters.length) throw new Error('No hay combatientes en el encuentro.');
      const index = indexOfTurn(fighters, turn);
      const step = stepTurn(fighters, index, turn.round);
      // Transaction reads ensure concurrent health changes are not overwritten by timers.
      const previous = fromDoc<Combatant>(await tx.get(doc(db, 'combatants', fighters[index].id)));
      const next = step.index === index ? previous : fromDoc<Combatant>(await tx.get(doc(db, 'combatants', fighters[step.index].id)));
      const previousLink = await characterLink(tx, previous);
      const nextLink = next === previous ? previousLink : await characterLink(tx, next);
      const save = (fighter: Combatant, health: HealthState, linked: Awaited<ReturnType<typeof characterLink>>) => {
        if (JSON.stringify(healthFields(health)) !== JSON.stringify(healthFields(fighter))) writeHealth(tx, fighter, health, linked);
      };
      const afterEnd = advanceEffects(previous, 'end');
      if (next === previous) save(previous, advanceEffects(afterEnd, 'start'), previousLink);
      else {
        save(previous, afterEnd, previousLink);
        save(next, advanceEffects(next, 'start'), nextLink);
      }
      const shown = writeTurn(tx, encounter, fighters, { ...turn, turnIndex: step.index, round: step.round, activeCombatantId: next.id, started: true });
      // Un turno que el grupo no ve pasar tampoco queda en la bitácora común.
      if (shown.moved) logActivity(tx, encounter.campaignId, `Turno de ${shown.name}, ronda ${shown.round}.`);
      if (shown.id !== next.id) logActivity(tx, encounter.campaignId, `Turno de ${next.name}, ronda ${step.round}.`, 'dm');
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
      if (!encounter?.characterIds?.includes(characterId)) throw new Error('Tu personaje ya no está en este combate.');
      if (action.type === 'concentrationResult' && character.rules.concentrationSaveDC === null) throw new Error('Esa salvación ya se resolvió.');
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
      const life = { alive: 'recuperó 1 de vida', stable: 'quedó estable', dead: 'murió', unconscious: `${next.deathSaves.successes} de 3 éxitos y ${next.deathSaves.failures} de 3 fallos` }[next.rules.lifeState];
      logActivity(tx, character.campaignId, action.type === 'deathSave' ? `${character.name}, salvación de muerte: ${life}.`
        : `${character.name} ${action.success ? 'mantuvo' : 'perdió'} la concentración.`);
    });
    return read<Character>('characters', characterId);
  }
};
