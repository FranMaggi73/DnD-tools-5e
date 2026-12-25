import { locale, m } from '$lib/i18n';
import { saved, savedActivity } from '$lib/i18n/saved';
import type { Currency } from '$lib/api/inventory';
import type { Messages } from '$lib/i18n/types';
import type { ConditionName, DamageType } from './2024';
import { poolLabel } from './classResources';
import { COINS, coinText, savedCoinText } from './coins';
import { isRollMessage, ROLL_PREFIX } from './dice';
import { isRollWhat, shownRollLabel, type RollWhat } from './rollLabel';
import { catalogName, creatureName } from '$lib/api/catalogText';
import { answerDetail, requestLabel, savedRequestLabel, type RequestKind } from './rollRequest';
import { rollDetail } from '$lib/utils/rollText';
import { damageLabel } from '$lib/utils/itemLabels';

// Lo que pasa en la campaña se guarda como suceso (`kind` y sus datos) y la frase se arma al mostrarlo, en el idioma
// de quien lee. Al lado va `message`, la misma frase en español: es lo que muestran las entradas viejas y lo que lee
// una pestaña abierta con la versión anterior.
//
// Los datos los lee cualquiera que pueda leer el suceso, aunque la pantalla no los muestre. En uno público va solo lo
// que ya dice la frase: nunca «había una criatura oculta», ni un dato de más «por si sirve».

type Change = [name: string, from: number, to: number];
interface Values { text: string; number: number; flag: boolean; names: string[]; coins: Currency; changes: Change[]; what: RollWhat }
type Shape = Record<string, keyof Values | `${keyof Values}?`>;
type Params<S extends Shape> =
  { [K in keyof S as S[K] extends keyof Values ? K : never]: S[K] extends keyof Values ? Values[S[K]] : never } &
  { [K in keyof S as S[K] extends keyof Values ? never : K]?: S[K] extends `${infer V extends keyof Values}?` ? Values[V] : never };

/** Las palabras con las que se arma una frase: las del idioma elegido o, para guardarla, las del español. */
interface Words {
  events: Messages['activity']['events'];
  steps: Messages['activity']['steps'];
  separator: string;
  pool: (name: string, key?: string, custom?: boolean) => string;
  coins: (coins: Currency) => string;
  condition: (name: string) => string;
  damage: (type: string) => string;
  asked: (kind: RequestKind, key: string) => string;
  /** Los nombres del catálogo, que se guardan en inglés. */
  catalog?: (kind: string, params: any) => any;
}
const STORED: Words = {
  events: savedActivity.events,
  steps: savedActivity.steps,
  separator: ', ',
  pool: (name) => name,
  coins: savedCoinText,
  condition: (name) => saved.conditions[name as ConditionName]?.label || name,
  damage: (type) => (saved.damage[type as DamageType] || type).toLowerCase(),
  asked: (kind, key) => savedRequestLabel({ kind, key }).toLowerCase()
};
const shown = (): Words => ({
  events: m.activity.events,
  steps: m.activity.steps,
  separator: m.combat.separator,
  pool: (name, key, custom) => poolLabel({ name, key, custom }),
  coins: coinText,
  condition: (name) => m.rules.conditions[name as ConditionName]?.label || name,
  damage: (type) => damageLabel(type).toLowerCase(),
  // En español va en el medio de la frase.
  asked: (kind, key) => (locale() === 'es' ? requestLabel({ kind, key }).toLowerCase() : requestLabel({ kind, key })),
  catalog: catalogNames
});
/**
 * Solo donde se sabe qué se nombra. `name` casi siempre puede ser un personaje, y a «Scout» lo bautizó su jugador:
 * queda como se guardó.
 */
function catalogNames(kind: string, params: any) {
  const { name, item, spell, stopped, form } = params;
  return {
    ...params,
    ...(['creaturesJoined', 'addCreatures'].includes(kind) && { name: creatureName(name) }),
    ...(item && { item: catalogName('items', item) }),
    ...(typeof spell === 'string' && { spell: catalogName('spells', spell) }),
    ...(stopped && { stopped: catalogName('spells', stopped) }),
    ...(form && { form: creatureName(form) })
  };
}

