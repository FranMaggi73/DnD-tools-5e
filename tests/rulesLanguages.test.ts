import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { LOCALES, m, setLocale, type Locale } from '../frontend/src/lib/i18n';
import { errorText } from '../frontend/src/lib/i18n/errors';
import { DAMAGE_TYPES, defaultHitDie } from '../frontend/src/lib/rules/2024';
import { armorClass } from '../frontend/src/lib/rules/armorClass';
import { isTrained } from '../frontend/src/lib/rules/attacks';
import { normalizeBuild } from '../frontend/src/lib/rules/characterBuilder';
import { classId, gainsLabel, needsLabel } from '../frontend/src/lib/rules/classes';
import { followLevel, matchesPool, poolFor, suggestedPools, toPool } from '../frontend/src/lib/rules/classResources';
import { coinText, savedCoinText } from '../frontend/src/lib/rules/coins';
import { attackText, CREATURE_SIZES } from '../frontend/src/lib/rules/creatures';
import { d20, diceInText, parseDice, rollDice } from '../frontend/src/lib/rules/dice';
import { actionText, monsterDefenses } from '../frontend/src/lib/rules/monsters';
import { castSource, castSources, editedPool, sourceLabel } from '../frontend/src/lib/rules/spellcasting';
import { encodePools, resourcePools, type ResourcePool } from '../frontend/src/lib/rules/tablePlay';
import { conditionStep } from '../frontend/src/lib/rules/undo';
import { savedStep } from '../frontend/src/lib/rules/activity';
import { createEmptyCharacterForm } from '../frontend/src/lib/types';
import { rollDetail } from '../frontend/src/lib/utils/rollText';
import { translateSkills } from '../frontend/src/lib/utils/sheetLabels';
import { DAMAGE_LABELS } from '../frontend/src/lib/utils/weaponForm';

const CODES = Object.keys(LOCALES) as Locale[];
const inEvery = async <T>(read: () => T) => { const seen: Record<string, T> = {}; for (const code of CODES) { await setLocale(code); seen[code] = read(); } return seen; };
const formulas = (text: string) => diceInText(text).flatMap((part) => (part.formula ? [`${part.kind}:${part.formula}`] : []));
afterEach(async () => { await setLocale('es'); });

