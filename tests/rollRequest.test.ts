import { afterEach, describe, expect, test } from 'vitest';
import { setLocale } from '../frontend/src/lib/i18n';
import { answerDetail, automaticFail, isFresh, OWN_DICE, requestBonus, requestLabel, requestMode, savedFail, savedRequestLabel, savesOf } from '../frontend/src/lib/rules/rollRequest';
import { rollDice } from '../frontend/src/lib/rules/dice';
import { monsterSave } from '../frontend/src/lib/rules/monsters';
import { normalizeRules } from '../frontend/src/lib/rules/2024';
import { createEmptyCharacterForm, type Character, type Monster } from '../frontend/src/lib/types';

const save = { kind: 'save' as const, key: 'dexterity' };
const hero = (changes: Partial<Character> = {}) => {
  const form = createEmptyCharacterForm();
  return { ...form, level: 5, initiative: 3, conditions: [], rules: normalizeRules({ currentHp: 10 }), abilityScores: { ...form.abilityScores, dexterity: 16 }, savingThrows: { ...form.savingThrows, dexterity: true },
    skills: form.skills.map((skill) => (skill.name === 'Stealth' ? { ...skill, proficient: true, expertise: true } : skill)), ...changes } as unknown as Character;
};

describe('Tiradas que pide el DM', () => {
  test('cada una usa el bono de la ficha y se nombra en castellano', () => {
    expect([requestLabel(save), requestBonus(hero(), save)]).toEqual(['Salvación de Destreza', 6]);
    expect([requestLabel({ kind: 'skill', key: 'Stealth' }), requestBonus(hero(), { kind: 'skill', key: 'Stealth' })]).toEqual(['Sigilo', 9]);
    expect([requestLabel({ kind: 'ability', key: 'strength' }), requestBonus(hero(), { kind: 'ability', key: 'strength' })]).toEqual(['Prueba de Fuerza', 0]);
    expect([requestLabel({ kind: 'initiative', key: '' }), requestBonus(hero(), { kind: 'initiative', key: '' })]).toEqual(['Iniciativa', 3]);
  });
  test('un estado puede hacerla fallar sola, darle ventaja o quitársela', () => {
    expect(automaticFail(save, ['Stunned'])).toBe('Aturdido');
    expect(automaticFail({ kind: 'save', key: 'wisdom' }, ['Stunned'])).toBe('');
    expect(automaticFail(save, ['Incapacitated'])).toBe('');
    expect(requestMode({ ...save, mode: 'normal' }, ['Restrained'])).toEqual({ mode: 'disadvantage', because: 'Apresado' });
    expect(requestMode({ ...save, mode: 'advantage' }, ['Restrained']).mode).toBe('normal');
    expect(requestMode({ ...save, mode: 'normal' }, ['Poisoned']).mode).toBe('normal');
    expect(requestMode({ kind: 'skill', key: 'Stealth', mode: 'normal' }, ['Poisoned']).mode).toBe('disadvantage');
    expect(requestMode({ kind: 'initiative', key: '', mode: 'normal' }, ['Invisible']).mode).toBe('advantage');
  });
  test('sabe quién recibe la mitad del daño, y calla lo que todavía no se sabe', () => {
    const fighter = (id: string, characterId = '', conditions: string[] = []) => ({ id, characterId, conditions });
    const answer = (characterId: string, total: number, requestId = 'r2') => ({ characterId, campaignId: 'c', requestId, total, natural: null, detail: '' });
    const fighters = [fighter('f1', 'lyra'), fighter('f2', 'bruna'), fighter('f3', 'toma', ['Paralyzed']), fighter('f4', 'nilo'), fighter('g1'), fighter('g2'), fighter('g3')];
    const request = { ...save, requestId: 'r2', playerIds: [] };
    const secret = { requestId: 'r2', dc: 15, creatures: [{ id: 'g1', name: 'Goblin 1', total: 15, detail: '' }, { id: 'g2', name: 'Goblin 2', total: 4, detail: '' }] };
    // Nilo contestó el pedido anterior y Toma falla sin tirar. Al Goblin 3 no se le pidió.
    expect(savesOf(fighters, request, secret, [answer('lyra', 15), answer('bruna', 14), answer('nilo', 20, 'r1')], ['lyra', 'bruna', 'toma', 'nilo']))
      .toEqual({ f1: true, f2: false, f3: false, g1: true, g2: false });
    expect(savesOf(fighters, request, { ...secret, dc: null }, [answer('lyra', 15)], ['lyra', 'toma'])).toEqual({ f3: false });
  });
  test('un pedido viejo no vuelve a aparecer', () => {
    const now = Date.parse('2026-03-08T20:00:00Z');
    expect(isFresh({ createdAt: '2026-03-08T19:00:00Z' }, now)).toBe(true);
    expect(isFresh({ createdAt: '2026-03-07T19:00:00Z' }, now)).toBe(false);
  });
  test('la ventaja vale para el d20 aunque se sume otro dado', () => {
    const dice = [4, 17, 3];
    expect(rollDice('1d20+5+1d4', { mode: 'advantage', die: () => dice.shift()! })).toEqual({ label: '', total: 25, natural: 17, detail: '1d20 ventaja (4, 17) + 1d4 (3) + 5' });
  });
  test('la salvación de una criatura sale de su ficha', () => {
    const monster = { dexterity: 14, dexterity_save: 5, wisdom: 8, wisdom_save: null } as unknown as Monster;
    expect([monsterSave(monster, 'dexterity'), monsterSave(monster, 'wisdom')]).toEqual([5, -1]);
  });
});

describe('lo que se guarda queda en español y se muestra en el idioma elegido', () => {
  afterEach(() => setLocale('es'));
  const save = { kind: 'save' as const, key: 'dexterity' };

  test.each([
    ['en', 'Dexterity save', 'Fails without rolling: Paralyzed', 'With their own dice', '1d20 advantage (18, 7) + 5'],
    ['es', 'Salvación de Destreza', 'Falla sin tirar: paralizado', 'Con dados propios', '1d20 ventaja (18, 7) + 5'],
    ['pt-BR', 'Salvaguarda de Destreza', 'Falha sem rolar: paralisado', 'Com dados próprios', '1d20 vantagem (18, 7) + 5'],
    ['zh-Hans', '敏捷豁免', '无需掷骰，自动失败：麻痹', '使用自己的骰子', '1d20 优势 (18, 7) + 5']
  ] as const)('%s', async (code, label, fail, own, detail) => {
    await setLocale(code);
    expect([savedRequestLabel(save), savedRequestLabel({ kind: 'skill', key: 'Stealth' }), savedRequestLabel({ kind: 'initiative', key: '' })]).toEqual(['Salvación de Destreza', 'Sigilo', 'Iniciativa']);
    expect([savedFail(save, ['Paralyzed']), savedFail(save, ['Prone']), OWN_DICE]).toEqual(['Falla sin tirar: paralizado', '', 'Con dados propios']);
    expect(requestLabel(save)).toBe(label);
    expect([answerDetail(savedFail(save, ['Paralyzed'])), answerDetail(OWN_DICE), answerDetail('1d20 ventaja (18, 7) + 5')]).toEqual([fail, own, detail]);
  });
});
