import { describe, expect, test } from 'vitest';
import { applyChange, changeOf, cutWalls, decodeLights, decodeWalls, encodeLights, encodeWalls, makeWall, openScene, playerScene, publicWalls, readToken, tokenFields } from '../frontend/src/lib/mesa/stored';
import { blockers, blocked, bulk, slide } from '../frontend/src/lib/mesa/vision';
import { snapWall, type Scene, type Token, type Wall } from '../frontend/src/lib/mesa/scene';

const wall = (x1: number, y1: number, x2: number, y2: number, kind: Wall['kind'] = 'wall', open = false) => makeWall({ x1, y1, x2, y2 }, kind, open);
const token = (id: string, more: Partial<Token> = {}): Token => ({ id, name: id, x: 1.5, y: 1.5, size: 'medium', color: '#112233', darkvision: 0, ...more });
const scene = (more: Partial<Scene> = {}): Scene => ({ width: 1000, height: 1000, grid: { size: 50, x: 0, y: 0, feet: 5 }, ambient: 'day', walls: [], lights: [], tokens: [], ...more });

describe('Lo que se publica de las paredes', () => {
  test('a closed secret door in a wall gives exactly what a plain wall gives', () => {
    const plain = [wall(0, 0, 300, 0), wall(0, 0, 0, 200), wall(300, 0, 300, 200)];
    const secret = [...cutWalls(plain, { x1: 100, y1: 0, x2: 150, y2: 0 }), wall(100, 0, 150, 0, 'secret')];
    expect(secret).toHaveLength(5);
    expect(encodeWalls(publicWalls(secret))).toBe(encodeWalls(publicWalls(plain)));
  });
  test('it also disappears when the wall was drawn in pieces, in any order or direction', () => {
    const pieces = [wall(150, 0, 300, 0), wall(100, 0, 0, 0), wall(100, 0, 150, 0, 'secret')];
    expect(publicWalls(pieces)).toEqual([wall(0, 0, 300, 0)]);
    expect(publicWalls([...pieces].reverse())).toEqual([wall(0, 0, 300, 0)]);
  });
  test('it works on slanted walls after rounding', () => {
    const slanted = [wall(10, 10, 310, 187)];
    const at = (share: number) => ({ x: 10 + 300 * share, y: 10 + 177 * share });
    const door = { x1: at(0.4).x, y1: at(0.4).y, x2: at(0.55).x, y2: at(0.55).y };
    const walls = [...cutWalls(slanted, door), makeWall(door, 'secret')];
    expect(walls).toHaveLength(3);
    expect(publicWalls(walls)).toEqual(publicWalls(slanted));
  });
  test('open, it is an ordinary door: nothing says it used to be secret', () => {
    const walls = publicWalls([wall(0, 0, 100, 0), wall(100, 0, 150, 0, 'secret', true)]);
    expect(walls.map(({ kind, open }) => [kind, !!open])).toEqual([['wall', false], ['door', true]]);
    expect(encodeWalls(walls)).not.toContain('3]');
  });
  test('corners and parallel walls stay as they are', () => {
    const walls = [wall(0, 0, 100, 0), wall(100, 0, 100, 100), wall(0, 5, 100, 5)];
    expect(publicWalls(walls)).toHaveLength(3);
  });
  test('the player scene has no hidden token and no secret', () => {
    const seen = playerScene(scene({ walls: [wall(0, 0, 50, 0, 'secret')], tokens: [token('a'), token('b', { hidden: true })] }));
    expect(seen.tokens.map(({ id }) => id)).toEqual(['a']);
    expect(seen.walls.every(({ kind }) => kind === 'wall')).toBe(true);
    expect(openScene(scene({ ambient: 'dark', tokens: [token('a', { light: { bright: 20, dim: 20 } })] }))).toMatchObject({ ambient: 'day', lights: [], tokens: [{ light: undefined }] });
  });
});