describe('las palabras del juego', () => {
  test('una tabla exportada sigue al idioma elegido', async () => {
    expect(await inEvery(() => DAMAGE_LABELS.bludgeoning)).toEqual({ en: 'Bludgeoning', es: 'Contundente', 'pt-BR': 'Concussão', 'zh-Hans': '钝击' });
    expect(Object.entries(CREATURE_SIZES)[0]).toEqual(['Tiny', '微型']);
    expect(['Tiny' in CREATURE_SIZES, 'toString' in CREATURE_SIZES, Object.keys(DAMAGE_LABELS)]).toEqual([true, false, [...DAMAGE_TYPES]]);
  });
  test('las frases que se arman con varias palabras', async () => {
    expect(await inEvery(() => [needsLabel('fighter'), needsLabel('monk'), coinText({ platinum: 0, gold: 10, silver: 5, copper: 0 }), coinText({ platinum: 0, gold: 0, silver: 0, copper: 0 })])).toEqual({
      en: ['Strength or Dexterity', 'Dexterity and Wisdom', '10 gold and 5 silver', 'nothing'],
      es: ['Fuerza o Destreza', 'Destreza y Sabiduría', '10 de oro y 5 de plata', 'nada'],
      'pt-BR': ['Força ou Destreza', 'Destreza e Sabedoria', '10 de ouro e 5 de prata', 'nada'],
      'zh-Hans': ['力量或敏捷', '敏捷和感知', '10 枚金币和5 枚银币', '无']
    });
    expect(gainsLabel('rogue')).toBe('轻型护甲，盗贼工具，职业列表中的一项技能');
    expect(await inEvery(() => translateSkills('*Choose 2:* Arcana, Insight, or Religion (see “Skills”)'.replace(/\*(?=C| )/g, '')))).toEqual({
      en: 'Choose 2: Arcana, Insight, or Religion', es: 'Elegí 2: Conocimiento arcano, Perspicacia o Religión', 'pt-BR': 'Escolha 2: Arcanismo, Intuição ou Religião', 'zh-Hans': '选择 2: 奥秘, 洞悉 或 宗教'
    });
  });
  test('el coste, el uso y la forma de una acción del catálogo', async () => {
    const seen = await inEvery(() => [actionText({ desc: 'X.', legendary_action_cost: 2, usage_limits: { type: 'PER_DAY', param: 3 }, limited_to_form: 'Wolf Form Only' }), actionText({ desc: 'X.', legendary_action_cost: 1, usage_limits: { type: 'RECHARGE_ON_ROLL', param: 5 } })]);
    expect(seen).toEqual({
      en: ['Cost: 2 legendary actions.\n3/day.\nForm: Wolf Form Only.\nX.', 'Recharge: 5.\nX.'],
      es: ['Coste: 2 acciones legendarias.\n3/día.\nForma: Wolf Form Only.\nX.', 'Recarga: 5.\nX.'],
      'pt-BR': ['Custo: 2 ações lendárias.\n3/dia.\nForma: Wolf Form Only.\nX.', 'Recarga: 5.\nX.'],
      'zh-Hans': ['消耗：2 次传奇动作。\n3/日。\n形态：Wolf Form Only。\nX.', '充能：5。\nX.']
    });
  });
  test('una tirada mal escrita se explica en el idioma elegido', async () => {
    const why = (text: string) => { try { parseDice(text); return ''; } catch (cause) { return errorText(cause); } };
    expect(await inEvery(() => why('1d2000'))).toEqual({ en: 'Dice can have 2 to 1000 sides.', es: 'Los dados van de 2 a 1000 caras.', 'pt-BR': 'Os dados vão de 2 a 1000 faces.', 'zh-Hans': '骰子的面数须在 2 到 1000 之间。' });
    await setLocale('es');
    expect(['hola', '5', '101d6', '1d6+99999'].map(why)).toEqual(['Escribí una tirada como 2d6+3.', 'Agregá al menos un dado, por ejemplo 1d20.', 'Hasta 100 dados por tirada.', 'El modificador es demasiado grande.']);
  });
  test('lo que se guarda queda en español con cualquier idioma, y el desglose se traduce al mostrarlo', async () => {
    const seen = await inEvery(() => [savedCoinText({ platinum: 1, gold: 10, silver: 5, copper: 0 }), savedStep(conditionStep('Prone', 'Lyra', true)), rollDice(d20(5), { mode: 'advantage', die: () => 7 }).detail]);
    for (const code of CODES) expect(seen[code]).toEqual(['1 de platino, 10 de oro y 5 de plata', 'poner Derribado a Lyra', '1d20 ventaja (7, 7) + 5']);
    expect(await inEvery(() => rollDetail('1d20 desventaja (7, 18) + 5'))).toEqual({ en: '1d20 disadvantage (7, 18) + 5', es: '1d20 desventaja (7, 18) + 5', 'pt-BR': '1d20 desvantagem (7, 18) + 5', 'zh-Hans': '1d20 劣势 (7, 18) + 5' });
  });
});

describe('tiradas dentro de un texto en cualquier idioma', () => {
  test.each([
    ['Melee Attack Roll: +7, reach 5 ft. 14 (2d8 + 5) Slashing damage.', 'attack:1d20+7', 'dice:2d8+5'],
    ['Ranged Weapon Attack: +4 to hit, range 80/320 ft. Hit: 5 (1d6 + 2) piercing damage.', 'attack:1d20+4', 'dice:1d6+2'],
    ['Ataque cuerpo a cuerpo: +7, alcance 5 pies. 14 (2d8 + 5) de daño cortante.', 'attack:1d20+7', 'dice:2d8+5'],
    ['Ataque de arma a distancia: −1 para impactar, alcance 80/320 pies. Impacto: 1d6 de daño perforante.', 'attack:1d20-1', 'dice:1d6'],
    ['Ataque corpo a corpo: +7, alcance 5 pés. 14 (2d8 + 5) de dano cortante.', 'attack:1d20+7', 'dice:2d8+5'],
    ['Ataque com arma à distância: +4 para acertar, alcance 80/320 pés. Acerto: 5 (1d6 + 2) de dano perfurante.', 'attack:1d20+4', 'dice:1d6+2'],
    ['近战攻击检定：+7，触及5尺。14（2d8 + 5）点挥砍伤害。', 'attack:1d20+7', 'dice:2d8+5'],
    ['远程武器攻击：命中 +4，射程80/320尺，单一目标。命中：5（1d6 + 2）点穿刺伤害。', 'attack:1d20+4', 'dice:1d6+2']
  ])('%s', (text, ...expected) => {
    expect(formulas(text)).toEqual(expected);
    expect(diceInText(text).map((part) => part.text).join('')).toBe(text);
  });
  test('un bono común no es un ataque', () => {
    for (const text of ['It has a +2 bonus to AC.', 'Tiene un bono de +2 a la CA.', 'Recebe +2 de bônus na CA.', 'AC 获得 +2 加值。']) expect(formulas(text)).toEqual([]);
  });
  test('el ataque que arma la aplicación se puede tirar en los cuatro idiomas', async () => {
    const seen = await inEvery(() => [false, true].flatMap((ranged) => DAMAGE_TYPES.map((type) => formulas(attackText({ ranged, bonus: ranged ? -1 : 5, reach: '', damage: '1d8 + 3', type })).join())));
    for (const code of CODES) expect(new Set(seen[code])).toEqual(new Set(['attack:1d20+5,dice:1d8+3', 'attack:1d20-1,dice:1d8+3']));
  });
});

