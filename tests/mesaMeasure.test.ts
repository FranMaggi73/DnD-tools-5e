import { describe, expect, test } from 'vitest';
import { areaCells, areaOutline, behindWalls, cellKey, covers, firstBlock, middleOf, newArea, paceOf, reachOf, routeSteps, rulerFeet, spaceOf, stepsOf, tokensIn, type Area } from '../frontend/src/lib/mesa/measure';
import { distance, type Grid, type Point, type Scene, type Token, type Wall } from '../frontend/src/lib/mesa/scene';
import { makeWall } from '../frontend/src/lib/mesa/stored';
import { blockers } from '../frontend/src/lib/mesa/vision';

const grid: Grid = { size: 50, x: 0, y: 0, feet: 5 };
const token = (id: string, x: number, y: number, size: Token['size'] = 'medium'): Token => ({ id, name: id, x, y, size, color: '#112233', darkvision: 0 });
const wall = (x1: number, y1: number, x2: number, y2: number, kind: Wall['kind'] = 'wall', open = false) => makeWall({ x1: x1 * 50, y1: y1 * 50, x2: x2 * 50, y2: y2 * 50 }, kind, open);
const scene = (walls: Wall[] = []): Scene => ({ width: 1000, height: 1000, grid, ambient: 'day', walls, lights: [], tokens: [] });
const last = <T,>(list: T[]) => list[list.length - 1];
const at = (x: number, y: number): Point => ({ x, y });

describe('Regla', () => {
  test('stops add up, with each way of counting diagonals', () => {
    const points = [at(0.5, 0.5), at(3.5, 0.5), at(6.5, 3.5)]; // Tres derecho y tres en diagonal.
    expect(rulerFeet(grid, points, 'simple')).toEqual([0, 15, 30]);
    expect(rulerFeet(grid, points, 'alternate')).toEqual([0, 15, 35]);
    expect(rulerFeet(grid, points, 'straight')).toEqual([0, 15, 36]);
  });
  test('splitting a diagonal in two does not make it shorter', () => {
    const whole = [at(0.5, 0.5), at(2.5, 2.5)], split = [at(0.5, 0.5), at(1.5, 1.5), at(2.5, 2.5)];
    expect(last(rulerFeet(grid, whole, 'alternate'))).toBe(15);
    expect(last(rulerFeet(grid, split, 'alternate'))).toBe(15);
    expect(last(rulerFeet(grid, split, 'straight'))).toBe(last(rulerFeet(grid, whole, 'straight')));
  });
  test('a single stretch agrees with the distance of the map', () => {
    for (const kind of ['simple', 'alternate', 'straight'] as const) expect(last(rulerFeet(grid, [at(1.5, 2.5), at(8.5, 6.5)], kind))).toBe(distance(grid, at(1.5, 2.5), at(8.5, 6.5), kind));
  });
  test('it measures from the middle of the cell', () => expect(middleOf(at(3.99, 7.01))).toEqual(at(3.5, 7.5)));
});

describe('Recorridos', () => {
  test('one step per cell, spreading the diagonals', () => {
    expect(stepsOf(at(0.5, 0.5), at(4.5, 2.5))).toHaveLength(4);
    expect(last(stepsOf(at(0.5, 0.5), at(4.5, 2.5)))).toEqual(at(4.5, 2.5));
    expect(last(stepsOf(at(4.5, 2.5), at(0.5, 5.5)))).toEqual(at(0.5, 5.5));
    expect(stepsOf(at(1.5, 1.5), at(1.5, 1.5))).toEqual([]);
  });
  test('difficult terrain costs double, only in its cells', () => {
    const line = [at(0.5, 0.5), at(4.5, 0.5)], hard = new Set([cellKey(2, 0), cellKey(3, 0)]);
    expect(routeSteps(grid, line, 'medium', 'simple').map(({ feet }) => feet)).toEqual([5, 10, 15, 20]);
    expect(routeSteps(grid, line, 'medium', 'simple', hard).map(({ feet, hard: rough }) => [feet, rough])).toEqual([[5, false], [15, true], [25, true], [30, false]]);
  });
  test('the cell you start in costs nothing, even if it is difficult', () => expect(last(routeSteps(grid, [at(0.5, 0.5), at(1.5, 0.5)], 'medium', 'simple', new Set([cellKey(0, 0)]))).feet).toBe(5));
  test('with alternate diagonals, the second one costs double and the terrain doubles that', () => {
    const line = [at(0.5, 0.5), at(2.5, 2.5)];
    expect(routeSteps(grid, line, 'medium', 'alternate').map(({ feet }) => feet)).toEqual([5, 15]);
    expect(routeSteps(grid, line, 'medium', 'alternate', new Set([cellKey(2, 2)])).map(({ feet }) => feet)).toEqual([5, 25]);
  });
  test('in a straight line it costs what it measures', () => {
    const line = [at(0.5, 0.5), at(3.5, 4.5)];
    expect(last(routeSteps(grid, line, 'medium', 'straight')).feet).toBe(25);
    expect(last(routeSteps(grid, line, 'medium', 'straight', new Set(['1,1', '1,2', '2,2', '2,3', '3,4', '3,3', '2,1', '1,0', '0,1']))).feet).toBeGreaterThan(40);
  });
  test('a large token is slowed by any of the cells it steps on', () => {
    const line = [at(1, 1), at(3, 1)];
    expect(last(routeSteps(grid, line, 'large', 'simple', new Set([cellKey(3, 1)]))).feet).toBe(15);
    expect(last(routeSteps(grid, line, 'medium', 'simple', new Set([cellKey(9, 9)]))).feet).toBe(10);
  });
  test('walking, dashing and beyond', () => expect([30, 30.001, 35, 60, 65].map((feet) => paceOf(feet, 30))).toEqual(['walk', 'dash', 'dash', 'dash', 'beyond']));
  test('it says at which step a wall is in the way, and only if it is known', () => {
    const walls = blockers([wall(3, 0, 3, 4)]), steps = stepsOf(at(0.5, 0.5), at(5.5, 0.5));
    expect(firstBlock(walls, scene(), at(0.5, 0.5), steps, 'medium')).toBe(2);
    expect(firstBlock(walls, scene(), at(0.5, 0.5), steps, 'medium', () => false)).toBe(-1);
  });
});

