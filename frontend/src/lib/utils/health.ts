export function hpLevel(current: number, max: number): 'high' | 'half' | 'low' {
  const ratio = max > 0 ? current / max : 0;
  return ratio > 0.5 ? 'high' : ratio > 0.25 ? 'half' : 'low';
}
// Clases completas: Tailwind solo genera las que encuentra escritas enteras en el código.
const BAR = { high: 'progress-success', half: 'progress-warning', low: 'progress-error' } as const;
export const hpBarClass = (current: number, max: number) => BAR[hpLevel(current, max)];
