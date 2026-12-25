import { m } from '$lib/i18n';
import { live } from '$lib/i18n/live';
import { challenge } from './monsters';

// Dificultad de un encuentro según la guía del DM de 2024: un presupuesto de experiencia por personaje.

/** Experiencia que da cada desafío. */
export const CHALLENGE_XP: Record<string, number> = {
  0: 10, '1/8': 25, '1/4': 50, '1/2': 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900,
  11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000,
  23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000
};
/** Por nivel del personaje: baja, moderada y alta. */
export const BUDGETS: [number, number, number][] = [
  [50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100],
  [600, 1000, 1400], [750, 1300, 1700], [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100],
  [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200], [3300, 5400, 7800],
  [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000]
];
export type Difficulty = 'trivial' | 'low' | 'moderate' | 'high';
export const DIFFICULTY_LABELS: Record<Difficulty, string> = live(() => m.rules.difficulty);
export interface EncounterRating { xp: number; budget: [number, number, number]; difficulty: Difficulty; unknown: string[] }

/** `cr` vacío es una criatura cargada a mano, sin desafío: no se la puede contar y se avisa. */
export function rateEncounter(levels: number[], creatures: { name: string; cr?: string }[]): EncounterRating {
  const budget = [0, 1, 2].map((tier) => levels.reduce((sum, level) => sum + BUDGETS[Math.min(20, Math.max(1, level)) - 1][tier], 0)) as EncounterRating['budget'];
  const unknown = creatures.filter(({ cr }) => !challenge(cr)).map(({ name }) => name);
  const xp = creatures.reduce((sum, { cr }) => sum + (CHALLENGE_XP[challenge(cr)] || 0), 0);
  const [low, moderate, high] = budget;
  // El nombre es el del presupuesto más alto que se alcanza. Los números van siempre a la vista: entre uno y otro decide el DM.
  const difficulty: Difficulty = !levels.length || xp < low ? 'trivial' : xp < moderate ? 'low' : xp < high ? 'moderate' : 'high';
  return { xp, budget, difficulty, unknown };
}
