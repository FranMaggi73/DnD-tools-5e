/** Lo que tiene un mapa. Todo son datos simples: se pueden guardar tal cual y no saben de pantalla ni de Firebase. */
export interface Point { x: number; y: number }

/** Lado de cada tamaño, en casilleros. */
export const SIZES = { tiny: 0.5, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 } as const;
export type Size = keyof typeof SIZES;

/** La grilla se acomoda a la imagen: `size` es el lado del casillero y `x`, `y` dónde empieza, en medidas del mapa. */
export interface Grid { size: number; x: number; y: number; feet: number }

/** Como lo dicen las reglas: «luz brillante a 20 pies y tenue 20 pies más». En pies. */
export interface Glow { bright: number; dim: number; color?: string }

/** Paredes y luces van en medidas del mapa: si se corrige la grilla, siguen sobre el dibujo. */
export interface Wall { id: string; x1: number; y1: number; x2: number; y2: number; kind: 'wall' | 'door' | 'secret'; open?: boolean }
export interface Light extends Glow { id: string; x: number; y: number; off?: boolean }

/** Las fichas van en casilleros, por su centro: si se corrige la grilla, se mueven con ella. */
export interface Token {
  id: string; name: string; x: number; y: number; size: Size; color: string;
  /** Solo la ve quien dirige. */
  hidden?: boolean;
  /** Alcance de la visión en la oscuridad, en pies. Cero es visión normal. */
  darkvision: number;
  /** La luz que lleva encima. */
  light?: Glow;
  /** Quien la juega puede moverla, salvo que esté trabada. */
  userId?: string;
  characterId?: string;
  /** Quién es en el combate, si no es un personaje. Queda anotado al terminar, y entonces no señala a nadie. */
  combatantId?: string;
  locked?: boolean;
  /** Lo que lleva caminado en un turno y dónde lo empezó. `turn` dice de cuál: el de otro turno no vale. */
  moved?: { turn: string; feet: number; x: number; y: number };
  /** Cómo era antes de transformarse, y en qué se transformó. */
  base?: { size: Size; darkvision: number; form: string };
}
export type Ambient = 'day' | 'dim' | 'dark';
export interface Scene { width: number; height: number; grid: Grid; ambient: Ambient; walls: Wall[]; lights: Light[]; tokens: Token[] }

export const toMap = (grid: Grid, cell: Point): Point => ({ x: grid.x + cell.x * grid.size, y: grid.y + cell.y * grid.size });
export const toCell = (grid: Grid, point: Point): Point => ({ x: (point.x - grid.x) / grid.size, y: (point.y - grid.y) / grid.size });
/** Pies a medidas del mapa. */
export const feetToMap = (grid: Grid, feet: number) => (feet / grid.feet) * grid.size;

/** El centro más cercano en el que una ficha de este tamaño ocupa casilleros enteros. Las diminutas entran de a cuatro por casillero. */
export function snap(cell: Point, size: Size): Point {
  const side = SIZES[size];
  const step = Math.min(1, side);
  const fit = (value: number) => Math.round((value - side / 2) / step) * step + side / 2;
  return { x: fit(cell.x), y: fit(cell.y) };
}

/** `simple`: cada diagonal cuenta un casillero. `alternate`: una cuenta uno y la siguiente dos. `straight`: en línea recta. */
export type Diagonals = 'simple' | 'alternate' | 'straight';
export const DIAGONALS: Diagonals[] = ['simple', 'alternate', 'straight'];
/** Pies entre dos puntos dados en casilleros. */
export function distance(grid: Grid, from: Point, to: Point, diagonals: Diagonals = 'simple'): number {
  const dx = Math.abs(to.x - from.x), dy = Math.abs(to.y - from.y);
  if (diagonals === 'straight') return Math.round(Math.hypot(dx, dy) * grid.feet);
  const long = Math.round(Math.max(dx, dy)), short = Math.round(Math.min(dx, dy));
  return (long + (diagonals === 'alternate' ? Math.floor(short / 2) : 0)) * grid.feet;
}
/** Pies entre dos fichas, desde el casillero más cercano de cada una: las grandes alcanzan desde su borde. */
export function tokenDistance(grid: Grid, a: Token, b: Token, diagonals: Diagonals = 'simple'): number {
  const reach = (Math.max(1, SIZES[a.size]) + Math.max(1, SIZES[b.size])) / 2 - 1;
  const gap = (from: number, to: number) => Math.max(0, Math.abs(to - from) - reach);
  return distance(grid, { x: 0, y: 0 }, { x: gap(a.x, b.x), y: gap(a.y, b.y) }, diagonals);
}

/** El punto de una pared más cercano a otro. */
export function nearestOn(wall: Pick<Wall, 'x1' | 'y1' | 'x2' | 'y2'>, { x, y }: Point): Point {
  const dx = wall.x2 - wall.x1, dy = wall.y2 - wall.y1;
  const length = dx * dx + dy * dy;
  const t = length ? Math.min(1, Math.max(0, ((x - wall.x1) * dx + (y - wall.y1) * dy) / length)) : 0;
  return { x: wall.x1 + t * dx, y: wall.y1 + t * dy };
}
/**
 * Dónde queda la punta de una pared al dibujarla: primero, en la punta de otra; si no, sobre otra pared; si no, en la
 * grilla. Así las esquinas cierran y no se cuela la luz.
 */
export function snapWall(scene: Scene, point: Point, reach: number, toGrid = true): Point {
  const near = (options: Point[]) => {
    let best: Point | null = null, least = reach;
    for (const option of options) {
      const far = Math.hypot(option.x - point.x, option.y - point.y);
      if (far <= least) { least = far; best = option; }
    }
    return best;
  };
  const cell = toCell(scene.grid, point);
  const corner = toGrid ? near([toMap(scene.grid, { x: Math.round(cell.x), y: Math.round(cell.y) })]) : null;
  const end = near(scene.walls.flatMap((wall) => [{ x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 }]));
  if (end) return { ...end };
  const found = near(scene.walls.map((wall) => nearestOn(wall, point)));
  // Una puerta a mitad de una pared queda justo de un casillero.
  if (found && corner && scene.walls.some((wall) => { const at = nearestOn(wall, corner); return Math.hypot(at.x - corner.x, at.y - corner.y) < 1; })) return corner;
  return found ? { ...found } : corner ?? point;
}