describe('Dibujar puertas', () => {
  test('a door drawn on a wall opens a gap in it, and nowhere else', () => {
    const walls = cutWalls([wall(0, 0, 300, 0), wall(100, 0, 100, 200)], { x1: 100, y1: 0, x2: 150, y2: 0 });
    expect(walls).toEqual([wall(0, 0, 100, 0), wall(150, 0, 300, 0), wall(100, 0, 100, 200)]);
  });
  test('over a wall, the end sticks to the corner of the cell', () => {
    expect(snapWall(scene({ walls: [wall(0, 100, 400, 100)] }), { x: 153, y: 106 }, 20)).toEqual({ x: 150, y: 100 });
    expect(snapWall(scene({ walls: [wall(0, 110, 400, 110)] }), { x: 153, y: 106 }, 20)).toEqual({ x: 153, y: 110 });
  });
});

describe('Guardar y leer', () => {
  test('300 walls take under 10 KB and come back the same', () => {
    const walls = Array.from({ length: 300 }, (_, i) => wall(i * 6.25, 1000.5, i * 6.25 + 64, 1200.5, i % 9 ? 'wall' : 'door', i % 2 === 0));
    const json = encodeWalls(walls);
    expect(json.length).toBeLessThan(10000);
    expect(encodeWalls(decodeWalls(json))).toBe(json);
  });
  test('damaged data never breaks the map', () => {
    expect(decodeWalls('no')).toEqual([]);
    expect(decodeWalls('[[1,2,3],[0,0,"x",5,0],[0,0,5,5,9],[0,0,5,5,1]]')).toHaveLength(1);
    expect(decodeLights('[{"x":1},{"x":1,"y":2,"bright":1e9,"color":"red"}]')).toEqual([{ id: 'luz-1', x: 1, y: 2, bright: 1000, dim: 0, color: '#ffffff' }]);
    expect(decodeLights(encodeLights([{ id: 'l', x: 1.26, y: 2, bright: 20, dim: 20, off: true }]))).toEqual([{ id: 'l', x: 1.3, y: 2, bright: 20, dim: 20, color: '#ffffff', off: true }]);
    expect(readToken('t', { name: '', x: 'a', size: 'colosal' })).toMatchObject({ id: 't', name: '?', x: 0.5, size: 'medium', darkvision: 0 });
  });
  test('a token comes back the same', () => {
    const full = token('t', { hidden: true, locked: true, light: { bright: 20, dim: 20, color: '#ffc880' }, userId: 'u', characterId: 'u_c', darkvision: 60 });
    expect(readToken('t', tokenFields(full))).toEqual(full);
  });
});

describe('Cambios y deshacer', () => {
  const base = scene({ walls: [wall(0, 0, 50, 0)], tokens: [token('a'), token('b', { x: 5.5 })] });
  test('nothing changed, nothing to save', () => {
    expect(changeOf(base, base)).toBeNull();
    expect(changeOf(base, { ...base, walls: [...base.walls], tokens: base.tokens.map((entry) => ({ ...entry })) })).toBeNull();
  });
  test('only what changed is saved', () => {
    expect(changeOf(base, { ...base, tokens: [{ ...base.tokens[0], x: 2.5 }, base.tokens[1]] })).toEqual({ tokens: { a: { x: 2.5 } } });
    expect(changeOf(base, { ...base, ambient: 'dark', walls: [] })).toEqual({ ambient: 'dark', walls: [] });
  });
  test('undoing a rename does not bring back a token someone moved meanwhile', () => {
    const renamed = { ...base, tokens: [{ ...base.tokens[0], name: 'Lobo' }, base.tokens[1]] };
    const back = changeOf(renamed, base)!;
    const moved = { ...renamed, tokens: renamed.tokens.map((entry) => (entry.id === 'a' ? { ...entry, x: 9.5 } : entry)) };
    expect(applyChange(moved, back).tokens[0]).toMatchObject({ name: 'a', x: 9.5 });
  });
  test('undoing a deletion brings back the whole token; undoing an addition takes it out', () => {
    const without = { ...base, tokens: [base.tokens[0]] };
    expect(applyChange(without, changeOf(without, base)!).tokens).toEqual(base.tokens);
    expect(applyChange(base, changeOf(base, without)!).tokens).toEqual(without.tokens);
  });
  test('an old step about a token that is gone does not bring half of it back', () => {
    const back = changeOf({ ...base, tokens: [{ ...base.tokens[0], x: 8 }] }, { ...base, tokens: [base.tokens[0]] })!;
    expect(applyChange({ ...base, tokens: [] }, back).tokens).toEqual([]);
  });
  test('taking a light off a token can be undone', () => {
    const lit = scene({ tokens: [token('a', { light: { bright: 20, dim: 20, color: '#ffffff' } })] }), out = scene({ tokens: [token('a')] });
    expect(applyChange(lit, changeOf(lit, out)!).tokens[0].light).toBeUndefined();
    expect(applyChange(out, changeOf(out, lit)!).tokens[0].light).toEqual({ bright: 20, dim: 20, color: '#ffffff' });
  });
});

