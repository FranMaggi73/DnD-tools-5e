import { feetToMap, SIZES, toMap, type Glow, type Point, type Scene, type Token, type Wall } from './scene';

/** Paredes que cortan el paso y la vista, ya partidas donde se cruzan: x1, y1, x2, y2 seguidos. */
export type Blockers = Float64Array;

/** Las puertas abiertas no cortan. Donde dos paredes se cruzan se parten, para que la esquina quede exacta. */
export function blockers(walls: Wall[]): Blockers {
  const closed = walls.filter((wall) => (wall.kind === 'wall' || !wall.open) && (wall.x1 !== wall.x2 || wall.y1 !== wall.y2));
  const out: number[] = [];
  closed.forEach((wall, index) => {
    const dx = wall.x2 - wall.x1, dy = wall.y2 - wall.y1;
    const cuts = [0, 1];
    closed.forEach((other, at) => {
      if (at === index) return;
      const ex = other.x2 - other.x1, ey = other.y2 - other.y1;
      const cross = dx * ey - dy * ex;
      if (Math.abs(cross) < 1e-9) return;
      const t = ((other.x1 - wall.x1) * ey - (other.y1 - wall.y1) * ex) / cross;
      const u = ((other.x1 - wall.x1) * dy - (other.y1 - wall.y1) * dx) / cross;
      if (t > 1e-9 && t < 1 - 1e-9 && u > -1e-9 && u < 1 + 1e-9) cuts.push(t);
    });
    cuts.sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) {
      if (cuts[i] - cuts[i - 1] < 1e-9) continue;
      out.push(wall.x1 + dx * cuts[i - 1], wall.y1 + dy * cuts[i - 1], wall.x1 + dx * cuts[i], wall.y1 + dy * cuts[i]);
    }
  });
  return Float64Array.from(out);
}

/** Si quien mueve conoce lo que hay en un punto. Lo que no vio no lo frena mientras arrastra: chocar se lo contaría. */
export type Known = (x: number, y: number) => boolean;
/**
 * ¿La línea de `a` a `b` toca alguna pared? Tocar una punta cuenta: sirve para no dejar pasar fichas por las esquinas.
 * Con `counts`, solo las que se tocan en un punto que cuenta.
 */
export function crosses(walls: Blockers, ax: number, ay: number, bx: number, by: number, counts?: Known): boolean {
  const dx = bx - ax, dy = by - ay;
  for (let i = 0; i < walls.length; i += 4) {
    const x1 = walls[i], y1 = walls[i + 1], x2 = walls[i + 2], y2 = walls[i + 3];
    if ((x1 < ax && x1 < bx && x2 < ax && x2 < bx) || (x1 > ax && x1 > bx && x2 > ax && x2 > bx)
      || (y1 < ay && y1 < by && y2 < ay && y2 < by) || (y1 > ay && y1 > by && y2 > ay && y2 > by)) continue;
    const p = dx * (y1 - ay) - dy * (x1 - ax), q = dx * (y2 - ay) - dy * (x2 - ax);
    if (p * q > 0) continue;
    const ex = x2 - x1, ey = y2 - y1;
    if ((ex * (ay - y1) - ey * (ax - x1)) * (ex * (by - y1) - ey * (bx - x1)) > 0) continue;
    if (!counts) return true;
    const turn = dx * ey - dy * ex, t = Math.abs(turn) < 1e-9 ? 0 : Math.min(1, Math.max(0, ((x1 - ax) * ey - (y1 - ay) * ex) / turn));
    if (counts(ax + dx * t, ay + dy * t)) return true;
  }
  return false;
}
/** Si el punto cae justo sobre una pared, lo corre apenas a un lado: una antorcha en el muro alumbra una sola habitación. */
export function offWall(walls: Blockers, point: Point): Point {
  for (let i = 0; i < walls.length; i += 4) {
    const dx = walls[i + 2] - walls[i], dy = walls[i + 3] - walls[i + 1];
    const length = Math.hypot(dx, dy);
    const along = ((point.x - walls[i]) * dx + (point.y - walls[i + 1]) * dy) / length;
    const away = ((point.x - walls[i]) * dy - (point.y - walls[i + 1]) * dx) / length;
    if (Math.abs(away) < 0.01 && along > -0.01 && along < length + 0.01) {
      // Siempre hacia abajo o la derecha, sin importar cómo se dibujó.
      const side = dx > 0 || (dx === 0 && dy < 0) ? 1 : -1;
      return { x: point.x + (-dy / length) * 0.05 * side, y: point.y + (dx / length) * 0.05 * side };
    }
  }
  return point;
}

/** Corta un tramo al cuadrado de lado 2·r alrededor del origen; null si queda afuera. */
function clip(x1: number, y1: number, x2: number, y2: number, r: number): [number, number, number, number] | null {
  let from = 0, to = 1;
  const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1 + r], [dx, r - x1], [-dy, y1 + r], [dy, r - y1]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) from = Math.max(from, t); else to = Math.min(to, t);
    if (from >= to) return null;
  }
  return [from ? x1 + from * dx : x1, from ? y1 + from * dy : y1, to < 1 ? x1 + to * dx : x2, to < 1 ? y1 + to * dy : y2];
}