const define = <const S extends Shape>(shape: S, text: (params: Params<S>, words: Words) => string) => ({ shape, text });
const times = (item: string, count = 1) => (count > 1 ? `${item} × ${count}` : item);
const NAME = { name: 'text' } as const;

/** Los pasos del DM que se pueden deshacer. */
const STEPS = {
  damage: define({ amount: 'number', name: 'text' }, (p, { steps }) => steps.damage(p.amount, p.name)),
  heal: define({ amount: 'number', name: 'text' }, (p, { steps }) => steps.heal(p.amount, p.name)),
  temporary: define(NAME, (p, { steps }) => steps.temporary(p.name)),
  deathSave: define(NAME, (p, { steps }) => steps.deathSave(p.name)),
  stabilize: define(NAME, (p, { steps }) => steps.stabilize(p.name)),
  knockout: define(NAME, (p, { steps }) => steps.knockout(p.name)),
  revive: define(NAME, (p, { steps }) => steps.revive(p.name)),
  exhaustion: define(NAME, (p, { steps }) => steps.exhaustion(p.name)),
  inspiration: define(NAME, (p, { steps }) => steps.inspiration(p.name)),
  concentration: define(NAME, (p, { steps }) => steps.concentration(p.name)),
  condition: define({ condition: 'text', name: 'text', added: 'flag' }, (p, { steps, condition }) => (p.added ? steps.conditionAdded : steps.conditionRemoved)(condition(p.condition), p.name)),
  change: define(NAME, (p, { steps }) => steps.change(p.name)),
  restart: define({}, (_, { steps }) => steps.restart),
  add: define(NAME, (p, { steps }) => steps.add(p.name)),
  addCharacters: define({ count: 'number' }, (p, { steps }) => steps.addCharacters(p.count)),
  addCreatures: define({ count: 'number', name: 'text' }, (p, { steps }) => steps.addCreatures(p.count, p.name)),
  initiative: define(NAME, (p, { steps }) => steps.initiative(p.name)),
  remove: define(NAME, (p, { steps }) => steps.remove(p.name)),
  reaction: define(NAME, (p, { steps }) => steps.reaction(p.name)),
  legendary: define(NAME, (p, { steps }) => steps.legendary(p.name)),
  turn: define(NAME, (p, { steps }) => steps.turn(p.name)),
  /** A varios de una vez: el nombre va solo si al final era uno. */
  group: define({ amount: 'number', heal: 'flag', type: 'text?', name: 'text?', count: 'number' }, ({ amount, heal, type, name, count }, { steps, damage }) => {
    if (heal) return name ? steps.heal(amount, name) : steps.healMany(amount, count);
    if (type) return name ? steps.typedDamage(amount, damage(type), name) : steps.typedDamageMany(amount, damage(type), count);
    return name ? steps.damage(amount, name) : steps.damageMany(amount, count);
  })
};

