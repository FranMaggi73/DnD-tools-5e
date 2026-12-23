import type { Currency } from '$lib/api/inventory';

export const COINS = [['platinum', 'platino'], ['gold', 'oro'], ['silver', 'plata'], ['copper', 'cobre']] as const;
export type Coin = (typeof COINS)[number][0];
export const noCoins = (): Currency => ({ copper: 0, silver: 0, gold: 0, platinum: 0 });

/** «10 de oro y 5 de plata», de la más valiosa a la menos. */
export function coinText(coins: Currency): string {
  const parts = COINS.filter(([key]) => coins[key] > 0).map(([key, label]) => `${coins[key]} de ${label}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts[0] || 'nada';
}
/** Lo que le toca a cada uno, moneda por moneda. Lo que no se puede dividir parejo queda donde estaba. */
export function splitCoins(coins: Currency, people: number): { each: Currency; left: Currency } {
  const each = noCoins();
  const left = { ...noCoins(), ...coins };
  if (people < 1) return { each, left };
  for (const [key] of COINS) {
    each[key] = Math.floor(left[key] / people);
    left[key] -= each[key] * people;
  }
  return { each, left };
}
export const hasCoins = (coins: Currency) => COINS.some(([key]) => coins[key] > 0);
