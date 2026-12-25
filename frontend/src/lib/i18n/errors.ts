import { DiceError } from '$lib/rules/dice';
import { m } from './index';

/** Lo que se le muestra a la persona cuando algo falla. Los errores de Firebase llegan en inglés y con código. */
export function errorText(cause: unknown, fallback?: string): string {
  if (cause instanceof DiceError) {
    const text = m.rules.diceErrors[cause.problem];
    return typeof text === 'function' ? text(cause.limit) : text;
  }
  const { code, message } = (cause ?? {}) as { code?: unknown; message?: unknown };
  if (code === 'permission-denied') return m.errors.permission;
  if (code === 'unavailable' || code === 'auth/network-request-failed') return m.errors.network;
  return (typeof message === 'string' && message) || fallback || m.errors.unknown;
}
