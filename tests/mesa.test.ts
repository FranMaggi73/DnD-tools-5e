import { describe, expect, test } from 'vitest';
import { distance, snap, snapWall, toCell, toMap, tokenDistance, type Point, type Scene, type Token, type Wall } from '../frontend/src/lib/mesa/scene';
import { blockers, crosses, inside, lightAt, perceived, Sight, slide, sources, visibility, visibleTokens } from '../frontend/src/lib/mesa/vision';
import { Explored } from '../frontend/src/lib/mesa/explored';
import { fit, fromScreen, keep, pinch, toScreen, zoomAt } from '../frontend/src/lib/mesa/camera';
import { exampleScene, seeded, stressScene } from '../frontend/demo/mapa/example';

let count = 0;
const wall = (x1: number, y1: number, x2: number, y2: number, more: Partial<Wall> = {}): Wall => ({ id: `w${count++}`, x1, y1, x2, y2, kind: 'wall', ...more });
const box = (x: number, y: number, w: number, h: number) => [wall(x, y, x + w, y), wall(x + w, y, x + w, y + h), wall(x + w, y + h, x, y + h), wall(x, y + h, x, y)];
const token = (id: string, x: number, y: number, more: Partial<Token> = {}): Token => ({ id, name: id, x, y, size: 'medium', color: '#fff', darkvision: 0, ...more });
/** Casilleros de 10, de 5 pies: 1 pie son 2 medidas. */
const scene = (more: Partial<Scene> = {}): Scene => ({ width: 400, height: 400, grid: { size: 10, x: 0, y: 0, feet: 5 }, ambient: 'dark', walls: [], lights: [], tokens: [], ...more });
/** Otra forma de saber si se ve, por la línea directa: controla al polígono sin usar nada de su cuenta. */
const sees = (walls: Float64Array, a: Point, b: Point) => !crosses(walls, a.x, a.y, b.x, b.y);
const sightOf = (walls: Wall[]) => { const sight = new Sight(); sight.update(walls); return sight; };
const area = (shape: Float64Array) => {
  let sum = 0;
  for (let i = 0, j = shape.length - 2; i < shape.length; j = i, i += 2) sum += shape[j] * shape[i + 1] - shape[i] * shape[j + 1];
  return Math.abs(sum) / 2;
};
const light = (scene: Scene, point: Point) => lightAt(scene, sightOf(scene.walls), sources(scene, true), point);

describe('grilla y distancias', () => {
  test('el mapa y los casilleros van y vuelven, con la grilla corrida', () => {
    const grid = { size: 35.5, x: 12, y: -7, feet: 5 };
    expect(toMap(grid, { x: 2, y: 2 })).toEqual({ x: 83, y: 64 });
    const back = toCell(grid, toMap(grid, { x: 3.25, y: 8.5 }));
    expect([back.x, back.y]).toEqual([expect.closeTo(3.25), expect.closeTo(8.5)]);
  });
  test.each([['tiny', 3.25, 3.75], ['small', 3.5, 3.5], ['medium', 3.5, 3.5], ['large', 3, 4], ['huge', 3.5, 3.5], ['gargantuan', 3, 4]] as const)('una ficha %s ocupa casilleros enteros', (size, x, y) => {
    expect(snap({ x: 3.3, y: 3.6 }, size)).toEqual({ x, y });
  });
  test('las tres formas de contar diagonales', () => {
    const { grid } = scene(), from = { x: 0.5, y: 0.5 }, to = { x: 4.5, y: 3.5 };
    expect(distance(grid, from, to)).toBe(20);
    expect(distance(grid, from, to, 'alternate')).toBe(25);
    expect(distance(grid, from, to, 'straight')).toBe(25);
  });
  test('una ficha grande mide desde su borde', () => {
    const { grid } = scene();
    expect(tokenDistance(grid, token('a', 0.5, 0.5), token('b', 1.5, 1.5))).toBe(5);
    expect(tokenDistance(grid, token('a', 0.5, 0.5), token('b', 3, 1, { size: 'large' }))).toBe(10);
    expect(tokenDistance(grid, token('a', 1, 1, { size: 'large' }), token('b', 5, 1, { size: 'gargantuan' }))).toBe(10);
  });
  test('la punta de una pared se pega a otra punta, después a otra pared y después a la grilla', () => {
    const map = scene({ walls: [wall(0, 0, 50, 0)] });
    expect(snapWall(map, { x: 48, y: 2 }, 4)).toEqual({ x: 50, y: 0 });
    expect(snapWall(map, { x: 25, y: 2 }, 4)).toEqual({ x: 25, y: 0 });
    expect(snapWall(map, { x: 21, y: 59 }, 4)).toEqual({ x: 20, y: 60 });
    expect(snapWall(map, { x: 25, y: 55 }, 4)).toEqual({ x: 25, y: 55 });
  });
});