describe('Hasta dónde llega', () => {
  const places = (list: Point[]) => new Set(list.map(({ x, y }) => cellKey(x, y)));
  test('in the open: a square, an octagon or almost a circle, depending on the diagonals', () => {
    const from = token('a', 10.5, 10.5), count = (kind: 'simple' | 'alternate' | 'straight') => reachOf(scene(), blockers([]), from, 30, kind).length;
    expect(count('simple')).toBe(169);
    expect(count('alternate')).toBeLessThan(count('simple'));
    expect(count('straight')).toBeLessThan(count('alternate') + 1);
    expect(reachOf(scene(), blockers([]), from, 0, 'simple')).toHaveLength(1);
  });
  test('each place costs the same as the cheapest route to it', () => {
    const hard = new Set([cellKey(11, 10), cellKey(11, 11), cellKey(11, 9)]);
    const found = reachOf(scene(), blockers([]), token('a', 10.5, 10.5), 30, 'simple', hard);
    expect(found.find(({ x, y }) => x === 12.5 && y === 10.5)?.feet).toBe(15);
    expect(found.find(({ x, y }) => x === 9.5 && y === 10.5)?.feet).toBe(5);
  });
  test('it goes around walls and closed doors, and through open ones', () => {
    const room = (open: boolean) => [wall(10, 0, 10, 10), wall(10, 10, 10, 11, 'door', open), wall(10, 11, 10, 20)];
    const from = token('a', 8.5, 10.5);
    expect([...reachOf(scene(), blockers(room(false)), from, 30, 'simple')].every(({ x }) => x < 10)).toBe(true);
    const open = places(reachOf(scene(), blockers(room(true)), from, 30, 'simple'));
    expect(open.has(cellKey(10.5, 10.5))).toBe(true);
    // No corta la esquina del marco: SRD 5.2.1, «Corners».
    expect(reachOf(scene(), blockers(room(true)), token('b', 9.5, 9.5), 5, 'simple').some(({ x }) => x > 10)).toBe(false);
  });
  test('a large token does not reach through a one-cell door', () => {
    const walls = blockers([wall(10, 0, 10, 10), wall(10, 11, 10, 20)]);
    expect(reachOf(scene(), walls, token('a', 7, 11, 'large'), 30, 'simple').every(({ x }) => x <= 9)).toBe(true);
    expect(reachOf(scene(), walls, token('a', 7.5, 10.5), 30, 'simple').some(({ x }) => x > 10)).toBe(true);
  });
  test('a wall the player has not seen changes nothing', () => {
    const walls = blockers([wall(12, 0, 12, 20)]), from = token('a', 10.5, 10.5);
    expect(places(reachOf(scene(), walls, from, 30, 'simple', new Set(), () => false))).toEqual(places(reachOf(scene(), blockers([]), from, 30, 'simple')));
  });
  test('it never leaves the map, and it is quick with many walls', () => {
    const walls = blockers(Array.from({ length: 300 }, (_, i) => wall(i % 20, Math.floor(i / 20) + 0.5, (i % 20) + 0.4, Math.floor(i / 20) + 0.5)));
    const begun = performance.now(), found = reachOf(scene(), walls, token('a', 10.5, 10.5), 120, 'alternate');
    expect(performance.now() - begun).toBeLessThan(1000);
    expect(found.every(({ x, y }) => x > 0 && y > 0 && x < 20 && y < 20)).toBe(true);
  });
});

