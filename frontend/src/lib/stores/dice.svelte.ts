import { m } from '$lib/i18n';
import { errorText } from '$lib/i18n/errors';
import { rollLabel, shownRollLabel, type RollWhat } from '$lib/rules/rollLabel';
import { d20, rollDice, type DiceRoll, type RollMode } from '$lib/rules/dice';

const KEY = 'dnd-compartir-tiradas';
/** Quién ve las tiradas propias. */
export type Audience = 'table' | 'dm' | 'none';
const SAVED: Record<Audience, string> = { table: 'si', dm: 'dm', none: 'no' };
/** Estado del tirador: es uno solo para toda la campaña abierta. */
export const dice = $state({
  campaignId: '',
  open: false,
  mode: 'normal' as RollMode,
  isDM: false,
  audience: 'table' as Audience,
  last: null as (DiceRoll & { id: number; audience: Audience }) | null,
  error: ''
});
let sequence = 0;
// Lo aporta el tirador: así las fichas usan los dados sin depender de Firebase.
type Publish = (campaignId: string, roll: DiceRoll, author: string, visibility: 'public' | 'dm', what?: RollWhat) => Promise<void>;
let publish: Publish | null = null;

// Cada jugador muestra sus tiradas; el DM las guarda para sí, salvo que elija lo contrario.
export function setupDice(campaignId: string, isDM: boolean, share: Publish) {
  publish = share;
  dice.campaignId = campaignId;
  dice.isDM = isDM;
  dice.last = null;
  dice.error = '';
  let saved: string | null = null;
  try { saved = localStorage.getItem(KEY); } catch {}
  const audience = (Object.keys(SAVED) as Audience[]).find((key) => SAVED[key] === saved) || (isDM ? 'none' : 'table');
  // «Solo el DM» no dice nada cuando quien tira es el DM.
  dice.audience = isDM && audience === 'dm' ? 'none' : audience;
}
export function setAudience(value: Audience) {
  dice.audience = value;
  try { localStorage.setItem(KEY, SAVED[value]); } catch {}
}

export interface RollOptions {
  /** Quién tira, cuando no alcanza con el nombre del usuario. */
  author?: string;
  /** Nunca se muestra a la mesa: por ejemplo, una criatura que el grupo todavía no vio. */
  secret?: boolean;
  /** Cómo se llama en la pantalla de quien tira lo que tiene nombre del catálogo. A la mesa va en inglés. */
  shown?: string;
  /** Ventaja o desventaja de esta tirada, sin tocar la elegida en el tirador. */
  mode?: RollMode;
}
/** `named` es qué se tira o, si la app no lo sabe, el texto que lo nombra. */
export function roll(formula: string, named: RollWhat | string = '', { author = '', secret = false, shown, mode }: RollOptions = {}): DiceRoll | null {
  dice.error = '';
  let result: DiceRoll;
  const what = typeof named === 'string' ? undefined : named;
  try {
    result = rollDice(formula, { label: typeof named === 'string' ? named : rollLabel(named), mode: mode ?? dice.mode });
  } catch (cause) {
    dice.error = errorText(cause, m.rolls.tray.failed);
    return null;
  }
  const audience = secret || !dice.campaignId || !publish ? 'none' : dice.audience;
  const label = typeof named === 'string' ? shown || named : shownRollLabel(shown ? { ...named, key: shown } : named);
  dice.last = { ...result, label, id: ++sequence, audience };
  // La ventaja se elige para una tirada; si quedara activa, la siguiente saldría mal sin que se note.
  if (!mode) dice.mode = 'normal';
  if (audience !== 'none' && publish) {
    publish(dice.campaignId, result, author, audience === 'dm' ? 'dm' : 'public', what).catch(() => {
      dice.error = audience === 'dm' ? m.rolls.tray.notSentToDm : m.rolls.tray.notShared;
      if (dice.last) dice.last.audience = 'none';
    });
  }
  return result;
}
export const rollCheck = (what: RollWhat, modifier: number, options?: RollOptions) => roll(d20(modifier), what, options);
