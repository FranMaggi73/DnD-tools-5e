// Clases completas: Tailwind solo genera las que encuentra escritas enteras en el código.
export function hpBarClass(current: number, max: number): 'progress-success' | 'progress-warning' | 'progress-error' {
  const ratio = max > 0 ? current / max : 0;
  return ratio > 0.5 ? 'progress-success' : ratio > 0.25 ? 'progress-warning' : 'progress-error';
}