describe('lo que se ve', () => {
  test('sin paredes, todo el cuadrado', () => {
    expect(area(visibility(blockers([]), { x: 50, y: 50 }, 40))).toBeCloseTo(6400);
  });
  test('en una habitación cerrada, exactamente la habitación', () => {
    expect(area(visibility(blockers(box(0, 0, 100, 60)), { x: 20, y: 30 }, 1000))).toBeCloseTo(6000);
  });
  test('detrás de una esquina no se ve, y la sombra empieza justo en la punta', () => {
    const shape = visibility(blockers([wall(50, 0, 50, 50)]), { x: 0, y: 50 }, 200);
    expect(inside(shape, { x: 60, y: 40 })).toBe(false);
    expect(inside(shape, { x: 60, y: 51 })).toBe(true);
    const corner = visibility(blockers([wall(50, 0, 50, 40)]), { x: 0, y: 0 }, 200);
    expect(inside(corner, { x: 100, y: 79 })).toBe(false);
    expect(inside(corner, { x: 100, y: 81 })).toBe(true);
  });
  test('dos paredes que se tocan en la punta o en el medio no dejan pasar nada', () => {
    // Puntas compartidas con decimales que no son exactos, y una T apoyada sobre una pared inclinada.
    const x = 0.1 + 0.2, corner = [wall(-100, 70.1, 50 + x, 50.7), wall(50 + x, 50.7, 200, 91.3)];
    const slant = wall(-100, 90, 200, 40), t = 1 / 3;
    const tee = [slant, wall(-100 + 300 * t, 90 - 50 * t, 0, 300)];
    for (const [walls, behind] of [[corner, (px: number) => ({ x: px, y: 140 })], [tee, (px: number) => ({ x: px, y: 140 })]] as const) {
      const cut = blockers(walls as Wall[]);
      const shape = visibility(cut, { x: 50, y: 0 }, 300);
      for (let px = 20; px <= 80; px += 0.37) {
        expect(sees(cut, { x: 50, y: 0 }, behind(px))).toBe(false);
        expect(inside(shape, behind(px))).toBe(false);
      }
    }
  });
  test('dos paredes que se cruzan sin compartir puntas cierran la esquina', () => {
    const cut = blockers([wall(0, 50, 100, 50), wall(50, 0, 50, 100)]);
    expect(cut.length / 4).toBe(4);
    const shape = visibility(cut, { x: 10, y: 10 }, 60);
    // Se ve el cuarto propio, y por fuera de las paredes no se llega: el alcance termina antes.
    expect(inside(shape, { x: 49, y: 49 })).toBe(true);
    expect(inside(shape, { x: 51, y: 51 })).toBe(false);
  });
  test('pasar justo por la punta de una columna deja ver; entre dos que se tocan en diagonal, no', () => {
    const tokens = [token('a', 0.5, 0.5), token('b', 1.5, 1.5)], one = box(10, 0, 10, 10), two = [...one, ...box(0, 10, 10, 10)];
    const seen = (walls: Wall[]) => visibleTokens(scene({ ambient: 'day', walls, tokens }), new Sight(), tokens.slice(0, 1)).length;
    expect([seen(one), seen(two)]).toEqual([2, 1]);
  });
  test('una puerta tapa cerrada, deja ver abierta, y la secreta también', () => {
    for (const kind of ['door', 'secret'] as const) for (const open of [false, true]) {
      const cut = blockers([wall(50, 0, 50, 40), wall(50, 40, 50, 60, { kind, open }), wall(50, 60, 50, 100)]);
      expect(sees(cut, { x: 10, y: 50 }, { x: 90, y: 50 })).toBe(open);
      expect(inside(visibility(cut, { x: 10, y: 50 }, 200), { x: 90, y: 50 })).toBe(open);
    }
  });
  test('una pared marcada como abierta por error sigue siendo una pared', () => {
    expect(blockers([wall(0, 0, 10, 0, { open: true })]).length).toBe(4);
  });
  test('una luz justo sobre el muro alumbra un solo lado, dibujado en cualquier sentido', () => {
    for (const middle of [wall(0, 50, 100, 50), wall(100, 50, 0, 50)]) {
      const map = scene({ walls: [middle, ...box(0, 0, 100, 100)], lights: [{ id: 'l', x: 50, y: 50, bright: 50, dim: 0 }] });
      expect([light(map, { x: 50, y: 40 }), light(map, { x: 50, y: 60 })]).toEqual([0, 2]);
      const shape = visibility(blockers(map.walls), { x: 50, y: 50 }, 200);
      expect([inside(shape, { x: 50, y: 40 }), inside(shape, { x: 50, y: 60 })]).toEqual([false, true]);
    }
  });
  test('el polígono y la línea directa dicen lo mismo en mapas al azar, con cruces', () => {
    const random = seeded(11);
    let checked = 0;
    for (let round = 0; round < 60; round++) {
      const walls = Array.from({ length: 40 }, () => { const x = random() * 300, y = random() * 300; return wall(x, y, x + random() * 120 - 60, y + random() * 120 - 60); });
      const cut = blockers(walls), from = { x: random() * 300, y: random() * 300 }, shape = visibility(cut, from, 400);
      for (let i = 0; i < 100; i++) {
        const point = { x: random() * 300, y: random() * 300 };
        // A un pelo del borde puede ganar cualquiera de los dos.
        const steady = [-0.01, 0.01].every((d) => sees(cut, from, { x: point.x + d, y: point.y }) === sees(cut, from, point) && sees(cut, from, { x: point.x, y: point.y + d }) === sees(cut, from, point));
        if (!steady) continue;
        checked++;
        expect(inside(shape, point), JSON.stringify({ round, from, point })).toBe(sees(cut, from, point));
      }
    }
    expect(checked).toBeGreaterThan(5000);
  });
});