describe('Por dónde pasan las fichas', () => {
  // Un muro vertical en x=100 con una abertura de un casillero, de y=100 a y=150.
  const walls = blockers([wall(100, 0, 100, 100), wall(100, 150, 100, 500)]);
  const half = (size: Token['size']) => bulk(size) * 50;
  test('a medium token fits through a one-cell gap; a large one does not', () => {
    expect(blocked(walls, { x: 75, y: 125 }, { x: 125, y: 125 }, half('medium'))).toBe(false);
    expect(blocked(walls, { x: 50, y: 125 }, { x: 150, y: 125 }, half('large'))).toBe(true);
  });
  test('a large one fits through a two-cell gap, and a huge one does not', () => {
    const wide = blockers([wall(100, 0, 100, 100), wall(100, 200, 100, 500)]);
    expect(blocked(wide, { x: 50, y: 150 }, { x: 150, y: 150 }, half('large'))).toBe(false);
    expect(blocked(wide, { x: 0, y: 150 }, { x: 200, y: 150 }, half('huge'))).toBe(true);
  });
  test('a large token cannot end on top of a wall end that its center avoids', () => {
    const spike = blockers([wall(100, 0, 100, 60)]);
    expect(blocked(spike, { x: 100, y: 200 }, { x: 100, y: 85 }, half('medium'))).toBe(false);
    expect(blocked(spike, { x: 100, y: 200 }, { x: 100, y: 85 }, half('large'))).toBe(true);
  });
  test('one that was placed where it does not fit can get out', () => {
    expect(blocked(walls, { x: 100, y: 125 }, { x: 160, y: 125 }, half('large'))).toBe(false);
  });
  test('while dragging, a wall nobody has seen does not stop the token; when dropped, it does', () => {
    const unseen = () => false, seen = () => true;
    expect(slide(walls, { x: 75, y: 50 }, { x: 125, y: 50 }, 0, unseen, 10)).toEqual({ x: 125, y: 50 });
    expect(slide(walls, { x: 75, y: 50 }, { x: 125, y: 50 }, 0, seen, 10)).toEqual({ x: 75, y: 50 });
    expect(slide(walls, { x: 75, y: 50 }, { x: 125, y: 50 })).toEqual({ x: 75, y: 50 });
    // Se conoce por el lado desde el que se llega, no por el de atrás.
    expect(blocked(walls, { x: 75, y: 50 }, { x: 125, y: 50 }, 0, (x) => x < 100, 10)).toBe(true);
    expect(blocked(walls, { x: 75, y: 50 }, { x: 125, y: 50 }, 0, (x) => x > 100, 10)).toBe(false);
  });
});
