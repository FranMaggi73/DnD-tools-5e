import { SIZES, toMap, type Diagonals, type Grid, type Point, type Scene, type Token } from './scene';
import { blocked, bulk, crosses, type Blockers, type Known } from './vision';

// Medir distancias, recorridos y áreas. Solo cuentas: ni pantalla ni Firebase. Los puntos van en casilleros.

const EDGE = 1e-6;
export const cellKey = (x: number, y: number) => `${x},${y}`;
/** El medio del casillero que contiene el punto: entre casilleros se mide de medio a medio. */
export const middleOf = ({ x, y }: Point): Point => ({ x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 });

// ----- Distancias -----

/** Los casilleros por los que pasa un tramo, uno por paso, repartiendo las diagonales a lo largo. No incluye el primero. */
export function stepsOf(from: Point, to: Point): Point[] {
  const dx = Math.round(to.x - from.x), dy = Math.round(to.y - from.y), count = Math.max(Math.abs(dx), Math.abs(dy));
  // El redondeo va siempre hacia el mismo lado: ida y vuelta pasan por los mismos lugares.
  const part = (total: number, step: number) => Math.sign(total) * Math.round((Math.abs(total) * step) / count - EDGE);
  return Array.from({ length: count }, (_, i) => ({ x: from.x + part(dx, i + 1), y: from.y + part(dy, i + 1) }));
}
/**
 * Pies acumulados al llegar a cada punto. Con diagonales alternadas, la cuenta sigue de un tramo al otro: partir un
 * recorrido en dos no lo hace más corto.
 */
export function rulerFeet(grid: Grid, points: Point[], diagonals: Diagonals): number[] {
  let long = 0, short = 0, far = 0;
  return points.map((point, i) => {
    if (i) {
      const dx = Math.abs(point.x - points[i - 1].x), dy = Math.abs(point.y - points[i - 1].y);
      far += Math.hypot(dx, dy);
      long += Math.round(Math.max(dx, dy));
      short += Math.round(Math.min(dx, dy));
    }
    return diagonals === 'straight' ? Math.round(far * grid.feet) : (long + (diagonals === 'alternate' ? Math.floor(short / 2) : 0)) * grid.feet;
  });
}

// ----- Movimiento -----

/** Los casilleros que ocupa una ficha. La más chica ocupa el casillero donde está. */
export function spaceOf({ x, y, size }: Pick<Token, 'x' | 'y' | 'size'>): Point[] {
  const side = Math.max(1, SIZES[size]);
  // Una ficha que no está justa sobre la grilla cuenta en los casilleros que más tapa.
  const left = side > 1 ? Math.round(x - side / 2) : Math.floor(x), top = side > 1 ? Math.round(y - side / 2) : Math.floor(y);
  return Array.from({ length: side * side }, (_, i) => ({ x: left + (i % side), y: top + Math.floor(i / side) }));
}
const isHard = (hard: ReadonlySet<string>, at: Point, size: Token['size']) => hard.size > 0 && spaceOf({ ...at, size }).some(({ x, y }) => hard.has(cellKey(x, y)));

export interface Step extends Point { /** Pies gastados al llegar acá. */ feet: number; hard: boolean }
/**
 * Un recorrido, casillero por casillero. SRD 5.2.1, «Playing on a Grid»: entrar a un casillero vecino cuesta 1, también
 * en diagonal, y 2 si es terreno difícil. Con las otras cuentas de diagonales, el terreno difícil duplica lo que cueste.
 */