describe('luz y visión en la oscuridad', () => {
  const torch = { id: 't', x: 100, y: 100, bright: 20, dim: 20 }; // 40 y 80 medidas.
  test('brillante, tenue y nada, con los bordes incluidos', () => {
    const map = scene({ lights: [torch] });
    expect([0, 40, 40.1, 80, 80.1].map((far) => light(map, { x: 100 + far, y: 100 }))).toEqual([2, 2, 1, 1, 0]);
  });
  test('la luz no pasa la pared, y apagada no alumbra', () => {
    expect(light(scene({ lights: [torch], walls: [wall(110, 0, 110, 200)] }), { x: 120, y: 100 })).toBe(0);
    expect(light(scene({ lights: [{ ...torch, off: true }] }), { x: 100, y: 105 })).toBe(0);
  });
  test('la luz ambiente es el piso: de día no hace falta nada y en penumbra la antorcha suma', () => {
    expect(light(scene({ ambient: 'day' }), { x: 5, y: 5 })).toBe(2);
    const dim = scene({ ambient: 'dim', lights: [torch] });
    expect([light(dim, { x: 5, y: 5 }), light(dim, { x: 100, y: 110 }), light(dim, { x: 100, y: 170 })]).toEqual([1, 2, 1]);
  });
  test('dos luces tenues no hacen una brillante', () => {
    expect(light(scene({ lights: [torch, { ...torch, id: 'u', x: 220 }] }), { x: 160, y: 100 })).toBe(1);
  });
  test('en la oscuridad: lo oscuro como tenue y lo tenue como brillante, solo en su alcance', () => {
    const map = scene(), cut = sightOf([]), elf = token('elfa', 10, 10, { darkvision: 60 }), human = token('humano', 10, 10);
    const near = { x: 200, y: 100 }, far = { x: 230, y: 100 }; // 50 y 65 pies.
    expect([0, 1, 2].map((level) => perceived(map, cut, elf, near, level as 0 | 1 | 2))).toEqual([1, 2, 2]);
    expect([0, 1, 2].map((level) => perceived(map, cut, elf, far, level as 0 | 1 | 2))).toEqual([0, 1, 2]);
    expect([0, 1, 2].map((level) => perceived(map, cut, human, near, level as 0 | 1 | 2))).toEqual([0, 1, 2]);
  });
  test('la visión en la oscuridad tampoco atraviesa paredes', () => {
    const cut = sightOf([wall(150, 0, 150, 200)]);
    expect(perceived(scene(), cut, token('elfa', 10, 10, { darkvision: 60 }), { x: 160, y: 100 }, 0)).toBe(0);
  });
});