describe('Áreas', () => {
  const area = (shape: Area['shape'], x: number, y: number, size: number, more: Partial<Area> = {}) => newArea(at(x, y), { shape, size, ...more });
  const count = (one: Area) => areaCells(one, grid).length;
  test('a 20-foot sphere on a corner takes 52 cells, and a 5-foot one, 4', () => {
    expect(count(area('circle', 10, 10, 20))).toBe(52);
    expect(count(area('circle', 10, 10, 5))).toBe(4);
    expect(count(area('circle', 10.5, 10.5, 10))).toBe(13);
  });
  test('a cube takes its whole side, from the middle of a face', () => {
    const cube = area('square', 10, 10.5, 15);
    expect(count(cube)).toBe(9);
    expect(areaCells(cube, grid)).toContainEqual(at(10, 9));
    expect(count(area('square', 10, 10, 10))).toBe(4);
    expect(count(area('square', 10, 10.5, 15, { angle: 90 }))).toBe(9);
  });
  test('a line takes one cell of width, also over the edge between two', () => {
    expect(count(area('line', 2, 10.5, 60))).toBe(12);
    expect(count(area('line', 2, 10, 60))).toBe(12);
    expect(count(area('line', 2, 10, 60, { width: 10 }))).toBe(24);
    expect(areaCells(area('line', 2, 10.5, 60), grid).every(({ y }) => y === 10)).toBe(true);
  });
  test('a cone is as wide as it is far', () => {
    const cone = area('cone', 10, 10.5, 15);
    const wide = (x: number) => areaCells(cone, grid).filter((cell) => cell.x === x).length;
    expect([wide(10), wide(11), wide(12), wide(13)]).toEqual([1, 1, 3, 0]);
    expect(covers(area('cone', 10, 10, 30), grid, 14, 12)).toBe(true);
    expect(covers(area('cone', 10, 10, 30), grid, 14, 12.1)).toBe(false);
    expect(covers(area('cone', 10, 10, 30), grid, 9.9, 10)).toBe(false);
  });
  test('turning it four times gives the same number of cells', () => {
    for (const shape of ['cone', 'square', 'line'] as const) expect(new Set([0, 90, 180, 270].map((angle) => count(area(shape, 10.5, 10.5, 30, { angle, width: 15 }))))).toHaveProperty('size', 1);
  });
  test('the outline matches the shape, and the feet of the cell matter', () => {
    expect(areaOutline(area('circle', 0, 0, 20), grid)).toBeNull();
    expect(areaOutline(area('cone', 10, 10, 30), grid)).toEqual([at(10, 10), at(16, 7), at(16, 13)]);
    expect(areaCells(area('circle', 10, 10, 20), { ...grid, feet: 10 }).length).toBe(12);
  });
  test('a token counts if any of its cells is reached, whatever its size', () => {
    const burst = areaCells(area('circle', 10, 10, 10), grid), none = new Set<string>();
    const hit = (one: Token) => tokensIn([one], burst, none).length === 1;
    expect(spaceOf(token('g', 13, 10, 'large'))).toEqual([at(12, 9), at(13, 9), at(12, 10), at(13, 10)]);
    expect(hit(token('g', 13, 10, 'large'))).toBe(false);
    expect(hit(token('g', 12, 10, 'large'))).toBe(true);
    expect(hit(token('e', 13.5, 10.5, 'huge'))).toBe(false);
    expect(hit(token('e', 12.5, 10.5, 'huge'))).toBe(true);
    expect(spaceOf(token('r', 11.25, 9.75, 'tiny'))).toEqual([at(11, 9)]);
    expect(hit(token('r', 11.25, 9.75, 'tiny'))).toBe(true);
  });
  test('it shows what is behind a wall without taking it out', () => {
    const burst = area('circle', 10, 10, 20), cells = areaCells(burst, grid), walls = blockers([wall(12, 0, 12, 20)]);
    const behind = behindWalls(burst, cells, grid, walls);
    expect(behind.size).toBe(cells.filter(({ x }) => x >= 12).length);
    expect(tokensIn([token('a', 9.5, 9.5), token('b', 13.5, 9.5), token('c', 12, 10, 'large')], cells, behind).map((entry) => [entry.token.id, entry.behind])).toEqual([['a', false], ['b', true], ['c', false]]);
    // Quien no vio esa pared no se entera.
    expect(behindWalls(burst, cells, grid, walls, () => false).size).toBe(0);
  });
  test('an area that starts on a wall goes to the side it points to', () => {
    const cube = area('square', 12, 10.5, 15), walls = blockers([wall(12, 0, 12, 20)]);
    expect(behindWalls(cube, areaCells(cube, grid), grid, walls).size).toBe(0);
    const back = area('square', 12, 10.5, 15, { angle: 180 });
    expect(behindWalls(back, areaCells(back, grid), grid, walls).size).toBe(0);
  });
});