export function routeSteps(grid: Grid, points: Point[], size: Token['size'], diagonals: Diagonals, hard: ReadonlySet<string> = new Set()): Step[] {
  const steps: Step[] = [];
  let feet = 0, turns = 0;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1], cells = stepsOf(from, points[i]);
    const share = cells.length ? Math.hypot(points[i].x - from.x, points[i].y - from.y) / cells.length : 0;
    let before = from;
    for (const cell of cells) {
      const diagonal = cell.x !== before.x && cell.y !== before.y, rough = isHard(hard, cell, size);
      if (diagonal) turns++;
      const cost = diagonals === 'straight' ? share : diagonals === 'alternate' && diagonal && turns % 2 === 0 ? 2 : 1;
      feet += cost * (rough ? 2 : 1) * grid.feet;
      steps.push({ ...cell, feet: diagonals === 'straight' ? Math.round(feet * 100) / 100 : feet, hard: rough });
      before = cell;
    }
  }
  return steps;
}
/** Hasta dónde alcanza: caminando, corriendo o ni así. Correr suma otra vez la velocidad (SRD 5.2.1, «Dash»). */
export type Pace = 'walk' | 'dash' | 'beyond';
export const paceOf = (feet: number, speed: number): Pace => (feet <= speed + EDGE ? 'walk' : feet <= speed * 2 + EDGE ? 'dash' : 'beyond');

/** El primer paso que no se puede dar, o -1. */
export function firstBlock(walls: Blockers, scene: Pick<Scene, 'grid'>, start: Point, steps: Point[], size: Token['size'], known?: Known, pull = 0): number {
  const half = bulk(size) * scene.grid.size;
  let from = toMap(scene.grid, start);
  for (let i = 0; i < steps.length; i++) {
    const to = toMap(scene.grid, steps[i]);
    if (blocked(walls, from, to, half, known, pull)) return i;
    from = to;
  }
  return -1;
}

/** Las paredes que tocan cada casillero: para un recorrido de un paso no hace falta mirar las demás. */
function nearby(walls: Blockers, grid: Grid, reach: number) {
  const cells = new Map<string, number[]>();
  for (let i = 0; i < walls.length; i += 4) {
    const at = (value: number, start: number) => (value - start) / grid.size;
    const xs = [at(walls[i], grid.x), at(walls[i + 2], grid.x)], ys = [at(walls[i + 1], grid.y), at(walls[i + 3], grid.y)];
    const left = Math.floor(Math.min(...xs) - reach), right = Math.floor(Math.max(...xs) + reach), top = Math.floor(Math.min(...ys) - reach), bottom = Math.floor(Math.max(...ys) + reach);
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
      const key = cellKey(x, y), list = cells.get(key);
      if (list) list.push(i); else cells.set(key, [i]);
    }
  }
  const ready = new Map<string, Blockers>(), none = new Float64Array();
  return (at: Point): Blockers => {
    const key = cellKey(Math.floor(at.x), Math.floor(at.y));
    let own = ready.get(key);
    if (!own) { const list = cells.get(key); own = list ? Float64Array.from(list.flatMap((i) => [walls[i], walls[i + 1], walls[i + 2], walls[i + 3]])) : none; ready.set(key, own); }
    return own;
  };
}
/** Todos los lugares a los que llega una ficha con esos pies, y cuántos gasta como mínimo. No atraviesa paredes que se conozcan. */
export function reachOf(scene: Scene, walls: Blockers, token: Pick<Token, 'x' | 'y' | 'size'>, feet: number, diagonals: Diagonals, hard: ReadonlySet<string> = new Set(), known?: Known, pull = 0): Step[] {
  const { grid, width, height } = scene, half = bulk(token.size), most = feet / grid.feet;
  const near = nearby(walls, grid, 1.5 + half);
  // Con diagonales alternadas importa si la próxima es la que cuesta uno o la que cuesta dos.
  const parities = diagonals === 'alternate' ? 2 : 1;
  const best = new Map<string, { cost: number; hard: boolean; x: number; y: number }>();
  const done = new Set<string>();
  // Los costos son pocos y chicos: una cola por costo alcanza y evita ordenar.
  const queue = new Map<number, [number, number, number][]>();
  const push = (cost: number, entry: [number, number, number]) => { const key = Math.round(cost * 1000), list = queue.get(key); if (list) list.push(entry); else { queue.set(key, [entry]); costs.push(key); } };
  const costs: number[] = [], open = new Map<string, boolean>();
  push(0, [0, 0, 0]);
  while (costs.length) {
    costs.sort((a, b) => b - a);
    const key = costs.pop()!, cost = key / 1000, list = queue.get(key)!;
    queue.delete(key);
    for (const [i, j, parity] of list) {
      const id = `${i},${j},${parity}`;
      if (done.has(id)) continue;
      done.add(id);
      const from = { x: token.x + i, y: token.y + j }, place = `${i},${j}`;
      if (!best.has(place)) best.set(place, { cost, hard: isHard(hard, from, token.size), ...from });
      const a = toMap(grid, from);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const to = { x: from.x + di, y: from.y + dj }, b = toMap(grid, to), diagonal = !!di && !!dj;
        if (b.x < 0 || b.y < 0 || b.x > width || b.y > height) continue;
        const rough = isHard(hard, to, token.size) ? 2 : 1;
        const next = cost + rough * (!diagonal ? 1 : diagonals === 'straight' ? Math.SQRT2 : diagonals === 'alternate' && parity ? 2 : 1);
        const turn = parities === 2 && diagonal ? 1 - parity : parity;
        if (next > most + EDGE || done.has(`${i + di},${j + dj},${turn}`)) continue;
        const edge = `${i},${j},${di},${dj}`;
        let free = open.get(edge);
        if (free === undefined) { free = !blocked(near(from), a, b, half * grid.size, known, pull); open.set(edge, free); }
        if (free) push(next, [i + di, j + dj, turn]);
      }
    }
  }
  return [...best.values()].map(({ cost, ...step }) => ({ ...step, feet: Math.round(cost * grid.feet * 100) / 100 }));
}

