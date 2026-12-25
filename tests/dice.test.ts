import { describe, expect, test } from 'vitest';
import { d20, diceInText, isRollMessage, parseDice, randomDie, rollDice, rollMessage } from '../frontend/src/lib/rules/dice';
import { translateSkills } from '../frontend/src/lib/utils/sheetLabels';
import { hpBarClass } from '../frontend/src/lib/utils/health';

const sequence = (...values: number[]) => () => values.shift()!;

describe('dados', () => {
  test('interpreta fórmulas con varios dados, restas y espacios', () => {
    expect(parseDice(' 2D6 + 1d4 − 1 ')).toEqual({ terms: [{ count: 2, sides: 6, sign: 1 }, { count: 1, sides: 4, sign: 1 }], modifier: -1 });
    expect(parseDice('d20')).toEqual({ terms: [{ count: 1, sides: 20, sign: 1 }], modifier: 0 });
  });
  test.each(['', 'hola', '5', '2d', '0d6', '1d1', '101d6', '1d6+', '1d6++2', '1d2000', '1d6+99999'])('rechaza «%s»', (text) => {
    expect(() => parseDice(text)).toThrow();
  });
  test('suma dados y modificador, y explica el resultado', () => {
    expect(rollDice('2d6-1d4+3', { die: sequence(5, 2, 4) })).toEqual({ label: '', total: 6, detail: '2d6 (5, 2) − 1d4 (4) + 3', natural: null });
  });
  test('ventaja y desventaja usan dos d20 y solo valen para un d20', () => {
    expect(rollDice(d20(5), { mode: 'advantage', die: sequence(7, 18) })).toMatchObject({ total: 23, natural: 18, detail: '1d20 ventaja (7, 18) + 5' });
    expect(rollDice(d20(-1), { mode: 'disadvantage', die: sequence(7, 18) })).toMatchObject({ total: 6, natural: 7 });
    expect(rollDice('2d6', { mode: 'advantage', die: sequence(1, 2) }).total).toBe(3);
  });
  test('el dado queda siempre dentro de sus caras y las usa todas', () => {
    const seen = new Set(Array.from({ length: 2000 }, () => randomDie(6)));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
  test('el mensaje destaca los naturales y se reconoce en la bitácora', () => {
    const message = rollMessage(rollDice(d20(2), { label: 'Sigilo', die: sequence(20) }), 'Lyra');
    expect(message).toBe('🎲 Lyra · Sigilo: 22 — 1d20 (20) + 2 · ¡20 natural!');
    expect(isRollMessage(message)).toBe(true);
    expect(isRollMessage('Avanzó el turno · ronda 2.')).toBe(false);
  });
});

describe('tiradas dentro de los textos de reglas', () => {
  const formulas = (text: string) => diceInText(text).flatMap((part) => (part.formula ? [`${part.kind}:${part.formula}`] : []));
  test('reconoce los formatos de 2014 y 2024 sin perder texto', () => {
    const old = 'Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 5 (1d6 + 2) slashing damage.';
    expect(formulas(old)).toEqual(['attack:1d20+4', 'dice:1d6+2']);
    expect(diceInText(old).map((part) => part.text).join('')).toBe(old);
    expect(formulas('Melee Attack Roll: +5, reach 5 ft. Hit: 12 (2d8 + 3) Bludgeoning damage plus 3 (1d6) Fire damage.')).toEqual(['attack:1d20+5', 'dice:2d8+3', 'dice:1d6']);
  });
  test('no convierte bonos ni números comunes', () => {
    expect(formulas('The goblin has advantage and a +2 bonus to AC within 30 feet.')).toEqual([]);
    expect(diceInText('')).toEqual([]);
  });
});

test('las habilidades del catálogo se muestran en español', () => {
  expect(translateSkills('Elegí 2: arcana, history, sleight of hand')).toBe('Elegí 2: Conocimiento arcano, Historia, Juego de manos');
  expect(translateSkills('Choose 2: Arcana, Insight, or Religion')).toBe('Elegí 2: Conocimiento arcano, Perspicacia o Religión');
});

test('la barra de vida cambia de color al bajar de la mitad y del cuarto', () => {
  expect([10, 6, 5, 3, 2, 0].map((hp) => hpBarClass(hp, 10))).toEqual(['progress-success', 'progress-success', 'progress-warning', 'progress-warning', 'progress-error', 'progress-error']);
  expect(hpBarClass(0, 0)).toBe('progress-error');
});
