import { m } from '$lib/i18n';
import { conditionLabel, effectiveSpeed } from '$lib/rules/2024';
import { publicCombatant, publicState, STATE_LABELS, type PublicCombatant, type PublicState } from '$lib/rules/tablePlay';
import { speedOf } from '$lib/rules/forms';
import type { Badge } from '$lib/mesa/render';
import type { Token } from '$lib/mesa/scene';
import type { Character, Combatant } from '$lib/types';

// Quién es cada ficha en el combate y qué se le nota. Todo sale de lo que ya recibe quien mira: nada se guarda dos veces.

export type Fighter = Combatant | PublicCombatant;
type Link = Pick<Token, 'characterId' | 'combatantId'>;
export const isOf = (token: Link, fighter: Pick<Fighter, 'id' | 'characterId'>) => (fighter.characterId ? token.characterId === fighter.characterId : token.combatantId === fighter.id);
export const fighterOf = <T extends Pick<Fighter, 'id' | 'characterId'>>(token: Link, fighters: T[]): T | undefined => fighters.find((fighter) => isOf(token, fighter));
/** Las fichas que quedaron a la vista de un combatiente oculto: pasa si lo ocultó una pestaña de antes de los mapas. */
export const exposed = <T extends Link & { hidden?: boolean }>(tokens: T[], fighters: (Pick<Fighter, 'id' | 'characterId'> & { hidden?: boolean })[]): T[] => tokens.filter((token) => !token.hidden && fighterOf(token, fighters)?.hidden);
/** Lo que un jugador sabe de cada combatiente: sirve para mirar el mapa como él. */
export const asPlayer = (fighters: Combatant[]) => fighters.filter(({ hidden }) => !hidden).map(publicCombatant);

const OUT: PublicState[] = ['down', 'unconscious', 'stable', 'dead'];
interface Seen { currentHp: number | null; maxHp: number | null; state?: PublicState; conditions: string[]; concentration?: string }
/** `turn`: si le toca. */
export function badgeOf({ currentHp, maxHp, state = 'healthy', conditions, concentration }: Seen, turn = false): Badge {
  const out = OUT.includes(state);
  // Con los números a la vista, «herido» ya lo dice la barra.
  const notes = [...(out || (currentHp === null && state !== 'healthy') ? [STATE_LABELS[state]] : []), ...(out ? [] : conditions.map(conditionLabel))];
  return {
    ...(currentHp !== null && maxHp ? { life: Math.min(1, Math.max(0, currentHp / maxHp)) } : { steps: { healthy: 3, hurt: 2, bloodied: 1 }[state as string] ?? 0 }),
    ...(notes.length ? { note: notes.length > 1 ? m.table.more(notes[0], notes.length - 1) : notes[0] } : {}),
    ...(concentration && !out ? { concentration: true } : {}), ...(out ? { fallen: state === 'dead' ? 'dead' as const : 'down' as const } : {}), ...(turn ? { turn } : {})
  };
}
export const seenFighter = (fighter: Fighter): Seen => ('rules' in fighter
  ? { currentHp: fighter.currentHp, maxHp: fighter.maxHp, state: publicState(fighter), conditions: fighter.conditions, concentration: fighter.rules.concentration } : fighter);
export const seenCharacter = (character: Character): Seen => ({ currentHp: character.currentHp, maxHp: character.maxHp, state: publicState({ ...character, characterId: character.id }), conditions: character.conditions, concentration: character.rules.concentration });

export const characterSpeed = (character: Character) => effectiveSpeed(speedOf(character), character.rules, character.conditions);
/** La de una criatura, con sus estados. */
export const creatureSpeed = (feet: number, fighter?: Fighter) => (!fighter ? feet : effectiveSpeed(feet, 'rules' in fighter ? fighter.rules : ({ lifeState: 'alive', exhaustion: 0 } as Combatant['rules']), fighter.conditions));