// ----- Áreas -----

/**
 * Un área de efecto. Las formas son las del glosario del SRD 5.2.1 vistas desde arriba: el círculo es la esfera y el
 * cilindro, y el cuadrado es el cubo. `x`, `y` es el punto de origen: el centro del círculo, la punta del cono, donde
 * empieza la línea y el medio de una cara del cubo. `size` y `width` van en pies: radio, largo o lado.
 */
export const SHAPES = ['circle', 'cone', 'square', 'line'] as const;
export type Shape = (typeof SHAPES)[number];
export interface Area extends Point { shape: Shape; size: number; /** Solo la línea lo usa. */ width: number; /** Grados, a favor del reloj desde la derecha. */ angle: number; /** De dónde sale: el nombre de un conjuro, por ejemplo. */ label: string }
/** Las medidas más comunes de los conjuros del SRD 5.2.1, en pies. */
export const COMMON: Record<Shape, readonly number[]> = { circle: [5, 10, 15, 20, 30, 40, 60], cone: [15, 30, 60], square: [5, 10, 15, 20, 30, 40], line: [30, 60, 100] };
export const newArea = (at: Point, more: Partial<Area> = {}): Area => ({ shape: 'circle', size: 20, width: 5, angle: 0, label: '', ...more, x: Math.round(at.x * 2) / 2, y: Math.round(at.y * 2) / 2 });
/** De dónde nace un área que sale de una ficha y apunta hacia un lado: del borde de su espacio, para que no la alcance a ella. */
export function besideToken({ x, y, size }: Pick<Token, 'x' | 'y' | 'size'>, angle: number): Point {
  const turn = (angle * Math.PI) / 180, cos = Math.cos(turn), sin = Math.sin(turn), half = Math.max(1, SIZES[size]) / 2 / Math.max(Math.abs(cos), Math.abs(sin));
  return { x: x + cos * half, y: y + sin * half };
}
/** De qué lado del origen cae un punto: cuánto hacia adelante y cuánto al costado, en casilleros. */
function facing(area: Area, x: number, y: number) {
  const turn = (area.angle * Math.PI) / 180, cos = Math.cos(turn), sin = Math.sin(turn), dx = x - area.x, dy = y - area.y;
  return { ahead: dx * cos + dy * sin, aside: dy * cos - dx * sin };
}
/** Si el punto cae dentro de la figura. */
export function covers(area: Area, grid: Grid, x: number, y: number): boolean {
  const size = area.size / grid.feet;
  if (area.shape === 'circle') return Math.hypot(x - area.x, y - area.y) <= size + EDGE;
  const { ahead, aside } = facing(area, x, y);
  if (ahead < -EDGE || ahead > size - EDGE) return false; // El borde de adelante no cuenta: desde el medio de un casillero, tres son tres.
  // «A Cone's width at any point along its length is equal to that point's distance from the point of origin.»
  if (area.shape === 'cone') return Math.abs(aside) <= ahead / 2 + EDGE;
  const half = (area.shape === 'line' ? area.width / grid.feet : size) / 2;
  // Un borde cuenta y el otro no: una línea de un casillero sobre el borde de dos toma uno, no los dos.
  return aside >= -half - EDGE && aside < half - EDGE;
}
/**
 * Los casilleros alcanzados: los que tienen el medio dentro de la figura. El SRD 5.2.1 define las figuras pero no dice
 * qué hacer con un casillero cortado; con el medio se cuenta, más o menos, desde la mitad, y no hay casos dudosos.
 */