describe('fichas que ve un jugador', () => {
  const hero = token('heroe', 5.5, 5.5);
  const ids = (map: Scene, eyes = map.tokens.slice(0, 1)) => visibleTokens(map, new Sight(), eyes).map(({ id }) => id);
  test('las alumbradas, aunque estén lejos; las que están a oscuras, no', () => {
    const map = scene({ tokens: [hero, token('lejos', 30.5, 5.5), token('oscura', 15.5, 5.5)], lights: [{ id: 'l', x: 305, y: 55, bright: 10, dim: 0 }] });
    expect(ids(map)).toEqual(['heroe', 'lejos']);
  });
  test('una oculta no se ve ni de día, y su antorcha no la delata', () => {
    const map = scene({ ambient: 'day', tokens: [hero, token('oculta', 7.5, 5.5, { hidden: true, light: { bright: 20, dim: 20 } })] });
    expect(ids(map)).toEqual(['heroe']);
    expect(sources(map, false)).toEqual([]);
    expect(sources(map, true)).toHaveLength(1);
  });
  test('la propia se ve siempre, aunque esté oculta o a oscuras', () => {
    expect(ids(scene({ tokens: [{ ...hero, hidden: true }] }))).toEqual(['heroe']);
  });
  test('alcanza con que asome una parte, pero no a través de la pared', () => {
    const behind = token('ogro', 12, 6, { size: 'large' });
    expect(ids(scene({ ambient: 'day', tokens: [hero, behind], walls: [wall(100, 0, 100, 60)] }))).toEqual(['heroe', 'ogro']);
    expect(ids(scene({ ambient: 'day', tokens: [hero, behind], walls: [wall(100, 0, 100, 200)] }))).toEqual(['heroe']);
    // Dibujada encima de la pared: el lado que asoma no cuenta.
    expect(ids(scene({ ambient: 'day', tokens: [hero, token('pegada', 10.3, 5.5)], walls: [wall(100, 0, 100, 400)] }))).toEqual(['heroe']);
  });
  test('una ficha no atraviesa paredes: frena o sigue por el costado', () => {
    const cut = blockers([wall(50, 0, 50, 100)]);
    expect(slide(cut, { x: 40, y: 50 }, { x: 45, y: 60 })).toEqual({ x: 45, y: 60 });
    expect(slide(cut, { x: 40, y: 50 }, { x: 60, y: 60 })).toEqual({ x: 40, y: 60 });
    expect(slide(cut, { x: 40, y: 50 }, { x: 60, y: 50 })).toEqual({ x: 40, y: 50 });
    // Tampoco por la unión de dos.
    expect(crosses(blockers([wall(0, 0, 50, 50), wall(50, 50, 100, 0)]), 50, 20, 50, 80)).toBe(true);
  });
});