const MOVE = { name: 'text', from: 'number', to: 'number' } as const;
/** Lo que se anota en la bitácora. Los nombres de los tipos se guardan: no se cambian ni se reusan para otra cosa. */
const EVENTS = {
  characterRestored: define(NAME, (p, { events }) => events.characterRestored(p.name)),
  fundRestored: define({}, (_, { events }) => events.fundRestored),
  health: define({ ...MOVE, temporary: 'number' }, (p, { events }) => events.health(p.name, p.from, p.to, p.temporary)),
  fighterHealth: define({ ...MOVE, temporary: 'number', conditions: 'number' }, (p, { events }) => events.fighterHealth(p.name, p.from, p.to, p.temporary, p.conditions)),
  healthUndone: define(MOVE, (p, { events }) => events.healthUndone(p.name, p.from, p.to)),
  attunementLimit: define({ name: 'text', extra: 'number' }, ({ name, extra }, { events }) =>
    extra > 0 ? events.attunementMore(name, extra) : extra < 0 ? events.attunementLess(name, -extra) : events.attunementRule(name)),
  armor: define(MOVE, (p, { events }) => events.armor(p.name, p.from, p.to)),
  rest: define({ name: 'text', long: 'flag' }, (p, { events }) => (p.long ? events.longRest : events.shortRest)(p.name)),
  joined: define(NAME, (p, { events }) => events.joined(p.name)),
  left: define({ name: 'text', undone: 'flag?' }, (p, { events }) => (p.undone ? events.leftUndone : events.left)(p.name)),
  returned: define(NAME, (p, { events }) => events.returned(p.name)),
  turn: define({ name: 'text', round: 'number', back: 'flag?' }, (p, { events }) => (p.back ? events.turnBack : events.turn)(p.name, p.round)),
  encounterStarted: define({ name: 'text?' }, (p, { events }) => (p.name ? events.encounterStarted(p.name) : events.combatStarted)),
  encounterEnded: define({}, (_, { events }) => events.encounterEnded),
  fighterArmor: define(MOVE, (p, { events }) => events.fighterArmor(p.name, p.from, p.to)),
  fighterSettings: define(NAME, (p, { events }) => events.fighterSettings(p.name)),
  creaturesJoined: define({ name: 'text', count: 'number', ally: 'text?' }, ({ name, count, ally }, { events }) =>
    ally ? (count === 1 ? events.summonJoined(name, ally) : events.summonsJoined(count, name, ally)) : count === 1 ? events.creatureJoined(name) : events.creaturesJoined(count, name)),
  groupHealth: define({ heal: 'flag', changes: 'changes' }, ({ heal, changes }, { events, separator }) =>
    (heal ? events.groupHealing : events.groupDamage)(changes.map((change) => events.change(...change)).join(separator))),
  deathSave: define({ name: 'text', state: 'text', successes: 'number', failures: 'number' }, ({ name, state, successes, failures }, { events }) =>
    state === 'alive' ? events.deathSaveAlive(name) : state === 'stable' ? events.deathSaveStable(name) : state === 'dead' ? events.deathSaveDead(name) : events.deathSaveCount(name, successes, failures)),
  concentrationSave: define({ name: 'text', kept: 'flag' }, (p, { events }) => (p.kept ? events.concentrationKept : events.concentrationLost)(p.name)),
  concentrationEnded: define({ name: 'text', spell: 'text' }, (p, { events }) => events.concentrationEnded(p.name, p.spell)),
  formTaken: define({ name: 'text', form: 'text', spell: 'flag?' }, (p, { events }) => (p.spell ? events.formBySpell : events.formTaken)(p.name, p.form)),
  formLeft: define({ name: 'text', form: 'text' }, (p, { events }) => events.formLeft(p.name, p.form)),
  poolChanged: define({ ...MOVE, pool: 'text', key: 'text?', custom: 'flag?' }, (p, { events, pool }) => events.poolChanged(p.name, pool(p.pool, p.key, p.custom), p.from, p.to)),
  poolSaved: define({ name: 'text', pool: 'text', key: 'text?', custom: 'flag?' }, (p, { events, pool }) => events.poolSaved(p.name, pool(p.pool, p.key, p.custom))),
  poolsAdded: define({ name: 'text', count: 'number' }, (p, { events }) => events.poolsAdded(p.name, p.count)),
  poolRemoved: define(NAME, (p, { events }) => events.poolRemoved(p.name)),
  rollAsked: define({ roll: 'text', key: 'text', dc: 'number?', names: 'names' }, ({ roll, key, dc, names }, { events, asked, separator }) => {
    const what = asked(roll as RequestKind, key);
    const who = names.join(separator);
    return dc === undefined ? events.rollAsked(what, who) : events.rollAskedDc(what, dc, who);
  }),
  /** Objetos o monedas que cambian de manos. Sin `from` o sin `to`, es el fondo del grupo. */
  moved: define({ from: 'text?', to: 'text?', item: 'text?', count: 'number?', coins: 'coins?' }, ({ from, to, item, count, coins }, words) => {
    const what = coins ? words.coins(coins) : times(item || '', count);
    return !to ? words.events.toFund(from || '', what) : !from ? words.events.fromFund(what, to) : words.events.gave(from, to, what);
  }),
  coinsShared: define({ coins: 'coins', names: 'names' }, ({ coins, names }, words) =>
    (names.length > 1 ? words.events.coinsSharedEach : words.events.coinsShared)(words.coins(coins), names.join(words.separator))),
  fundAdded: define({ item: 'text', count: 'number' }, (p, { events }) => events.fundAdded(times(p.item, p.count))),
  fundQuantity: define({ item: 'text', from: 'number', to: 'number' }, (p, { events }) => events.fundQuantity(p.item, p.from, p.to)),
  fundRemoved: define({ item: 'text', count: 'number' }, (p, { events }) => events.fundRemoved(times(p.item, p.count))),
  fundCoins: define({ before: 'coins', after: 'coins' }, (p, { events, coins }) => events.fundCoins(coins(p.before), coins(p.after))),
  /** Lleva el nombre verdadero: solo para el DM. */
  unidentifiedGiven: define({ name: 'text?', shown: 'text', item: 'text' }, (p, { events }) => (p.name ? events.unidentifiedGiven(p.name, p.shown, p.item) : events.unidentifiedInFund(p.shown, p.item))),
  identified: define({ name: 'text?', shown: 'text', item: 'text?' }, ({ name, shown: was, item }, { events }) =>
    name ? (item ? events.identified(name, was, item) : events.identifiedOnly(name, was)) : item ? events.fundIdentified(was, item) : events.fundIdentifiedOnly(was)),
  equipped: define({ name: 'text', item: 'text', on: 'flag', from: 'number?', to: 'number?' }, ({ name, item, on, from, to }, { events }) =>
    from === undefined || to === undefined ? (on ? events.equipped : events.unequipped)(name, item) : (on ? events.equippedArmor : events.unequippedArmor)(name, item, from, to)),
  attuned: define({ name: 'text', item: 'text', on: 'flag' }, (p, { events }) => (p.on ? events.attuned : events.unattuned)(p.name, p.item)),
  /** `how`: de dónde salió la energía (`slot`, `pact`, `arcanum`), `ritual`, `free` o nada si es un truco. */
  cast: define({ name: 'text', spell: 'text', how: 'text?', level: 'number?', stopped: 'text?' }, ({ name, spell, how, level = 0, stopped }, { events }) => {
    const text = how === 'slot' ? events.castSlot(name, spell, level) : how === 'pact' ? events.castPact(name, spell, level) : how === 'arcanum' ? events.castArcanum(name, spell, level)
      : how === 'ritual' ? events.castRitual(name, spell) : how === 'free' ? events.castFree(name, spell) : events.cast(name, spell);
    return stopped ? events.stoppedPrevious(text, stopped) : text;
  })
};
/**
 * Una tirada compartida. `what` dice qué se tiró cuando la app lo sabe; `label` es lo que se ve en la pantalla de quien
 * tira, y queda para lo que no tiene traducción, como el nombre de una acción.
 */