export function areaCells(area: Area, grid: Grid): Point[] {
  const reach = Math.hypot(area.size, area.shape === 'line' ? area.width : area.size) / grid.feet;
  const cells: Point[] = [];
  for (let y = Math.floor(area.y - reach); y <= area.y + reach; y++) for (let x = Math.floor(area.x - reach); x <= area.x + reach; x++) if (covers(area, grid, x + 0.5, y + 0.5)) cells.push({ x, y });
  return cells;
}
/** El contorno, en casilleros. Null para el círculo. */
export function areaOutline(area: Area, grid: Grid): Point[] | null {
  if (area.shape === 'circle') return null;
  const size = area.size / grid.feet, half = (area.shape === 'line' ? area.width / grid.feet : size) / 2;
  const turn = (area.angle * Math.PI) / 180, cos = Math.cos(turn), sin = Math.sin(turn);
  const at = (ahead: number, aside: number) => ({ x: area.x + ahead * cos - aside * sin, y: area.y + ahead * sin + aside * cos });
  return area.shape === 'cone' ? [at(0, 0), at(size, -half), at(size, half)] : [at(0, -half), at(size, -half), at(size, half), at(0, half)];
}
/** Desde dónde se la gira. */
export function areaHandle(area: Area, grid: Grid): Point {
  const turn = (area.angle * Math.PI) / 180, size = area.size / grid.feet;
  return { x: area.x + Math.cos(turn) * size, y: area.y + Math.sin(turn) * size };
}
/**
 * Los casilleros alcanzados que quedan detrás de una pared. SRD 5.2.1, «Area of Effect»: un lugar queda afuera si todas
 * las líneas rectas desde el origen están tapadas, y solo tapa la cobertura total. Acá se prueba con el medio y las
 * cuatro esquinas, y con las paredes que conoce quien mira. Se muestra; no se saca: lo decide la mesa.
 */
export function behindWalls(area: Area, cells: Point[], grid: Grid, walls: Blockers, known?: Known, pull = 0): Set<string> {
  const out = new Set<string>();
  // Un origen justo sobre una pared se corre apenas hacia donde apunta el área: si no, todo quedaría tapado.
  const turn = (area.angle * Math.PI) / 180, push = area.shape === 'circle' ? 0 : 0.02;
  const from = toMap(grid, { x: area.x + Math.cos(turn) * push, y: area.y + Math.sin(turn) * push });
  const counts = known && ((x: number, y: number) => { const far = Math.hypot(from.x - x, from.y - y), share = far ? Math.min(1, pull / far) : 0; return known(x + (from.x - x) * share, y + (from.y - y) * share); });
  for (const { x, y } of cells) {
    const open = [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].some(([dx, dy]) => { const to = toMap(grid, { x: x + dx, y: y + dy }); return !crosses(walls, from.x, from.y, to.x, to.y, counts); });
    if (!open) out.add(cellKey(x, y));
  }
  return out;
}
/** Las fichas alcanzadas: alcanza con uno de sus casilleros. `behind` es que todos los alcanzados quedan detrás de una pared. */
export function tokensIn(tokens: Token[], cells: Point[], behind: ReadonlySet<string>): { token: Token; behind: boolean }[] {
  const hit = new Set(cells.map(({ x, y }) => cellKey(x, y)));
  return tokens.flatMap((token) => {
    const own = spaceOf(token).map(({ x, y }) => cellKey(x, y)).filter((key) => hit.has(key));
    return own.length ? [{ token, behind: own.every((key) => behind.has(key)) }] : [];
  });
}