/**
 * Lo que se ve desde un punto, como polígono (x, y seguidos), recortado a un cuadrado de medio lado `radius`.
 * Recorre los ángulos en orden: entre dos puntas seguidas siempre tapa la misma pared, así que no hace falta tirar
 * rayos de más ni usar márgenes, y dos paredes que se tocan no dejan pasar nada.
 */
export function visibility(walls: Blockers, from: Point, radius: number): Float64Array {
  const { x: ox, y: oy } = offWall(walls, from);
  const segs: number[] = []; // x1, y1, ex, ey, x1·ey − y1·ex
  const events: { angle: number; seg: number; start: boolean }[] = [];
  const active: number[] = [];
  const add = (x1: number, y1: number, x2: number, y2: number) => {
    const cross = x1 * y2 - y1 * x2;
    if (Math.abs(cross) < 1e-9) return; // De canto no tapa nada.
    if (cross < 0) [x1, y1, x2, y2] = [x2, y2, x1, y1];
    let start = Math.atan2(y1, x1), end = Math.atan2(y2, x2);
    if (start >= Math.PI) start = -Math.PI;
    if (end <= -Math.PI) end = Math.PI;
    const seg = segs.length;
    segs.push(x1, y1, x2 - x1, y2 - y1, Math.abs(cross));
    if (end < start) active.push(seg); // Cruza el ángulo donde empieza el recorrido.
    events.push({ angle: start, seg, start: true }, { angle: end, seg, start: false });
  };
  for (let i = 0; i < walls.length; i += 4) {
    const part = clip(walls[i] - ox, walls[i + 1] - oy, walls[i + 2] - ox, walls[i + 3] - oy, radius);
    if (part) add(...part);
  }
  add(-radius, -radius, radius, -radius);
  add(radius, -radius, radius, radius);
  add(radius, radius, -radius, radius);
  add(-radius, radius, -radius, -radius);
  events.sort((a, b) => a.angle - b.angle);

  const out: number[] = [];
  let last = -1;
  const span = (a: number, b: number) => {
    if (b - a < 1e-10) return;
    const middle = (a + b) / 2, mx = Math.cos(middle), my = Math.sin(middle);
    let near = -1, least = Infinity;
    for (const seg of active) {
      const t = segs[seg + 4] / (mx * segs[seg + 3] - my * segs[seg + 2]);
      if (t > 0 && t < least) { least = t; near = seg; }
    }
    if (near < 0) return;
    const put = (angle: number) => {
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const t = segs[near + 4] / (dx * segs[near + 3] - dy * segs[near + 2]);
      out.push(ox + dx * t, oy + dy * t);
    };
    if (near === last) out.length -= 2; else put(a);
    put(b);
    last = near;
  };
  let at = -Math.PI;
  for (const { angle, seg, start } of events) {
    span(at, angle);
    at = angle;
    if (start) active.push(seg);
    else {
      const index = active.indexOf(seg);
      if (index >= 0) { active[index] = active[active.length - 1]; active.pop(); }
    }
  }
  span(at, Math.PI);
  return Float64Array.from(out);
}

/** Cuánta luz hay: nada, tenue o brillante. */
export type Level = 0 | 1 | 2;
/** Una luz lista para usar, en medidas del mapa. `reach` es hasta dónde llega la tenue. */
export interface Source { x: number; y: number; bright: number; reach: number; color?: string }
/** Las luces encendidas, con las que llevan las fichas. Para los jugadores, la de una ficha oculta no existe: la delataría. */
export function sources(scene: Scene, all: boolean): Source[] {
  const make = (at: Point, { bright, dim, color }: Glow): Source => ({ x: at.x, y: at.y, bright: feetToMap(scene.grid, bright), reach: feetToMap(scene.grid, bright + dim), color });
  return [...scene.lights.filter((light) => !light.off).map((light) => make(light, light)),
    ...scene.tokens.flatMap((token) => (token.light && (all || !token.hidden) ? [make(toMap(scene.grid, token), token.light)] : []))].filter(({ reach }) => reach > 0);
}
const AMBIENT: Record<Scene['ambient'], Level> = { day: 2, dim: 1, dark: 0 };
export const ambientLevel = (scene: Pick<Scene, 'ambient'>) => AMBIENT[scene.ambient];