describe('lo que escribe la persona se reconoce en los cuatro idiomas', () => {
  test('la clase', () => {
    expect(['Ranger', 'Explorador', 'Patrulheiro', '游侠'].map(classId)).toEqual(Array(4).fill('ranger'));
    expect(['Wizard', 'Mago', '法师'].map(defaultHitDie)).toEqual([6, 6, 6]);
    expect(['Warrior', 'Alquimista'].map(classId)).toEqual(['', '']);
  });
  test('las competencias con armas', () => {
    const weapon = (name: string, weaponType: string, properties = {}) => ({ name, weaponData: { weaponType, properties, damageDice: '1d8', damageType: 'slashing' } }) as any;
    const sword = weapon('Longsword', 'martial');
    expect(['Simple, Martial', 'armas simples y marciales', 'armas simples e marciais, armas marciais', '简易武器，军用武器', '简易武器和军用武器'].map((list) => isTrained(sword, list))).toEqual(Array(5).fill(true));
    expect(['Simple', 'armas simples', '简易武器', 'Martial weapons with the Light property', 'armas marciales ligeras', 'armas marciais leves', '具有轻型词条的军用武器'].map((list) => isTrained(sword, list))).toEqual(Array(7).fill(false));
    expect([isTrained(weapon('Espada longa', 'martial'), 'espadas longas'), isTrained(weapon('长剑', '军用'), '匕首、长剑'), isTrained(weapon('匕首', '简易'), '长剑')]).toEqual([true, true, false]);
  });
  test('la armadura', () => {
    const sheet = { ...createEmptyCharacterForm(), abilityScores: { ...createEmptyCharacterForm().abilityScores, dexterity: 18 } };
    const wearing = (armorType: string) => armorClass(sheet, [{ id: 'a', name: 'A', type: 'armor', equipped: true, armorData: { armorType, baseAC: 14 } } as any]).value;
    expect(['Heavy Armor', 'Pesada', '重型护甲', 'Medium', 'Media', 'Média', '中型护甲', 'Light', 'Leve', '轻型护甲'].map(wearing)).toEqual([14, 14, 14, 16, 16, 16, 16, 18, 18, 18]);
  });
  test('las defensas de una criatura propia', () => {
    const resists = (damage_resistances: string) => monsterDefenses({ damage_resistances }).resistances;
    for (const text of ['cold, fire', 'frío y fuego', 'frio e fogo', '寒冷、火焰']) expect(resists(text)).toEqual(['cold', 'fire']);
    for (const text of ['fire; bludgeoning from nonmagical attacks', 'fuego; contundente de ataques no mágicos', 'fogo; concussão de ataques não mágicos', '火焰；非魔法攻击造成的钝击']) expect(resists(text)).toEqual(['fire']);
    expect(resists('除寒铁武器外的挥砍')).toEqual([]);
  });
  test('los ejemplos de defensas del formulario de criaturas', async () => {
    const seen = await inEvery(() => { const text = m.library.editor; return monsterDefenses({ damage_resistances: text.resistancesPlaceholder, damage_vulnerabilities: text.vulnerabilitiesPlaceholder, damage_immunities: text.damageImmunitiesPlaceholder }); });
    for (const code of CODES) expect(seen[code]).toEqual({ resistances: ['cold', 'fire'], vulnerabilities: ['radiant'], immunities: ['poison'] });
  });
});

