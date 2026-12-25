import { m } from '$lib/i18n';
import { formatList } from '$lib/i18n/format';
import { saved } from '$lib/i18n/saved';
import type { Currency } from '$lib/api/inventory';

/** De la más valiosa a la menos. */
export const COINS = ['platinum', 'gold', 'silver', 'copper'] as const;
export type Coin = (typeof COINS)[number];
export const coinName = (coin: Coin) => m.rules.coins.names[coin];
export const noCoins = (): Currency => ({ copper: 0, silver: 0, gold: 0, platinum: 0 });

const amounts = (coins: Currency, { names, amount }: typeof saved.coins) => COINS.filter((key) => coins[key] > 0).map((key) => amount(coins[key], names[key]));
/** «10 de oro y 5 de plata», de la más valiosa a la menos. */
export const coinText = (coins: Currency): string => formatList(amounts(coins, m.rules.coins)) || m.rules.coins.none;
/** Lo mismo para la bitácora, que se guarda en español. */
export const savedCoinText = (coins: Currency): string => new Intl.ListFormat('es').format(amounts(coins, saved.coins)) || saved.coins.none;
/** Lo que le toca a cada uno, moneda por moneda. Lo que no se puede dividir parejo queda donde estaba. */
export function splitCoins(coins: Currency, people: number): { each: Currency; left: Currency } {
  const each = noCoins();
  const left = { ...noCoins(), ...coins };
  if (people < 1) return { each, left };
  for (const key of COINS) {
    each[key] = Math.floor(left[key] / people);
    left[key] -= each[key] * people;
  }
  return { each, left };
}
export const hasCoins = (coins: Currency) => COINS.some((key) => coins[key] > 0);