/** Si el punto cae dentro de lo que se ve. */
export function inside(shape: Float64Array, { x, y }: Point): boolean {
  let odd = false;
  for (let i = 0, j = shape.length - 2; i < shape.length; j = i, i += 2) {
    if (shape[i + 1] > y !== shape[j + 1] > y && x < ((shape[j] - shape[i]) * (y - shape[i + 1])) / (shape[j + 1] - shape[i + 1]) + shape[i]) odd = !odd;
  }
  return odd;
}
/** La luz de un punto, sin importar quién mira. */
export function lightAt(scene: Scene, sight: Sight, lights: Source[], point: Point): Level {
  let level = ambientLevel(scene);
  for (const light of lights) {
    if (level === 2) break;
    const far = Math.hypot(point.x - light.x, point.y - light.y);
    if (far > light.reach || (level === 1 && far > light.bright)) continue;
    if (inside(sight.from(light, light.reach), point)) level = far <= light.bright ? 2 : 1;
  }
  return level;
}
/** Con visión en la oscuridad, dentro de su alcance, lo oscuro se ve como tenue y lo tenue como brillante. */
export function perceived(scene: Scene, sight: Sight, eye: Token, point: Point, light: Level): Level {
  const at = toMap(scene.grid, eye);
  const near = !!eye.darkvision && Math.hypot(point.x - at.x, point.y - at.y) <= feetToMap(scene.grid, eye.darkvision);
  const level = Math.min(2, light + (near ? 1 : 0)) as Level;
  return level && inside(sight.from(at, wholeMap(scene)), point) ? level : 0;
}
/** Las fichas que ven estos ojos. Alcanza con que se vea una parte; las propias se ven siempre y las ocultas, nunca. */
export function visibleTokens(scene: Scene, sight: Sight, eyes: Token[]): Token[] {
  sight.update(scene.walls);
  const lights = sources(scene, false);
  const own = new Set(eyes.map(({ id }) => id));
  return scene.tokens.filter((token) => {
    if (own.has(token.id)) return true;
    if (token.hidden) return false;
    const center = toMap(scene.grid, token);
    const r = SIZES[token.size] * scene.grid.size * 0.4, d = r * Math.SQRT1_2;
    return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [d, d], [-d, d], [d, -d], [-d, -d]].some(([x, y]) => {
      const point = { x: center.x + x, y: center.y + y };
      const light = lightAt(scene, sight, lights, point);
      return eyes.some((eye) => perceived(scene, sight, eye, point, light) > 0)
        // Lo que asoma del otro lado de una pared no es la ficha.
        && !((x || y) && crosses(sight.walls, center.x, center.y, point.x, point.y));
    });
  });
}

/** Cuánto ocupa una ficha al pasar, desde el centro, en casilleros. Las de hasta un casillero pasan por donde pase su centro. */
export const bulk = (size: Token['size']) => (SIZES[size] > 1 ? SIZES[size] / 2 - 0.35 : 0);
/** Si una ficha no puede ir derecho de un punto al otro. `half` es lo que ocupa: una grande no entra por una puerta de un casillero. */
export function blocked(walls: Blockers, from: Point, to: Point, half = 0, known?: Known, pull = 0): boolean {
  // Una pared se conoce si se conoce el lado desde el que se llega.
  const counts = known && ((x: number, y: number) => {
    const far = Math.hypot(from.x - x, from.y - y), share = far ? Math.min(1, pull / far) : 0;
    return known(x + (from.x - x) * share, y + (from.y - y) * share);
  });
  if (crosses(walls, from.x, from.y, to.x, to.y, counts)) return true;
  if (!half) return false;
  const corners = [[-half, -half], [half, -half], [half, half], [-half, half]];
  const squeezed = (at: Point) => corners.some(([x, y], i) => { const [u, v] = corners[(i + 1) % 4]; return crosses(walls, at.x + x, at.y + y, at.x + u, at.y + v, counts); });
  // Si ya está donde no entra, porque ahí la pusieron, que pueda salir.
  if (squeezed(from)) return false;
  return squeezed(to) || corners.some(([x, y]) => crosses(walls, from.x + x, from.y + y, to.x + x, to.y + y, counts));
}
/** Hasta dónde llega una ficha que no atraviesa paredes: si choca, sigue por el costado que esté libre. */
export function slide(walls: Blockers, from: Point, to: Point, half = 0, known?: Known, pull = 0): Point {
  for (const next of [to, { x: to.x, y: from.y }, { x: from.x, y: to.y }]) if (!blocked(walls, from, next, half, known, pull)) return next;
  return from;
}

/** Recuerda lo ya calculado: al mover una ficha solo cambia lo que sale de ella. */
export class Sight {
  #walls: Wall[] | null = null;
  #saved = new Map<string, Float64Array>();
  walls: Blockers = new Float64Array();
  /** Cambia cada vez que cambian las paredes. */
  version = 0;
  update(walls: Wall[]) {
    if (walls === this.#walls) return;
    this.#walls = walls;
    this.walls = blockers(walls);
    this.#saved.clear();
    this.version++;
  }
  from({ x, y }: Point, radius: number): Float64Array {
    const key = `${x},${y},${radius}`;
    let shape = this.#saved.get(key);
    if (shape) this.#saved.delete(key); // Vuelve a entrar al final: salen las que hace más que no se usan.
    else shape = visibility(this.walls, { x, y }, radius * 1.01); // Con aire: el borde de una luz cuenta como alumbrado.
    this.#saved.set(key, shape);
    if (this.#saved.size > 200) this.#saved.delete(this.#saved.keys().next().value!);
    return shape;
  }
}
/** Un alcance que cubre todo el mapa desde cualquier punto. */
export const wholeMap = ({ width, height }: Pick<Scene, 'width' | 'height'>) => Math.max(width, height) * 1.5;
