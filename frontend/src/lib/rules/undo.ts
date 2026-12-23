import type { Character, Combatant, EncounterTurn } from '$lib/types';
import { conditionLabel, encodeRules, normalizeRules, type HealthAction, type HealthState } from './2024';

// Los últimos pasos del DM en el combate, para poder volver atrás. Se guardan con el turno, que solo lee el DM.

const MAX_STEPS = 10;
const MAX_LENGTH = 60000;
/** Por cada dato que cambió, cómo estaba y cómo quedó. */
export interface UndoChange { id: string; name: string; fields: Record<string, [unknown, unknown]> }
type TurnPoint = Pick<EncounterTurn, 'round' | 'activeCombatantId' | 'started'>;
/** Quiénes entraron, quiénes salieron, con todo lo que tenían, y a quiénes se les cambió la iniciativa. */
export interface RosterChange { order?: { id: string; name: string; was: number; is: number }[]; added?: { id: string; name: string }[]; removed?: Combatant[] }
export interface UndoStep { id: string; label: string; fighters: UndoChange[]; turn?: [TurnPoint, TurnPoint]; roster?: RosterChange }
export const turnPoint = ({ round, activeCombatantId, started }: EncounterTurn): TurnPoint => ({ round, activeCombatantId, started });
export type Tracked = HealthState & Pick<Combatant, 'armorClass' | 'reactionUsed' | 'legendaryUsed'>;

const RULES = ['lifeState', 'exhaustion', 'heroicInspiration', 'concentration', 'concentrationSaveDC', 'effects'] as const;
const DC = 'rules.concentrationSaveDC';
function flatten(state: Tracked): Record<string, unknown> {
  const rules = encodeRules(state.rules) as Record<string, unknown>;
  return {
    currentHp: state.currentHp, temporaryHp: state.temporaryHp, deathSaves: [state.deathSaves.successes, state.deathSaves.failures],
    conditions: state.conditions, armorClass: state.armorClass, reactionUsed: !!state.reactionUsed, legendaryUsed: state.legendaryUsed || 0,
    ...Object.fromEntries(RULES.map((key) => [`rules.${key}`, rules[key]]))
  };
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function changeOf(before: Combatant, after: Tracked): UndoChange | null {
  const was = flatten(before);
  const is = flatten(after);
  const keys = Object.keys(was).filter((key) => !same(was[key], is[key]));
  // Un golpe que pide salvación guarda también en qué se concentraba: si el jugador ya la falló, hay que devolvérsela.
  if (keys.includes(DC) && is[DC] !== null && !keys.includes('rules.concentration')) keys.push('rules.concentration');
  return keys.length ? { id: before.id, name: before.name, fields: Object.fromEntries(keys.map((key) => [key, [was[key], is[key]]])) } : null;
}
/** Cómo queda el combatiente al volver atrás, o null si después cambió algo de lo que habría que tocar. */
export function revert(current: Combatant, change: UndoChange): (Tracked & Combatant) | null {
  const now = flatten(current);
  const asked = change.fields[DC];
  const resolved = !!asked && asked[1] !== null && now[DC] === null;
  for (const [key, [, after]] of Object.entries(change.fields)) {
    if (same(now[key], after) || (resolved && key === DC) || (resolved && key === 'rules.concentration' && now[key] === '')) continue;
    return null;
  }
  const values = { ...now, ...Object.fromEntries(Object.entries(change.fields).map(([key, [before]]) => [key, before])) };
  const [successes, failures] = values.deathSaves as [number, number];
  const rules = { ...encodeRules(current.rules), ...Object.fromEntries(RULES.map((key) => [key, values[`rules.${key}`]])) };
  const next = { ...current, currentHp: values.currentHp as number, temporaryHp: values.temporaryHp as number, conditions: values.conditions as string[],
    deathSaves: { successes, failures }, armorClass: values.armorClass as number, reactionUsed: values.reactionUsed as boolean, legendaryUsed: values.legendaryUsed as number };
  return { ...next, rules: normalizeRules({ ...next, rules }) };
}

/** Cómo se guarda quien sale del combate, para poder devolverlo entero. */
export const leaving = (fighter: Combatant): Combatant => ({ ...fighter, rules: encodeRules(fighter.rules) as unknown as Combatant['rules'] });
/** Cómo vuelve. Un personaje trae lo que diga su ficha ahora, porque afuera puede haber cambiado; null si ya no es el mismo. */
export function returning(saved: Combatant, character: Character | null): Combatant | null {
  const rules = normalizeRules(saved);
  if (!saved.characterId) return { ...saved, rules };
  if (!character || (saved.characterInstanceId && saved.characterInstanceId !== (character.instanceId || character.createdAt))) return null;
  const { name, maxHp, currentHp, temporaryHp, conditions, deathSaves } = character;
  // El origen de cada efecto se guarda solo en el combate: la ficha la lee el jugador.
  const sources = new Map(rules.effects.map((effect) => [effect.id, effect.source]));
  const own = normalizeRules(character);
  return { ...saved, name, maxHp, currentHp, temporaryHp, conditions, deathSaves, rules: { ...own, effects: own.effects.map((effect) => ({ ...effect, source: sources.get(effect.id) || '' })) } };
}

export function readUndo(json = '[]'): UndoStep[] {
  try {
    const steps = JSON.parse(json);
    return Array.isArray(steps) ? steps.filter((step) => typeof step?.id === 'string' && typeof step.label === 'string' && Array.isArray(step.fighters)) : [];
  } catch { return []; }
}
/** Agrega un paso. Uno que se guardó en partes, como el daño a muchos, sigue siendo un solo paso. */
export function pushUndo(json: string | undefined, step: Omit<UndoStep, 'fighters'> & { fighters: (UndoChange | null)[] }): string {
  const steps = readUndo(json);
  const fighters = step.fighters.filter((change): change is UndoChange => !!change);
  if (!fighters.length && !step.turn && !step.roster) return JSON.stringify(steps);
  const last = steps.at(-1);
  if (last?.id === step.id) {
    last.fighters.push(...fighters);
    if (step.roster) {
      const { order = [], added = [], removed = [] } = last.roster || {};
      last.roster = { order: [...order, ...step.roster.order || []], added: [...added, ...step.roster.added || []], removed: [...removed, ...step.roster.removed || []] };
    }
    if (step.turn) last.turn = [last.turn?.[0] || step.turn[0], step.turn[1]];
  } else steps.push({ ...step, fighters });
  while (steps.length > MAX_STEPS || (steps.length > 1 && JSON.stringify(steps).length > MAX_LENGTH)) steps.shift();
  const text = JSON.stringify(steps);
  return text.length > MAX_LENGTH ? '[]' : text;
}

export function healthLabel(action: HealthAction, name: string): string {
  switch (action.type) {
    case 'damage': return `${action.amount} de daño a ${name}`;
    case 'heal': return `curar ${action.amount} a ${name}`;
    case 'temporary': return `la vida temporal de ${name}`;
    case 'deathSave': return `la salvación de muerte de ${name}`;
    case 'stabilize': return `estabilizar a ${name}`;
    case 'knockout': return `dejar inconsciente a ${name}`;
    case 'revive': return `revivir a ${name}`;
    case 'exhaustion': return `el agotamiento de ${name}`;
    case 'inspiration': return `la inspiración de ${name}`;
    default: return `la concentración de ${name}`;
  }
}
export const conditionStep = (condition: string, name: string, added: boolean) => `${added ? 'poner' : 'quitar'} ${conditionLabel(condition)} a ${name}`;
