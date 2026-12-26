import { m } from '$lib/i18n';
import { catalogName } from '$lib/api/catalogText';
import { ABILITY_NAMES } from '$lib/utils/sheetLabels';
import { damageLabel } from '$lib/utils/itemLabels';
import type { AbilityKey } from '$lib/types';
import { requestLabel, type RequestKind } from './rollRequest';

const KINDS = ['save', 'ability', 'skill', 'initiative', 'score', 'attack', 'damage', 'action', 'critical', 'deathSave', 'concentration'] as const;
/**
 * Qué se tira, para poder nombrarlo en cualquier idioma. `key` es la característica, la habilidad como está en la
 * ficha, el arma o la acción, o la dificultad de la concentración.
 */
export interface RollWhat {
  kind: (typeof KINDS)[number];
  key: string;
  /** Para el daño de un arma. */
  type?: string;
  twoHanded?: boolean;
  critical?: boolean;
  /** Por qué la pidió el DM. */
  reason?: string;
}
const optional = (value: unknown, type: string) => value === undefined || typeof value === type;
export const isRollWhat = (value: any): value is RollWhat =>
  !!value && KINDS.includes(value.kind) && typeof value.key === 'string' && optional(value.type, 'string') && optional(value.reason, 'string') &&
  optional(value.twoHanded, 'boolean') && optional(value.critical, 'boolean');

function name({ kind, key, type, twoHanded, critical }: RollWhat): string {
  const { attacks } = m.characters;
  switch (kind) {
    case 'score': return ABILITY_NAMES[key as AbilityKey] || key;
    case 'attack': return attacks.attackWith(key);
    case 'damage': {
      const label = (twoHanded ? attacks.damageTwoHanded : attacks.damage)(damageLabel(type).toLowerCase(), key);
      return critical ? attacks.critical(label) : label;
    }
    case 'action': return m.rules.roll.attackLabel(key).trim();
    case 'critical': return m.rules.roll.criticalLabel(key).trim();
    case 'deathSave': return m.combat.own.deathSave;
    case 'concentration': return m.combat.own.concentrationSave(Number(key) || 0);
    default: return requestLabel({ kind: kind as RequestKind, key });
  }
}
/** El nombre de la tirada en el idioma elegido. */
export const rollLabel = (what: RollWhat): string => (what.reason ? `${name(what)} (${what.reason})` : name(what));
const weaponOrSpell = (key: string) => { const item = catalogName('items', key); return item === key ? catalogName('spells', key) : item; };
/** El que se lee: además, con el nombre del arma o del truco traducido. El otro es el que se guarda. */
export const shownRollLabel = (what: RollWhat): string =>
  rollLabel(['attack', 'damage'].includes(what.kind) ? { ...what, key: weaponOrSpell(what.key) } : what);
