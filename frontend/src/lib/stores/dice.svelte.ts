import { d20, rollDice, type DiceRoll, type RollMode } from '$lib/rules/dice';

const KEY = 'dnd-compartir-tiradas';
/** Estado del tirador: es uno solo para toda la campaña abierta. */
export const dice = $state({
  campaignId: '',
  open: false,
  mode: 'normal' as RollMode,
  share: true,
  last: null as (DiceRoll & { id: number; shared: boolean }) | null,
  error: ''
});
let sequence = 0;
// Lo aporta el tirador: así las fichas usan los dados sin depender de Firebase.
type Publish = (campaignId: string, roll: DiceRoll, author: string) => Promise<void>;
let publish: Publish | null = null;

// Cada jugador muestra sus tiradas; el DM las guarda para sí, salvo que elija lo contrario.
export function setupDice(campaignId: string, isDM: boolean, share: Publish) {
  publish = share;
  dice.campaignId = campaignId;
  dice.last = null;
  dice.error = '';
  let saved: string | null = null;
  try { saved = localStorage.getItem(KEY); } catch {}
  dice.share = saved === null ? !isDM : saved === 'si';
}
export function setSharing(value: boolean) {
  dice.share = value;
  try { localStorage.setItem(KEY, value ? 'si' : 'no'); } catch {}
}

export interface RollOptions {
  /** Quién tira, cuando no alcanza con el nombre del usuario. */
  author?: string;
  /** Nunca se muestra a la mesa: por ejemplo, una criatura que el grupo todavía no vio. */
  secret?: boolean;
}
export function roll(formula: string, label = '', { author = '', secret = false }: RollOptions = {}): DiceRoll | null {
  dice.error = '';
  let result: DiceRoll;
  try {
    result = rollDice(formula, { label, mode: dice.mode });
  } catch (cause) {
    dice.error = cause instanceof Error ? cause.message : 'No se pudo tirar.';
    return null;
  }
  const shared = dice.share && !secret && !!dice.campaignId && !!publish;
  dice.last = { ...result, id: ++sequence, shared };
  // La ventaja se elige para una tirada; si quedara activa, la siguiente saldría mal sin que se note.
  dice.mode = 'normal';
  if (shared && publish) {
    publish(dice.campaignId, result, author).catch(() => {
      dice.error = 'La tirada salió, pero no se pudo mostrar a la mesa.';
      if (dice.last) dice.last.shared = false;
    });
  }
  return result;
}
export const rollCheck = (label: string, modifier: number, options?: RollOptions) => roll(d20(modifier), label, options);