describe('zonas exploradas', () => {
  const room = () => scene({ walls: [...box(0, 0, 100, 100), ...box(100, 0, 100, 100)], ambient: 'day' });
  test('queda marcado lo visto, y nada del otro lado de la pared', () => {
    const map = room(), done = new Explored(map.width, map.height), sight = new Sight();
    expect(done.add(map, sight, [token('a', 5.5, 5.5)])).toBe(true);
    expect([done.has(50, 90), done.has(97, 3), done.has(103, 50), done.has(300, 300), done.has(-5, 5)]).toEqual([true, true, false, false, false]);
    expect(done.add(map, sight, [token('a', 5.5, 5.5)])).toBe(false);
  });
  test('a oscuras se explora lo alumbrado y lo que alcanza la visión en la oscuridad', () => {
    const map = scene({ lights: [{ id: 'l', x: 300, y: 300, bright: 10, dim: 0 }] });
    const seen = (darkvision: number) => { const done = new Explored(400, 400); done.add(map, new Sight(), [token('a', 5.5, 5.5, { darkvision })]); return [done.has(300, 300), done.has(60, 100), done.has(200, 200)]; };
    expect(seen(0)).toEqual([true, false, false]);
    expect(seen(30)).toEqual([true, true, false]);
  });
  test('abrir la puerta o mover la luz lo actualiza', () => {
    const door = wall(100, 40, 100, 60, { kind: 'door' }), sight = new Sight(), done = new Explored(400, 400);
    const map = scene({ ambient: 'day', walls: [wall(100, 0, 100, 40), door, wall(100, 60, 100, 400)] }), eye = [token('a', 5.5, 5.5)];
    done.add(map, sight, eye);
    expect(done.has(150, 55)).toBe(false);
    done.add({ ...map, walls: [map.walls[0], { ...door, open: true }, map.walls[2]] }, sight, eye);
    expect(done.has(150, 55)).toBe(true);
  });
  test('se guarda en 8 KB como mucho y vuelve igual', () => {
    const map = stressScene(), done = new Explored(map.width, map.height);
    done.add({ ...map, ambient: 'day' }, new Sight(), map.tokens.slice(0, 3));
    const saved = done.pack();
    expect(saved.length).toBeLessThanOrEqual(8192);
    expect(new Explored(map.width, map.height, saved).cells).toEqual(done.cells);
    expect(new Explored(1000, 1000).pack().length).toBe(8192);
  });
  test('coincide con la regla punto por punto en el mapa de ejemplo', () => {
    const map = exampleScene(), sight = new Sight(), eyes = map.tokens.slice(0, 2), done = new Explored(map.width, map.height);
    done.add(map, sight, eyes);
    const lights = sources(map, false);
    let wrong = 0;
    for (let row = 0; row < done.rows; row++) for (let col = 0; col < done.cols; col++) {
      const point = { x: (col + 0.5) * done.unit, y: (row + 0.5) * done.unit };
      const level = lightAt(map, sight, lights, point);
      if (eyes.some((eye) => perceived(map, sight, eye, point, level) > 0) !== done.has(point.x, point.y)) wrong++;
    }
    expect(wrong).toBeLessThan(done.cells.length * 0.0005); // Solo empates en el borde.
  });
});

describe('cámara', () => {
  const map = { width: 1000, height: 500 }, view = { width: 400, height: 400 };
  test('muestra todo el mapa centrado', () => {
    const camera = fit(map, view);
    expect(camera.zoom).toBe(0.4);
    expect(toScreen(camera, { x: 500, y: 250 })).toEqual({ x: 200, y: 200 });
  });
  test('al acercar, lo que está debajo del puntero no se mueve', () => {
    const camera = fit(map, view), at = { x: 120, y: 220 }, under = fromScreen(camera, at);
    const after = toScreen(zoomAt(camera, at, 2, map, view), under);
    expect([after.x, after.y]).toEqual([expect.closeTo(120), expect.closeTo(220)]);
  });
  test('con dos dedos, cada uno sigue sobre lo mismo', () => {
    const camera = fit(map, view), before: [Point, Point] = [{ x: 150, y: 200 }, { x: 250, y: 200 }], after: [Point, Point] = [{ x: 110, y: 230 }, { x: 310, y: 230 }];
    const next = pinch(camera, before, after, map, view);
    before.forEach((finger, i) => { const { x, y } = toScreen(next, fromScreen(camera, finger)); expect([x, y]).toEqual([expect.closeTo(after[i].x), expect.closeTo(after[i].y)]); });
  });
  test('no se puede perder el mapa ni acercar sin fin', () => {
    const lost = keep({ x: 1e6, y: -1e6, zoom: 100 }, map, view);
    expect(lost.zoom).toBe(8);
    expect(lost.x).toBeLessThan(map.width);
    expect(lost.y + view.height / lost.zoom).toBeGreaterThan(0);
  });
});

test('la página de prueba queda fuera de lo que se publica', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const files = readdirSync('frontend/src', { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && /\.(svelte|ts|js)$/.test(entry.name));
  expect(files.length).toBeGreaterThan(50);
  for (const file of files) expect(readFileSync(`${file.parentPath}/${file.name}`, 'utf8'), file.name).not.toMatch(/demo\/mapa/);
});