const ROLL = { author: 'text?', label: 'text?', what: 'what?', total: 'number', detail: 'text', natural: 'number?' } as const;

type Definitions = Record<string, { shape: Shape; text: (params: any, words: Words) => string }>;
type EventOf<D extends Definitions> = { [K in keyof D & string]: { kind: K; params: Parameters<D[K]['text']>[0] } }[keyof D & string];
export type StepEvent = EventOf<typeof STEPS>;
export type ActivityEvent = EventOf<typeof EVENTS>;
export type RollEvent = { kind: 'roll'; params: Params<typeof ROLL> };
/** Deshacer un paso: adentro va el paso, para decirlo también en el idioma de quien lee. */
type UndoneEvent = { kind: 'undone'; params: { step: StepEvent } };

const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= 2000;
const isNumber = (value: unknown): value is number => Number.isSafeInteger(value);
const CHECK: Record<keyof Values, (value: any) => boolean> = {
  text: isText,
  number: isNumber,
  flag: (value) => typeof value === 'boolean',
  names: (value) => Array.isArray(value) && value.length > 0 && value.every(isText),
  coins: (value) => !!value && COINS.every((coin) => isNumber(value[coin])),
  changes: (value) => Array.isArray(value) && value.length > 0 && value.every((change) => Array.isArray(change) && change.length === 3 && isText(change[0]) && isNumber(change[1]) && isNumber(change[2])),
  what: isRollWhat
};
/** Lo escribe el navegador de otra persona: si falta un dato o no es lo que tiene que ser, no se usa nada. */
function valid(shape: Shape, params: unknown): boolean {
  if (!params || typeof params !== 'object' || Array.isArray(params)) return false;
  return Object.entries(shape).every(([key, type]) => {
    const value = Object.hasOwn(params, key) ? (params as Record<string, unknown>)[key] : undefined;
    return value === undefined ? type.endsWith('?') : CHECK[type.replace('?', '') as keyof Values](value);
  });
}
/** La frase, o null si no se reconoce el tipo, por ejemplo porque es de una versión más nueva. */
function sentence(definitions: Definitions, event: unknown, words: Words): string | null {
  const { kind, params } = (event ?? {}) as { kind?: unknown; params?: unknown };
  if (typeof kind !== 'string' || !Object.hasOwn(definitions, kind) || !valid(definitions[kind].shape, params)) return null;
  return definitions[kind].text(words.catalog?.(kind, params) ?? params, words);
}

