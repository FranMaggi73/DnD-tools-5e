import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
vi.mock('$lib/firebase', () => ({ db: null, auth: { currentUser: null } }));
import { catalogApi } from '../frontend/src/lib/api/catalog';
import type { Attack } from '../frontend/src/lib/rules/attacks';
import { encodeBuild, normalizeBuild } from '../frontend/src/lib/rules/characterBuilder';
import { cantripRules } from '../frontend/src/lib/rules/cantrips';
import { initialQuick, isReady, MAX_QUICK, quickTargets, resolveQuick } from '../frontend/src/lib/rules/quickActions';
import type { ResourcePool } from '../frontend/src/lib/rules/tablePlay';
import { singleTap } from '../frontend/src/lib/utils/singleTap';

beforeAll(() => vi.stubGlobal('fetch', async (path: string) => new Response(await readFile(resolve('frontend/static', `.${path}`), 'utf8'))));
afterAll(() => vi.unstubAllGlobals());

const attack = (id: string, name = id) => ({ id, name }) as Attack;
const spell = (key: string, level = 0, prepared = true, name = key) => ({ key, name, level, prepared, desc: '' });
const pool = (id: string, name: string, key?: string): ResourcePool => ({ id, name, key, current: 1, max: 2, recovery: 'long' });
const targets = quickTargets({
  attacks: [attack('i1', 'Longsword'), attack('i2', 'Dagger'), attack('unarmed', 'Ataque sin armas')],
  spells: [spell('fire-bolt'), spell('shield', 1), spell('fly', 3, false), spell('', 0, true, 'Chispa')],
  pools: [pool('p1', 'Rages'), pool('p2', 'Espacios nivel 1', 'slot1'), pool('p3', 'Pacto · nivel 2')]
});
const ids = (list: { action: { id: string; name: string } }[]) => list.map(({ action }) => action.id || action.name);

describe('las acciones rápidas', () => {
  test('los espacios de conjuro no se ofrecen sueltos', () => {
    expect(ids(targets)).toEqual(['i1', 'i2', 'unarmed', 'fire-bolt', 'shield', 'fly', 'Chispa', 'p1']);
  });
  test('para empezar van las armas y los trucos', () => {
    expect(initialQuick(targets).map(({ id, name }) => id || name)).toEqual(['i1', 'i2', 'fire-bolt', 'Chispa']);
    expect(initialQuick(targets.filter(({ action }) => !/^i/.test(action.id))).map(({ id, name }) => id || name)).toEqual(['unarmed', 'fire-bolt', 'Chispa']);
  });
  test('respetan el orden elegido y lo que se borró desaparece', () => {
    const chosen = [{ kind: 'pool', id: 'p1', name: 'Rages' }, { kind: 'attack', id: 'gone', name: 'Axe' }, { kind: 'spell', id: '', name: 'Chispa' }, { kind: 'spell', id: 'fly', name: 'fly' }] as const;
    const found = resolveQuick([...chosen], targets);
    expect(ids(found)).toEqual(['p1', 'Chispa', 'fly']);
    expect(ids(found.filter(isReady))).toEqual(['p1', 'Chispa']);
  });
  test('un arma restaurada de una copia se encuentra por el nombre, sin repetirse', () => {
    const again = [{ kind: 'attack', id: 'viejo', name: 'Dagger' }, { kind: 'attack', id: 'i2', name: 'Dagger' }, { kind: 'attack', id: 'i2', name: 'Dagger' }] as const;
    expect(ids(resolveQuick([...again], targets))).toEqual(['i2']);
  });
  test('se guardan con la ficha, acotadas; sin elegir no se guarda nada', () => {
    const quick = [{ kind: 'attack' as const, id: 'i1', name: 'Longsword' }];
    expect(normalizeBuild(encodeBuild({ ...normalizeBuild(), quick })).quick).toEqual(quick);
    expect(normalizeBuild(encodeBuild({ ...normalizeBuild(), quick: [] })).quick).toEqual([]);
    expect('quick' in normalizeBuild()).toBe(false);
    expect('quick' in normalizeBuild({ quick: 'x' })).toBe(false);
    expect(normalizeBuild({ quick: [null, 3, { kind: 'otro', id: 'a' }, { kind: 'pool' }, { kind: 'pool', id: 7, name: 'Ki', extra: 1 }] }).quick).toEqual([{ kind: 'pool', id: '', name: 'Ki' }]);
    const many = normalizeBuild({ quick: Array.from({ length: 50 }, () => ({ kind: 'spell', id: 'x'.repeat(999), name: 'y'.repeat(999) })) }).quick!;
    expect([many.length, many[0].id.length, many[0].name.length]).toEqual([MAX_QUICK, 200, 100]);
  });
});

describe('lo que se tira con un truco', () => {
  const rules = async (key: string, level: number) => cantripRules(await catalogApi.getSpell(key), level);
  test('el daño acompaña al nivel del personaje', async () => {
    expect(await Promise.all([1, 4, 5, 11, 17].map(async (level) => (await rules('srd-2024_fire-bolt', level))!.dice))).toEqual(['1d10', '1d10', '2d10', '3d10', '4d10']);
    expect(await rules('srd-2024_fire-bolt', 5)).toEqual({ save: null, dice: '2d10', type: 'fire', beams: 1 });
    expect(await rules('srd_poison-spray', 11)).toEqual({ save: 'constitution', dice: '3d12', type: 'poison', beams: 1 });
    expect(await rules('srd-2024_sacred-flame', 17)).toEqual({ save: 'dexterity', dice: '4d8', type: 'radiant', beams: 1 });
  });
  test('la descarga sobrenatural suma rayos, no dados', async () => {
    for (const key of ['srd_eldritch-blast', 'srd-2024_eldritch-blast']) expect(await rules(key, 11)).toEqual({ save: null, dice: '1d10', type: 'force', beams: 3 });
  });
  test('ante la duda no inventa: queda el texto', async () => {
    for (const key of ['srd-2024_light', 'srd-2024_guidance', 'srd-2024_true-strike', 'srd-2024_shillelagh', 'srd-2024_sorcerous-burst', 'srd-2024_resistance', 'a5e-ag_acid-splash', 'a5e-ag_arcane-muscles']) expect(await rules(key, 5), key).toBeNull();
    expect(cantripRules({ level: 0, desc: 'Make a ranged spell attack. On a hit, it takes 1d8 cold damage.', higherLevel: 'It grows in some other way.' }, 5)).toBeNull();
    expect(await rules('srd-2024_fireball', 5)).toBeNull();
  });
});

test('un doble toque cuenta una sola vez', () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
  const tap = singleTap(500);
  expect([tap('a'), tap('a'), tap('b'), tap('b')]).toEqual([true, false, true, false]);
  now.mockReturnValue(1600);
  expect(tap('b')).toBe(true);
  now.mockRestore();
});
