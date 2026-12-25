import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { api } from '../frontend/src/lib/api/api';
import { shareRoll } from '../frontend/src/lib/api/rolls';
import { sparkInventory } from '../frontend/src/lib/api/sparkInventory';
import { LOCALES, setLocale, type Locale } from '../frontend/src/lib/i18n';
import { activityFields, activityText, savedStep, stepText, type ActivityEvent, type StepEvent } from '../frontend/src/lib/rules/activity';
import { rollDice, rollMessage } from '../frontend/src/lib/rules/dice';
import { rollLabel, type RollWhat } from '../frontend/src/lib/rules/rollLabel';
import { readUndo } from '../frontend/src/lib/rules/undo';
import { createEmptyCharacterForm, type Character } from '../frontend/src/lib/types';

const CODES = Object.keys(LOCALES) as Locale[];
afterEach(async () => { await setLocale('es'); });
async function inEvery<T>(read: () => T): Promise<Record<Locale, T>> {
  const result = {} as Record<Locale, T>;
  for (const code of CODES) { await setLocale(code); result[code] = read(); }
  return result;
}
const coins = (gold: number, silver = 0) => ({ platinum: 0, gold, silver, copper: 0 });

// La frase en español es la que se guardaba antes de este cambio, palabra por palabra.
const EVENTS: [ActivityEvent, string][] = [
  [{ kind: 'characterRestored', params: { name: 'Lyra' } }, 'Lyra: se volvió a cargar desde una copia.'],
  [{ kind: 'fundRestored', params: {} }, 'El fondo del grupo se volvió a cargar desde una copia.'],
  [{ kind: 'health', params: { name: 'Lyra', from: 20, to: 12, temporary: 3 } }, 'Lyra: vida 20 → 12; temporales 3.'],
  [{ kind: 'fighterHealth', params: { name: 'Lyra', from: 20, to: 12, temporary: 0, conditions: 1 } }, 'Lyra: vida 20 → 12; temporales 0; 1 estados.'],
  [{ kind: 'healthUndone', params: { name: 'Lyra', from: 12, to: 20 } }, 'Lyra: vida 12 → 20. El DM deshizo un paso.'],
  [{ kind: 'attunementLimit', params: { name: 'Lyra', extra: 2 } }, 'Lyra: puede sintonizar 2 más de lo que marca la regla.'],
  [{ kind: 'attunementLimit', params: { name: 'Lyra', extra: -1 } }, 'Lyra: puede sintonizar 1 menos de lo que marca la regla.'],
  [{ kind: 'attunementLimit', params: { name: 'Lyra', extra: 0 } }, 'Lyra: vuelve al límite de sintonización de la regla.'],
  [{ kind: 'armor', params: { name: 'Lyra', from: 14, to: 16 } }, 'Lyra: CA 14 → 16.'],
  [{ kind: 'rest', params: { name: 'Lyra', long: false } }, 'Lyra: completó un descanso corto.'],
  [{ kind: 'rest', params: { name: 'Lyra', long: true } }, 'Lyra: completó un descanso largo.'],
  [{ kind: 'joined', params: { name: 'Lyra' } }, 'Lyra se incorporó al combate.'],
  [{ kind: 'left', params: { name: 'Lyra' } }, 'Lyra salió del combate.'],
  [{ kind: 'left', params: { name: 'Lyra', undone: true } }, 'Lyra salió del combate. El DM deshizo un paso.'],
  [{ kind: 'returned', params: { name: 'Lyra' } }, 'Lyra volvió al combate. El DM deshizo un paso.'],
  [{ kind: 'turn', params: { name: 'Lyra', round: 2 } }, 'Turno de Lyra, ronda 2.'],
  [{ kind: 'turn', params: { name: 'Lyra', round: 2, back: true } }, 'Vuelve el turno de Lyra, ronda 2.'],
  [{ kind: 'encounterStarted', params: { name: 'Emboscada' } }, 'Comenzó el encuentro Emboscada.'],
  [{ kind: 'encounterStarted', params: {} }, 'Comenzó un combate.'],
  [{ kind: 'encounterEnded', params: {} }, 'El DM finalizó el encuentro.'],
  [{ kind: 'fighterArmor', params: { name: 'Goblin', from: 15, to: 13 } }, 'CA de Goblin: 15 → 13.'],
  [{ kind: 'fighterSettings', params: { name: 'Goblin' } }, 'Cambió la visibilidad o notas de Goblin.'],
  [{ kind: 'creaturesJoined', params: { name: 'Goblin', count: 1 } }, 'Se sumó al combate: Goblin.'],
  [{ kind: 'creaturesJoined', params: { name: 'Goblin', count: 3 } }, 'Se sumaron al combate: 3 × Goblin.'],
  [{ kind: 'creaturesJoined', params: { name: 'Wolf', count: 1, ally: 'Lyra' } }, 'Se sumó al combate: Wolf, invocación de Lyra.'],
  [{ kind: 'creaturesJoined', params: { name: 'Wolf', count: 2, ally: 'Lyra' } }, 'Se sumaron al combate: 2 × Wolf, invocaciones de Lyra.'],
  [{ kind: 'groupHealth', params: { heal: false, changes: [['Lyra', 20, 12], ['Bruna', 9, 0]] } }, 'Daño a varios. Vida: Lyra 20 → 12, Bruna 9 → 0.'],
  [{ kind: 'groupHealth', params: { heal: true, changes: [['Lyra', 12, 20]] } }, 'Curación a varios. Vida: Lyra 12 → 20.'],
  [{ kind: 'deathSave', params: { name: 'Lyra', state: 'alive', successes: 0, failures: 0 } }, 'Lyra, salvación de muerte: recuperó 1 de vida.'],
  [{ kind: 'deathSave', params: { name: 'Lyra', state: 'stable', successes: 0, failures: 0 } }, 'Lyra, salvación de muerte: quedó estable.'],
  [{ kind: 'deathSave', params: { name: 'Lyra', state: 'dead', successes: 0, failures: 3 } }, 'Lyra, salvación de muerte: murió.'],
  [{ kind: 'deathSave', params: { name: 'Lyra', state: 'unconscious', successes: 1, failures: 2 } }, 'Lyra, salvación de muerte: 1 de 3 éxitos y 2 de 3 fallos.'],
  [{ kind: 'concentrationSave', params: { name: 'Lyra', kept: true } }, 'Lyra mantuvo la concentración.'],
  [{ kind: 'concentrationSave', params: { name: 'Lyra', kept: false } }, 'Lyra perdió la concentración.'],
  [{ kind: 'concentrationEnded', params: { name: 'Lyra', spell: 'Bless' } }, 'Lyra dejó de concentrarse en Bless.'],
  [{ kind: 'formTaken', params: { name: 'Lyra', form: 'Wolf' } }, 'Lyra tomó la forma de Wolf.'],
  [{ kind: 'formTaken', params: { name: 'Lyra', form: 'Wolf', spell: true } }, 'Lyra tomó la forma de Wolf por un conjuro.'],
  [{ kind: 'formLeft', params: { name: 'Lyra', form: 'Wolf' } }, 'Lyra dejó la forma de Wolf.'],
  [{ kind: 'poolChanged', params: { name: 'Lyra', pool: 'Forma salvaje (Wild Shape)', key: 'druid:wildshape', from: 2, to: 1 } }, 'Lyra: Forma salvaje (Wild Shape), 2 → 1.'],
  [{ kind: 'poolSaved', params: { name: 'Lyra', pool: 'Espacios nivel 1', key: 'slot1' } }, 'Lyra: configuró el recurso Espacios nivel 1.'],
  [{ kind: 'poolsAdded', params: { name: 'Lyra', count: 4 } }, 'Lyra: agregó 4 recursos.'],
  [{ kind: 'poolRemoved', params: { name: 'Lyra' } }, 'Lyra: quitó un recurso.'],
  [{ kind: 'rollAsked', params: { roll: 'save', key: 'dexterity', dc: 14, names: ['Lyra', 'Bruna'] } }, 'Pidió salvación de destreza, CD 14, a Lyra, Bruna.'],
  [{ kind: 'rollAsked', params: { roll: 'initiative', key: '', names: ['Lyra'] } }, 'Pidió iniciativa, a Lyra.'],
  [{ kind: 'moved', params: { from: 'Lyra', item: 'Torch', count: 3 } }, 'Lyra puso en el fondo del grupo Torch × 3.'],
  [{ kind: 'moved', params: { to: 'Bruna', item: 'Torch', count: 1 } }, 'Torch pasó del fondo del grupo a Bruna.'],
  [{ kind: 'moved', params: { from: 'Lyra', to: 'Bruna', coins: coins(10, 5) } }, 'Lyra le pasó a Bruna 10 de oro y 5 de plata.'],
  [{ kind: 'coinsShared', params: { coins: coins(3), names: ['Lyra'] } }, 'Del fondo del grupo, 3 de oro para Lyra.'],
  [{ kind: 'coinsShared', params: { coins: coins(3), names: ['Lyra', 'Bruna'] } }, 'Del fondo del grupo, 3 de oro para cada uno: Lyra, Bruna.'],
  [{ kind: 'fundAdded', params: { item: 'Rope', count: 2 } }, 'Sumó al fondo del grupo Rope × 2.'],
  [{ kind: 'fundQuantity', params: { item: 'Rope', from: 2, to: 5 } }, 'Fondo del grupo: Rope, de 2 a 5.'],
  [{ kind: 'fundRemoved', params: { item: 'Rope', count: 1 } }, 'Eliminó del fondo del grupo Rope.'],
  [{ kind: 'fundCoins', params: { before: coins(0), after: coins(7) } }, 'Monedas del fondo del grupo: antes nada, ahora 7 de oro.'],
  [{ kind: 'unidentifiedGiven', params: { name: 'Lyra', shown: 'Espada', item: 'Flame Tongue' } }, 'Entregó a Lyra «Espada» sin identificar. Es Flame Tongue.'],
  [{ kind: 'unidentifiedGiven', params: { shown: 'Espada', item: 'Flame Tongue' } }, 'Dejó en el fondo del grupo «Espada» sin identificar. Es Flame Tongue.'],
  [{ kind: 'identified', params: { name: 'Lyra', shown: 'Espada', item: 'Flame Tongue' } }, 'Lyra: «Espada» resultó ser Flame Tongue.'],
  [{ kind: 'identified', params: { name: 'Lyra', shown: 'Espada' } }, 'Lyra: identificó «Espada».'],
  [{ kind: 'identified', params: { shown: 'Espada', item: 'Flame Tongue' } }, 'Fondo del grupo: «Espada» resultó ser Flame Tongue.'],
  [{ kind: 'identified', params: { shown: 'Espada' } }, 'Fondo del grupo: identificó «Espada».'],
  [{ kind: 'equipped', params: { name: 'Lyra', item: 'Shield', on: true, from: 14, to: 16 } }, 'Lyra: se puso Shield. CA 14 → 16.'],
  [{ kind: 'equipped', params: { name: 'Lyra', item: 'Shield', on: true } }, 'Lyra: se puso Shield.'],
  [{ kind: 'equipped', params: { name: 'Lyra', item: 'Shield', on: false, from: 16, to: 14 } }, 'Lyra: se quitó Shield. CA 16 → 14.'],
  [{ kind: 'equipped', params: { name: 'Lyra', item: 'Shield', on: false } }, 'Lyra: se quitó Shield.'],
  [{ kind: 'attuned', params: { name: 'Lyra', item: 'Ring', on: true } }, 'Lyra: se sintonizó con Ring.'],
  [{ kind: 'attuned', params: { name: 'Lyra', item: 'Ring', on: false } }, 'Lyra: soltó la sintonización con Ring.'],
  [{ kind: 'cast', params: { name: 'Lyra', spell: 'Hex' } }, 'Lyra lanzó Hex.'],
  [{ kind: 'cast', params: { name: 'Lyra', spell: 'Hex', how: 'slot', level: 1 } }, 'Lyra lanzó Hex con un espacio de nivel 1.'],
  [{ kind: 'cast', params: { name: 'Lyra', spell: 'Hex', how: 'pact', level: 3 } }, 'Lyra lanzó Hex con un espacio de pacto, nivel 3.'],
  [{ kind: 'cast', params: { name: 'Lyra', spell: 'Eyebite', how: 'arcanum', level: 6 } }, 'Lyra lanzó Eyebite con su arcanum místico, nivel 6.'],
  [{ kind: 'cast', params: { name: 'Lyra', spell: 'Alarm', how: 'ritual' } }, 'Lyra lanzó Alarm como ritual.'],
  [{ kind: 'cast', params: { name: 'Lyra', spell: 'Hex', how: 'free', stopped: 'Bless' } }, 'Lyra lanzó Hex sin gastar un espacio. Dejó de concentrarse en Bless.']
];
const STEPS: [StepEvent, string][] = [
  [{ kind: 'damage', params: { amount: 5, name: 'Lyra' } }, '5 de daño a Lyra'],
  [{ kind: 'heal', params: { amount: 5, name: 'Lyra' } }, 'curar 5 a Lyra'],
  [{ kind: 'temporary', params: { name: 'Lyra' } }, 'la vida temporal de Lyra'],
  [{ kind: 'deathSave', params: { name: 'Lyra' } }, 'la salvación de muerte de Lyra'],
  [{ kind: 'stabilize', params: { name: 'Lyra' } }, 'estabilizar a Lyra'],
  [{ kind: 'knockout', params: { name: 'Lyra' } }, 'dejar inconsciente a Lyra'],
  [{ kind: 'revive', params: { name: 'Lyra' } }, 'revivir a Lyra'],
  [{ kind: 'exhaustion', params: { name: 'Lyra' } }, 'el cansancio de Lyra'],
  [{ kind: 'inspiration', params: { name: 'Lyra' } }, 'la inspiración de Lyra'],
  [{ kind: 'concentration', params: { name: 'Lyra' } }, 'la concentración de Lyra'],
  [{ kind: 'condition', params: { condition: 'Prone', name: 'Lyra', added: true } }, 'poner Derribado a Lyra'],
  [{ kind: 'condition', params: { condition: 'Prone', name: 'Lyra', added: false } }, 'quitar Derribado a Lyra'],
  [{ kind: 'change', params: { name: 'Lyra' } }, 'el cambio en Lyra'],
  [{ kind: 'restart', params: {} }, 'volver a la ronda 1'],
  [{ kind: 'add', params: { name: 'Lyra' } }, 'sumar a Lyra'],
  [{ kind: 'addCharacters', params: { count: 2 } }, 'sumar a 2 personajes'],
  [{ kind: 'addCreatures', params: { count: 3, name: 'Goblin' } }, 'sumar 3 × Goblin'],
  [{ kind: 'initiative', params: { name: 'Lyra' } }, 'la iniciativa de Lyra'],
  [{ kind: 'remove', params: { name: 'Lyra' } }, 'sacar a Lyra'],
  [{ kind: 'reaction', params: { name: 'Lyra' } }, 'la reacción de Lyra'],
  [{ kind: 'legendary', params: { name: 'Lyra' } }, 'la acción legendaria de Lyra'],
  [{ kind: 'turn', params: { name: 'Lyra' } }, 'el paso de turno de Lyra'],
  [{ kind: 'group', params: { amount: 8, heal: false, type: 'fire', count: 3 } }, '8 de daño (fuego) a 3 combatientes'],
  [{ kind: 'group', params: { amount: 8, heal: false, type: 'fire', name: 'Lyra', count: 1 } }, '8 de daño (fuego) a Lyra'],
  [{ kind: 'group', params: { amount: 8, heal: false, count: 3 } }, '8 de daño a 3 combatientes'],
  [{ kind: 'group', params: { amount: 8, heal: true, count: 3 } }, 'curar 8 a 3 combatientes'],
  [{ kind: 'group', params: { amount: 8, heal: true, name: 'Lyra', count: 1 } }, 'curar 8 a Lyra']
];
/** Todos los textos y números que hay adentro. */
const values = (data: unknown): (string | number)[] => (typeof data === 'object' && data ? Object.values(data).flatMap(values) : typeof data === 'boolean' ? [] : [data as string | number]);
/** Palabras del español que no están en las otras frases. */
const SPANISH = /[¿¡«»ñ]|\b(vida|daño|descanso|ronda|combate|fondo|estados|lanzó|completó|volvió|curar|sumar|quitar|poner|sacar|iniciativa|salvación|espacio|se puso|deshizo|recurso)\b/i;