describe.each(CODES)('los contadores no dependen del idioma (%s)', (code) => {
  beforeEach(async () => { await setLocale(code); });
  const sheet = (level: number, warlock = 0) => ({
    ...createEmptyCharacterForm(), class: 'Druid', level: level + warlock,
    build: normalizeBuild({ class: { key: 'srd-2024_druid', name: 'Druid' }, slots: [4, 3, ...(level >= 5 ? [2] : [])], pactSlots: warlock ? 2 : 0, pactLevel: Math.ceil(warlock / 2),
      extraClasses: warlock ? [{ class: { key: 'srd-2024_warlock', name: 'Warlock' }, level: warlock }] : [] })
  });
  const old = (pools: ResourcePool[]) => pools.map(({ key, level, ...pool }) => pool);
  /** Como quedarían guardados desde una versión que traduzca los nombres. */
  const renamed = (pools: ResourcePool[]) => pools.map((pool, index) => ({ ...pool, name: `计数器 ${index}` }));
  const start = () => suggestedPools(sheet(4, 2)).map((entry, index) => toPool(entry, `p${index}`));

  test('la clave se guarda, y una inválida se descarta sin perder el contador', () => {
    const pools = start();
    expect(resourcePools(encodePools(pools))).toEqual(pools);
    expect(pools.map(({ key }) => key)).toEqual(['slot1', 'slot2', 'pact', 'druid:wildshape', 'warlock:cunning']);
    const plain = { id: 'a', name: 'Flechas', current: 1, max: 2, recovery: 'manual' };
    for (const extra of [{ key: 7 }, { key: '<b>' }, { key: 'x'.repeat(61) }, { level: 12 }, { level: '2' }]) expect(resourcePools([{ ...plain, ...extra }])).toEqual([plain]);
  });
  test.each([['nuevos', (pools: ResourcePool[]) => pools], ['viejos, sin clave', old], ['con otro nombre', renamed]])('lanzar, transformarse y subir de nivel con contadores %s', (_, saved) => {
    const pools = saved(start());
    expect(pools.map(castSource).map((source) => source && [source.kind, source.level])).toEqual([['slot', 1], ['slot', 2], ['pact', 1], null, null]);
    expect(castSources(2, pools).map(({ id }) => id)).toEqual(['p1']);
    const [before, after] = [suggestedPools(sheet(4, 2)), suggestedPools(sheet(5, 3))];
    expect(before.every((entry) => pools.some((pool) => matchesPool(pool, entry)))).toBe(true);
    expect(poolFor(before.find(({ key }) => key === 'druid:wildshape')!, pools)?.id).toBe('p3');
    const next = followLevel(pools, before, after, () => 'nuevo');
    // Se suma solo el espacio de nivel 3, en su lugar, y el pacto pasa a nivel 2.
    expect(next.map(({ id }) => id)).toEqual(['p0', 'p1', 'nuevo', 'p2', 'p3', 'p4']);
    expect(next.map(castSource).map((source) => source && [source.kind, source.level])).toEqual([['slot', 1], ['slot', 2], ['slot', 3], ['pact', 2], null, null]);
    expect(resourcePools(encodePools(next))).toEqual(next);
  });
  test('subir sin cambios deja los contadores idénticos, para no reescribirlos', () => {
    for (const pools of [start(), old(start()), renamed(start())]) {
      const [read, list] = [resourcePools(encodePools(pools)), suggestedPools(sheet(4, 2))];
      expect(JSON.stringify(followLevel(read, list, list, () => 'x'))).toBe(JSON.stringify(read));
    }
  });
  test('el nivel del pacto sube aunque hayan cambiado el máximo a mano', () => {
    for (const pools of [start(), old(start())]) {
      const mine = pools.map((pool) => (pool.id === 'p2' ? { ...pool, max: 5, current: 5 } : pool));
      const pact = followLevel(mine, suggestedPools(sheet(4, 2)), suggestedPools(sheet(4, 3)), () => 'x').find(({ id }) => id === 'p2')!;
      expect([pact.max, castSource(pact)?.level]).toEqual([5, 2]);
    }
  });
  test('un nombre propio conserva la clave; el nombre de otro espacio manda sobre ella', () => {
    const slot = start()[0];
    expect(castSource(editedPool({ ...slot, name: 'Mi reserva' }))).toMatchObject({ kind: 'slot', level: 1 });
    expect(castSource(editedPool({ ...slot, name: 'Espacios nivel 2' }))).toMatchObject({ kind: 'slot', level: 2 });
    expect(editedPool({ ...slot, name: 'Espacios nivel 2' }).key).toBeUndefined();
  });
  test('cada espacio tiene su nombre en el idioma elegido', () => {
    for (const kind of ['slot', 'pact', 'arcanum'] as const) expect(sourceLabel({ kind, level: 6 })).toContain('6');
  });
});