/** El paso, como lo guarda y lo muestra una versión anterior: en español. */
export const savedStep = (step: StepEvent): string => sentence(STEPS, step, STORED) || '';
/** El paso en el idioma elegido. Los guardados antes traen solo la frase. */
export const stepText = (step: { label: string; event?: unknown }): string => sentence(STEPS, step.event, shown()) ?? step.label;
export const undoneEvent = (step: { label: string; event?: unknown }): UndoneEvent | string =>
  sentence(STEPS, step.event, STORED) === null ? savedActivity.events.undid(step.label) : { kind: 'undone', params: { step: step.event as StepEvent } };

/** Con más que esto se guarda solo la frase: es el tope que aceptan las reglas para `paramsJson`. */
const MAX_PARAMS = 3000;
export interface ActivityFields { message: string; kind?: string; paramsJson?: string }
/** Lo que se guarda de un suceso. `message` se puede dar hecho, como el de una tirada. */
export function activityFields(event: ActivityEvent | UndoneEvent | RollEvent | string, message?: string): ActivityFields {
  if (typeof event === 'string') return { message: event.slice(0, 1500) };
  const text = message ?? (event.kind === 'undone' ? savedActivity.events.undid(savedStep(event.params.step)) : sentence(EVENTS, event, STORED)) ?? '';
  const paramsJson = JSON.stringify(event.params);
  return { message: text.slice(0, 1500), ...(paramsJson.length <= MAX_PARAMS ? { kind: event.kind, paramsJson } : {}) };
}

const highlight = (natural?: number | null) => (natural === 20 ? ` · ${m.rolls.tray.natural20}` : natural === 1 ? ` · ${m.rolls.tray.natural1}` : '');
/** El desglose y el resultado natural, en el idioma elegido. */
export const rollResult = (detail: string, natural?: number | null): string => `${answerDetail(detail)}${highlight(natural)}`;
function rollText({ author, label, what, total, detail, natural }: RollEvent['params']): string {
  const subject = [author, (what && shownRollLabel(what)) || label].filter(Boolean).join(' · ') || m.rolls.tray.untitled;
  return `${ROLL_PREFIX}${m.activity.roll(subject, total, rollResult(detail, natural))}`;
}
/** De una tirada vieja se traduce lo que agrega la app: el desglose y el aviso de un 20 o un 1. */
const oldText = (message: string) =>
  isRollMessage(message) ? rollDetail(message).replace(/ · (?:¡20 natural!|1 natural)$/, (text) => highlight(text.includes('20') ? 20 : 1)) : message;

/** Una entrada de la bitácora en el idioma elegido. Si no trae el suceso, o no se entiende, queda la frase guardada. */
export function activityText({ message, kind, paramsJson }: ActivityFields): string {
  if (kind && paramsJson) {
    try {
      const params = JSON.parse(paramsJson);
      if (kind === 'roll' && valid(ROLL, params)) return rollText(params);
      if (kind === 'undone') {
        const step = sentence(STEPS, params?.step, shown());
        if (step) return m.activity.events.undid(step);
      }
      const text = sentence(EVENTS, { kind, params }, shown());
      if (text) return text;
    } catch { /* Queda la frase guardada. */ }
  }
  return oldText(message);
}
