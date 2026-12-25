import { m } from '$lib/i18n';
import { saved } from '$lib/i18n/saved';
import type { AbilityKey, Character, Combatant } from '$lib/types';
import { conditionLabel, type ConditionName } from './2024';
import type { RollMode } from './dice';
import { ABILITY_NAMES, abilityTotal, initiativeTotal, saveTotal, skillLabel, skillTotal } from '$lib/utils/sheetLabels';
import { rollDetail } from '$lib/utils/rollText';

// Una tirada que el DM le pide a la mesa. Hay una sola abierta por campaña: la nueva reemplaza a la anterior.

export type RequestKind = 'save' | 'ability' | 'skill' | 'initiative';
/** Lo que se tira: la característica, el nombre de la habilidad como está en la ficha, o nada si es la iniciativa. */
export interface RollSubject { kind: RequestKind; key: string }
/** Lo que les llega a los jugadores a los que se les pide. La dificultad va solo si el DM quiso mostrarla. */
export interface RollRequest extends RollSubject {
  campaignId: string;
  requestId: string;
  reason: string;
  mode: RollMode;
  dc: number | null;
  playerIds: string[];
  /** El combate para el que se tira la iniciativa. */
  encounterId: string;
  createdAt: string;
}
export interface RollAnswer {
  characterId: string;
  campaignId: string;
  requestId: string;
  total: number;
  natural: number | null;
  detail: string;
  /** La iniciativa ya se pasó al combate. */
  applied?: boolean;
}
/** La salvación de una criatura, que tira la app cuando el DM la pide. */
export interface CreatureRoll { id: string; name: string; total: number; detail: string }
/** Lo que se guarda el DM de ese pedido. */
export interface RollSecret { requestId: string; dc: number | null; creatures: CreatureRoll[] }

const MAX_HOURS = 6;
/** Un pedido que quedó abierto de otra sesión no se muestra más. */
export const isFresh = (request: Pick<RollRequest, 'createdAt'>, now = Date.now()) =>
  !request.createdAt || now - Date.parse(request.createdAt) < MAX_HOURS * 3600000;

export function requestLabel({ kind, key }: RollSubject): string {
  if (kind === 'initiative') return m.rolls.initiative;
  if (kind === 'skill') return skillLabel(key);
  const ability = ABILITY_NAMES[key as AbilityKey] || key;
  return kind === 'save' ? m.rolls.saveOf(ability) : m.rolls.checkOf(ability);
}
/** Lo mismo, como queda escrito en la bitácora: siempre en español. */
export function savedRequestLabel({ kind, key }: RollSubject): string {
  if (kind === 'initiative') return 'Iniciativa';
  if (kind === 'skill') return (saved.skills as Record<string, string>)[key] || key;
  return `${kind === 'save' ? 'Salvación' : 'Prueba'} de ${saved.abilities[key as AbilityKey] || key}`;
}
export function requestBonus(character: Character, { kind, key }: RollSubject): number {
  if (kind === 'initiative') return initiativeTotal(character);
  if (kind === 'save') return saveTotal(character, key as AbilityKey);
  if (kind === 'ability') return abilityTotal(character, key as AbilityKey);
  const skill = character.skills.find((entry) => entry.name === key);
  return skill ? skillTotal(character, skill) : 0;
}

const HELPLESS = ['Paralyzed', 'Petrified', 'Stunned', 'Unconscious'];
const failCause = ({ kind, key }: RollSubject, conditions: string[]) =>
  kind === 'save' && ['strength', 'dexterity'].includes(key) ? conditions.find((name) => HELPLESS.includes(name)) : undefined;
/** El estado por el que falla sin tirar, si tiene alguno: así son las salvaciones de Fuerza y de Destreza. */
export function automaticFail(subject: RollSubject, conditions: string[]): string {
  const cause = failCause(subject, conditions);
  return cause ? conditionLabel(cause) : '';
}

// Estos dos detalles se guardan con la respuesta, siempre en español; para mostrarlos está `answerDetail`.
export const OWN_DICE = 'Con dados propios';
const FAIL_PREFIX = 'Falla sin tirar: ';
const savedCondition = (name: string) => saved.conditions[name as ConditionName].label.toLowerCase();
/** Lo que se guarda de una criatura que falla sin tirar, o vacío si le toca tirar. */
export function savedFail(subject: RollSubject, conditions: string[]): string {
  const cause = failCause(subject, conditions);
  return cause ? FAIL_PREFIX + savedCondition(cause) : '';
}
/** El detalle guardado de una respuesta, en el idioma elegido. */
export function answerDetail(detail: string): string {
  if (detail === OWN_DICE) return m.rolls.ownDice;
  if (!detail.startsWith(FAIL_PREFIX)) return rollDetail(detail);
  const cause = HELPLESS.find((name) => savedCondition(name) === detail.slice(FAIL_PREFIX.length));
  return cause ? m.rolls.autoFail(conditionLabel(cause)) : detail;
}
/** Cómo se tira según lo que pidió el DM y los estados del personaje. Una ventaja y una desventaja se anulan. */
export function requestMode({ kind, key, mode }: RollSubject & Pick<RollRequest, 'mode'>, conditions: string[]): { mode: RollMode; because: string } {
  const has = (...names: string[]) => conditions.filter((name) => names.includes(name)).map(conditionLabel);
  const check = kind !== 'save';
  const worse = [...(check ? has('Poisoned') : []), ...(kind === 'save' && key === 'dexterity' ? has('Restrained') : []), ...(kind === 'initiative' ? has('Incapacitated', ...HELPLESS) : [])];
  const better = kind === 'initiative' ? has('Invisible') : [];
  const up = mode === 'advantage' || better.length > 0;
  const down = mode === 'disadvantage' || worse.length > 0;
  return { mode: up === down ? 'normal' : up ? 'advantage' : 'disadvantage', because: [...better, ...worse].join(m.combat.separator) };
}

export const passed = (total: number, dc: number | null) => (dc === null ? null : total >= dc);
/**
 * Quién superó la salvación, por combatiente. Quien falla sin tirar cuenta como fallo; de quien todavía no
 * contestó no se dice nada, para que el DM lo decida.
 */
export function savesOf(fighters: Pick<Combatant, 'id' | 'characterId' | 'conditions'>[], request: RollSubject & Pick<RollRequest, 'requestId' | 'playerIds'>,
  secret: RollSecret, answers: RollAnswer[], asked: string[]): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  for (const fighter of fighters) {
    const roll = fighter.characterId ? answers.find((entry) => entry.characterId === fighter.characterId && entry.requestId === request.requestId)
      : secret.creatures.find((entry) => entry.id === fighter.id);
    const involved = !!roll || (!!fighter.characterId && asked.includes(fighter.characterId));
    if (!involved) continue;
    if (automaticFail(request, fighter.conditions)) result[fighter.id] = false;
    else if (roll && secret.dc !== null) result[fighter.id] = roll.total >= secret.dc;
  }
  return result;
}

export function readCreatures(json: unknown): CreatureRoll[] {
  try {
    const rows = JSON.parse(String(json || '[]'));
    return Array.isArray(rows) ? rows.filter((row) => typeof row?.id === 'string' && typeof row.name === 'string' && Number.isInteger(row.total)).map(({ id, name, total, detail }) => ({ id, name, total, detail: String(detail || '') })) : [];
  } catch { return []; }
}