describe('la frase de cada suceso', () => {
  test('la guardada es la de siempre, con cualquier idioma elegido', async () => {
    const seen = await inEvery(() => [...EVENTS.map(([event]) => activityFields(event).message), ...STEPS.map(([step]) => savedStep(step))]);
    for (const code of CODES) expect(seen[code]).toEqual([...EVENTS, ...STEPS].map(([, text]) => text));
  });
  test('la que se ve está en el idioma de quien lee', async () => {
    const seen = await inEvery(() => [...EVENTS.map(([event]) => activityText(activityFields(event))), ...STEPS.map(([event]) => stepText({ label: '?', event }))]);
    expect(seen.es).toEqual([...EVENTS, ...STEPS].map(([, text]) => text));
    for (const code of ['en', 'zh-Hans'] as const) expect(seen[code].filter((text) => SPANISH.test(text))).toEqual([]);
    for (const code of ['en', 'pt-BR', 'zh-Hans'] as const) for (const [index, text] of seen[code].entries()) expect(text, seen.es[index]).not.toMatch(/undefined|NaN|\[object|^\?$/);
    // En portugués algunas frases cortas son iguales («Lyra: CA 14 → 16.»), pero no la mayoría.
    expect(seen['pt-BR'].filter((text, index) => text === seen.es[index]).length).toBeLessThan(12);
    expect([seen.en[3], seen['pt-BR'][3], seen['zh-Hans'][3]]).toEqual(['Lyra: HP 20 → 12; temporary 0; 1 condition.', 'Lyra: PV 20 → 12; temporários 0; 1 condição.', 'Lyra：生命值 20 → 12；临时生命值 0；1 个状态。']);
  });
  test('lo viejo, y lo que no se entiende, muestra la frase guardada', async () => {
    const message = 'Lyra: vida 20 → 12; temporales 3.';
    const params = JSON.stringify({ name: 'Lyra', from: 20, to: 12, temporary: 3 });
    const odd = [{}, { kind: 'health' }, { paramsJson: params }, { kind: 'delFuturo', paramsJson: params }, { kind: 'constructor', paramsJson: params }, { kind: 'health', paramsJson: '{' }, { kind: 'health', paramsJson: 'null' },
      { kind: 'health', paramsJson: '[]' }, { kind: 'health', paramsJson: '{"name":"Lyra"}' }, { kind: 'health', paramsJson: '{"name":{"a":1},"from":20,"to":12,"temporary":3}' }, { kind: 'groupHealth', paramsJson: '{"heal":true,"changes":[[1,2,3]]}' },
      { kind: 'undone', paramsJson: '{"step":{"kind":"toString","params":{}}}' }, { kind: 'roll', paramsJson: '{"total":3}' }];
    const seen = await inEvery(() => odd.map((fields) => activityText({ message, ...fields })));
    for (const code of CODES) expect(seen[code]).toEqual(odd.map(() => message));
    expect(await inEvery(() => stepText({ label: 'sacar a Goblin' }))).toEqual(Object.fromEntries(CODES.map((code) => [code, 'sacar a Goblin'])));
  });
  test('si los datos no entran, va solo la frase', () => {
    const changes = Array.from({ length: 60 }, (_, index) => [`${'Goblin arquero de la marca '.repeat(3)}${index}`, 7, 0] as [string, number, number]);
    const fields = activityFields({ kind: 'groupHealth', params: { heal: false, changes } });
    expect(Object.keys(fields)).toEqual(['message']);
    expect(fields.message).toHaveLength(1500);
  });
});

describe('las tiradas', () => {
  const dice = rollDice('1d20+5', { label: 'Sigilo', mode: 'advantage', die: () => 20 });
  test('una vieja traduce el desglose; una nueva, también qué se tiró', async () => {
    const message = rollMessage(dice, 'Lyra');
    expect(message).toBe('🎲 Lyra · Sigilo: 25 — 1d20 ventaja (20, 20) + 5 · ¡20 natural!');
    expect(await inEvery(() => activityText({ message }))).toEqual({
      en: '🎲 Lyra · Sigilo: 25 — 1d20 advantage (20, 20) + 5 · Natural 20!', es: message,
      'pt-BR': '🎲 Lyra · Sigilo: 25 — 1d20 vantagem (20, 20) + 5 · 20 natural!', 'zh-Hans': '🎲 Lyra · Sigilo: 25 — 1d20 优势 (20, 20) + 5 · 自然 20！'
    });
    const fields = activityFields({ kind: 'roll', params: { author: 'Lyra', label: 'Sigilo', what: { kind: 'skill', key: 'Stealth' }, total: 25, detail: dice.detail, natural: 20 } }, message);
    expect(fields.message).toBe(message);
    const seen = await inEvery(() => activityText(fields));
    expect([seen.en, seen.es]).toEqual(['🎲 Lyra · Stealth: 25 — 1d20 advantage (20, 20) + 5 · Natural 20!', message]);
  });
  test('todo lo que se puede tirar tiene nombre en los cuatro', async () => {
    const all: RollWhat[] = [{ kind: 'save', key: 'dexterity', reason: 'Fireball' }, { kind: 'ability', key: 'strength' }, { kind: 'score', key: 'strength' }, { kind: 'skill', key: 'Stealth' }, { kind: 'initiative', key: '' }, { kind: 'attack', key: 'Mace' },
      { kind: 'damage', key: 'Mace', type: 'bludgeoning' }, { kind: 'damage', key: 'Mace', type: 'bludgeoning', twoHanded: true, critical: true }, { kind: 'action', key: 'Bite' }, { kind: 'critical', key: 'Bite' }, { kind: 'action', key: '' }, { kind: 'deathSave', key: '' }, { kind: 'concentration', key: '12' }];
    const seen = await inEvery(() => all.map(rollLabel));
    expect(seen.en).toEqual(['Dexterity save (Fireball)', 'Strength check', 'Strength', 'Stealth', 'Initiative', 'Attack with Mace', 'Mace damage (bludgeoning)', 'Mace two-handed damage (bludgeoning), critical', 'Bite (attack)', 'Bite (critical)', '(attack)', 'Death save', 'Concentration save, DC 12']);
    expect(seen.es).toEqual(['Salvación de Destreza (Fireball)', 'Prueba de Fuerza', 'Fuerza', 'Sigilo', 'Iniciativa', 'Ataque con Mace', 'Daño contundente de Mace', 'Daño contundente de Mace a dos manos, crítico', 'Bite (ataque)', 'Bite (crítico)', '(ataque)', 'Salvación de muerte', 'Salvación de concentración, CD 12']);
    for (const code of ['pt-BR', 'zh-Hans'] as const) for (const text of seen[code]) expect(text).not.toBe('');
  });
});

describe('con las reglas de Firestore', () => {
  let env: RulesTestEnvironment;
  function login(uid: string) {
    state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
    state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
  }
  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-dnd-activity', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
  });
  beforeEach(async () => { await env.clearFirestore(); });
  afterAll(async () => { await env?.cleanup(); });

  async function table() {
    login('dm');
    const campaign = await api.createCampaign({ name: 'Aventura' });
    const link = await api.invitationLinks.generate(campaign.id, { maxUses: 5, expiresIn: 1 });
    login('lyra');
    await api.invitationLinks.join(link.code);
    const lyra: Character = await api.createCharacter(campaign.id, { ...createEmptyCharacterForm(), name: 'Lyra' });
    return { id: campaign.id, lyra };
  }
  const entries = async (campaignId: string, visibility: 'public' | 'dm') =>
    (await getDocs(query(collection(state.db, 'campaign_activity'), where('campaignId', '==', campaignId), where('visibility', '==', visibility)))).docs.map((entry) => entry.data() as any);
  const write = (campaignId: string, fields: Record<string, unknown> = {}) => {
    const ref = doc(collection(state.db, 'campaign_activity'));
    return setDoc(ref, { id: ref.id, campaignId, actorId: state.auth.currentUser.uid, actorName: 'Lyra', message: 'Lyra: vida 1 → 2.', visibility: 'public', createdAt: serverTimestamp(), ...fields });
  };

  test('aceptan la entrada de una versión anterior y la nueva, y nada más', async () => {
    const { id } = await table();
    const event = { kind: 'health', paramsJson: '{"name":"Lyra"}' };
    await assertSucceeds(write(id));
    await assertSucceeds(write(id, event));
    await assertSucceeds(write(id, { kind: 'a'.repeat(40), paramsJson: 'x'.repeat(3000) }));
    // Uno sin el otro, tipos que no son, tamaños de más y campos de más.
    const wrong: Record<string, unknown>[] = [{ kind: 'health' }, { paramsJson: '{}' }, { ...event, kind: '' }, { ...event, kind: 'a'.repeat(41) }, { ...event, kind: 'con espacio' }, { ...event, kind: '<b>' }, { ...event, kind: 'health\nx' }, { ...event, kind: 7 }, { ...event, kind: null },
      { ...event, kind: ['health'] }, { ...event, paramsJson: '' }, { ...event, paramsJson: 'x'.repeat(3001) }, { ...event, paramsJson: { name: 'Lyra' } }, { ...event, paramsJson: null }, { ...event, params: {} }, { ...event, extra: 1 },
      { ...event, message: '' }, { ...event, message: 'x'.repeat(1501) }, { ...event, message: 5 }, { ...event, actorId: 'dm' }, { ...event, visibility: 'players' }, { ...event, createdAt: new Date(0) }];
    for (const fields of wrong) await assertFails(write(id, fields));
    login('extrano');
    await assertFails(write(id, event));
  });

  test('no cambia quién lee, corrige ni borra', async () => {
    const { id } = await table();
    const event = { kind: 'fighterHealth', paramsJson: '{"name":"Goblin"}' };
    login('dm');
    await write(id, { ...event, visibility: 'dm' });
    await write(id, event);
    const secret = (await entries(id, 'dm'))[0].id;
    const open = (await entries(id, 'public')).find((entry) => entry.kind === event.kind).id;
    await assertFails(updateDoc(doc(state.db, 'campaign_activity', open), { paramsJson: '{}' }));
    login('lyra');
    await assertFails(getDoc(doc(state.db, 'campaign_activity', secret)));
    await assertFails(entries(id, 'dm'));
    await assertSucceeds(getDoc(doc(state.db, 'campaign_activity', open)));
    await assertFails(updateDoc(doc(state.db, 'campaign_activity', open), { kind: 'health' }));
    await assertFails(deleteDoc(doc(state.db, 'campaign_activity', open)));
    login('extrano');
    await assertFails(getDoc(doc(state.db, 'campaign_activity', open)));
    login('dm');
    await assertSucceeds(deleteDoc(doc(state.db, 'campaign_activity', open)));
  });

  test('lo que el DM reserva no aparece en ningún dato de un suceso público', async () => {
    const { id, lyra } = await table();
    login('dm');
    const encounter = await api.createEncounter(id, 'Emboscada de Vecna');
    await api.addCombatant(encounter.id, { type: 'character', characterId: lyra.id, initiative: 10, maxHp: 1, armorClass: 1, undo: { id: api.newUndoId(), count: 1 } });
    const spec = { initiativeBonus: 0, maxHp: 30, armorClass: 12, monsterSlug: '', creatureSource: '', hideStats: true, notes: 'NotaSecreta' };
    await api.addCreatureGroup(encounter.id, { ...spec, name: 'Asesino oculto', initiative: 20, hidden: true, count: 2 });
    await api.addCreatureGroup(encounter.id, { ...spec, name: 'Bandido', initiative: 5, hidden: false });
    const fighters = await api.getCombatants(encounter.id);
    const hidden = fighters.filter((fighter) => fighter.hidden);
    const bandit = fighters.find((fighter) => fighter.name === 'Bandido')!;
    await api.applyCombatantHealth(hidden[0].id, { type: 'damage', amount: 13 });
    await api.applyGroupHealth(encounter.id, { type: 'damage', amount: 1, damageType: 'fire' }, fighters.map((fighter) => ({ id: fighter.id })));
    await api.undoCombat(encounter.id, readUndo((await api.getEncounterTurn(encounter.id)).undoJson).at(-1)!.id);
    await api.setCombatVisibility(bandit.id, { hidden: false, hideStats: true, notes: 'OtraNota', armorClass: 17 });
    for (let index = 0; index < 5; index++) await api.nextTurn(encounter.id);
    await api.undoCombat(encounter.id, readUndo((await api.getEncounterTurn(encounter.id)).undoJson).at(-1)!.id);
    await api.updateCombatant(hidden[1].id, { initiative: 3 });
    await api.removeCombatant(hidden[1].id);
    await api.undoCombat(encounter.id, readUndo((await api.getEncounterTurn(encounter.id)).undoJson).at(-1)!.id);
    await api.askRoll(id, { kind: 'save', key: 'dexterity', dc: 19, reason: '', characters: [lyra], creatures: [{ id: hidden[0].id, name: 'Asesino oculto 1', total: 27, detail: '1d20 (20) + 7' }], encounterId: encounter.id });
    await sparkInventory.createUnidentified(lyra.id, { name: 'Flame Tongue', type: 'other', quantity: 1, value: 5000, description: '' } as any, { name: 'Espada con runas', description: '' });
    login('lyra');
    await shareRoll(id, rollDice('1d20', { label: 'Tirada reservada' }), 'Lyra', 'dm');
    await assertFails(entries(id, 'dm'));
    const open = await entries(id, 'public');
    expect(open.length).toBeGreaterThan(6);
    for (const entry of open) {
      expect(JSON.stringify(entry)).not.toMatch(/Asesino|oculto|Vecna|Secreta|OtraNota|Flame|runas|reservada|"dc"|hidden/i);
      // De una criatura a la vista tampoco van su vida ni su armadura.
      if (/Bandido/.test(JSON.stringify(entry))) expect(['creaturesJoined', 'turn']).toContain(entry.kind);
      // Los datos no dicen nada que no diga la frase, salvo que es una sola criatura.
      for (const value of values(JSON.parse(entry.paramsJson)).filter((value) => value !== 1)) expect(entry.message).toContain(String(value));
    }
    login('dm');
    const secrets = JSON.stringify(await entries(id, 'dm'));
    for (const text of ['Asesino oculto', 'Flame Tongue', 'Tirada reservada', 'rollAsked']) expect(secrets).toContain(text);
    // Un turno que el grupo no ve pasar no deja un hueco: no hay sucesos públicos sin nombre.
    expect(open.filter((entry) => entry.kind === 'turn').map((entry) => JSON.parse(entry.paramsJson).name).every((name) => ['Lyra', 'Bandido'].includes(name))).toBe(true);
  });

  test('deshacer: el paso nuevo y el guardado por una versión anterior', async () => {
    const { id, lyra } = await table();
    login('dm');
    const encounter = await api.createEncounter(id, 'Combate de prueba', true);
    await api.addCombatant(encounter.id, { type: 'character', characterId: lyra.id, initiative: 10, maxHp: 1, armorClass: 1 });
    const [fighter] = await api.getCombatants(encounter.id);
    await api.addCondition(fighter.id, 'Prone', '', null, 'end');
    const last = async () => readUndo((await api.getEncounterTurn(encounter.id)).undoJson).at(-1)!;
    const step = await last();
    expect(step).toMatchObject({ label: 'poner Derribado a Lyra', event: { kind: 'condition' } });
    expect(await inEvery(() => stepText(step))).toEqual({ en: 'adding Prone to Lyra', es: 'poner Derribado a Lyra', 'pt-BR': 'aplicar Caído em Lyra', 'zh-Hans': '为Lyra添加倒地' });
    await api.undoCombat(encounter.id, step.id);
    // Como lo guardaba antes: solo la frase.
    await api.addCondition(fighter.id, 'Prone', '', null, 'end');
    const { event, ...old } = await last();
    await updateDoc(doc(state.db, 'encounter_turns', encounter.id), { undoJson: JSON.stringify([old]) });
    await setLocale('en');
    expect(stepText(await last())).toBe('poner Derribado a Lyra');
    await api.undoCombat(encounter.id, old.id);
    expect((await api.getCombatants(encounter.id))[0].conditions).toEqual([]);
    const undone = (await entries(id, 'dm')).filter((entry) => entry.message.startsWith('Deshizo'));
    expect(undone.map((entry) => entry.message)).toEqual(Array(2).fill('Deshizo poner Derribado a Lyra.'));
    expect(undone.map(activityText).sort()).toEqual(['Deshizo poner Derribado a Lyra.', 'Undid: adding Prone to Lyra.']);
  });
});

test('un contador: se guarda con su nombre de siempre y se lee con la etiqueta', async () => {
  const name = 'Segundo aliento (Second Wind)';
  const change = (extra: object) => activityFields({ kind: 'poolChanged', params: { name: 'Bruna', pool: name, from: 2, to: 1, ...extra } });
  const saved = 'Bruna: Segundo aliento (Second Wind), 2 → 1.';
  // Con clave, y como lo anotaba una ficha vieja.
  for (const entry of [change({ key: 'fighter:secondwind' }), change({})]) {
    expect(entry.message).toBe(saved);
    expect(activityText(entry)).toBe('Bruna: Tomar aliento (Second Wind), 2 → 1.');
  }
  // El que la persona llamó así, y las entradas que solo tienen la frase.
  expect(activityText(change({ key: 'fighter:secondwind', custom: true }))).toBe(saved);
  expect(activityText({ message: saved })).toBe(saved);
});
