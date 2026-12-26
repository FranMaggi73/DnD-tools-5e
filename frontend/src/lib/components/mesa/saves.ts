import { getCreature } from '$lib/api/creatures';
import { d20, rollDice } from '$lib/rules/dice';
import { monsterSave } from '$lib/rules/monsters';
import { requestMode, savedFail, type CreatureRoll } from '$lib/rules/rollRequest';
import type { AbilityKey, Combatant } from '$lib/types';

/** Las salvaciones de las criaturas, tiradas de una vez. Sin ficha en el catálogo no hay bono: suma cero. */
export const rollCreatureSaves = (fighters: Combatant[], ability: AbilityKey): Promise<CreatureRoll[]> => Promise.all(fighters.map(async ({ id, name, monsterSlug, conditions }) => {
  const bonus = monsterSlug ? await getCreature(monsterSlug).then((sheet) => monsterSave(sheet, ability), () => 0) : 0, subject = { kind: 'save' as const, key: ability };
  const { total, detail } = rollDice(d20(bonus), { mode: requestMode({ ...subject, mode: 'normal' }, conditions).mode });
  return { id, name, total, detail: savedFail(subject, conditions) || detail };
}));
