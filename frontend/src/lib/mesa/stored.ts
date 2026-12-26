import { SIZES, type Ambient, type Grid, type Light, type Scene, type Size, type Token, type Wall } from './scene';

// Cómo se guarda un mapa, qué parte se publica a los jugadores y qué cambió entre dos versiones. Sin Firebase.

export const LIMITS = { maps: 20, walls: 1500, lights: 100, tokens: 200, image: 700 * 1024 } as const;
export const AMBIENTS: Ambient[] = ['day', 'dim', 'dark'];

type Line = Pick<Wall, 'x1' | 'y1' | 'x2' | 'y2'>;
const round = (value: number) => Math.round(value * 10) / 10;

/** El identificador sale del lugar: dos paredes iguales son la misma, y sigue siendo la misma después de guardarla. */
export function makeWall({ x1, y1, x2, y2 }: Line, kind: Wall['kind'], open = false): Wall {
  let ends = [round(x1), round(y1), round(x2), round(y2)];
  if (ends[0] > ends[2] || (ends[0] === ends[2] && ends[1] > ends[3])) ends = [ends[2], ends[3], ends[0], ends[1]];
  return { id: ends.join(), x1: ends[0], y1: ends[1], x2: ends[2], y2: ends[3], kind, ...(open && kind !== 'wall' ? { open } : {}) };
}

/** Medidas que se dan por iguales: menos que el ancho con el que se dibuja una pared. */
const NEAR = 0.6;
/** Dónde cae `line` a lo largo de `base`, de 0 a su largo; null si no van por la misma recta. */
function along(base: Line, line: Line): { from: number; to: number; length: number } | null {
  const dx = base.x2 - base.x1, dy = base.y2 - base.y1, length = Math.hypot(dx, dy);
  if (!length) return null;
  const place = (x: number, y: number) => ({ at: ((x - base.x1) * dx + (y - base.y1) * dy) / length, away: Math.abs((x - base.x1) * dy - (y - base.y1) * dx) / length });
  const a = place(line.x1, line.y1), b = place(line.x2, line.y2);
  if (a.away > NEAR || b.away > NEAR) return null;
  return { from: Math.min(a.at, b.at), to: Math.max(a.at, b.at), length };
}
/** Le hace lugar a una puerta en las paredes sobre las que se dibuja: si no, al abrirla la pared seguiría ahí. */
export function cutWalls(walls: Wall[], door: Line): Wall[] {
  return walls.flatMap((wall) => {
    const span = along(wall, door);
    if (!span || span.to <= NEAR || span.from >= span.length - NEAR) return [wall];
    const at = (far: number) => ({ x: wall.x1 + ((wall.x2 - wall.x1) * far) / span.length, y: wall.y1 + ((wall.y2 - wall.y1) * far) / span.length });
    const part = (from: number, to: number) => { const a = at(from), b = at(to); return to - from > NEAR ? [makeWall({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }, wall.kind, wall.open)] : []; };
    return [...part(0, span.from), ...part(span.to, span.length)];
  });
}

const order = (a: Wall, b: Wall) => a.x1 - b.x1 || a.y1 - b.y1 || a.x2 - b.x2 || a.y2 - b.y2;
/**
 * Lo que reciben los jugadores. Una puerta secreta cerrada va como una pared más, y todas las que siguen derecho se
 * unen y se ordenan: así, agregar o cerrar una puerta secreta en un muro da exactamente lo mismo que si no estuviera.
 * Abierta, es una puerta común.
 */
export function publicWalls(walls: Wall[]): Wall[] {
  const doors: Wall[] = [];
  let plain: Wall[] = [];
  for (const wall of walls) {
    if (wall.kind === 'wall' || (wall.kind === 'secret' && !wall.open)) plain.push(makeWall(wall, 'wall'));
    else doors.push(makeWall(wall, 'door', wall.open));
  }
  plain.sort(order);
  for (let merged = true; merged;) {
    merged = false;
    const out: Wall[] = [];
    for (const wall of plain) {
      const at = out.findIndex((other) => {
        // La más larga da la dirección: con un tramo muy corto, cualquier redondeo la tuerce.
        const long = Math.hypot(other.x2 - other.x1, other.y2 - other.y1) >= Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
        const span = along(long ? other : wall, long ? wall : other);
        return !!span && span.from <= span.length + NEAR && span.to >= -NEAR;
      });
      if (at < 0) { out.push(wall); continue; }
      const other = out[at], ends = [[other.x1, other.y1], [other.x2, other.y2], [wall.x1, wall.y1], [wall.x2, wall.y2]].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      // En una pared casi vertical, el orden por x lo decide el redondeo: ahí mandan las alturas.
      const steep = Math.abs(ends[3][0] - ends[0][0]) < Math.max(...ends.map((end) => end[1])) - Math.min(...ends.map((end) => end[1]));
      if (steep) ends.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
      out[at] = makeWall({ x1: ends[0][0], y1: ends[0][1], x2: ends[3][0], y2: ends[3][1] }, 'wall');
      merged = true;
    }
    plain = out;
  }
  return unique([...plain, ...doors]).sort(order);
}
const unique = (walls: Wall[]) => [...new Map(walls.map((wall) => [wall.id, wall])).values()];

/** Lo que vería un jugador: ni ocultas ni secretas. */
export const playerScene = (scene: Scene): Scene => ({ ...scene, walls: publicWalls(scene.walls), tokens: scene.tokens.filter(({ hidden }) => !hidden) });
/** Sin límite de visión, el mapa se ve entero y con luz pareja: un paisaje, un mapa del mundo. */
export const openScene = (scene: Scene): Scene => ({ ...scene, ambient: 'day', lights: [], tokens: scene.tokens.map((token) => (token.light ? { ...token, light: undefined } : token)) });

// ----- Lectura y escritura -----

const KINDS: [Wall['kind'], boolean][] = [['wall', false], ['door', false], ['door', true], ['secret', false], ['secret', true]];
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const list = (json: unknown): unknown[] => {
  if (Array.isArray(json)) return json;
  try { const value = JSON.parse(String(json)); return Array.isArray(value) ? value : []; } catch { return []; }
};
/** Cinco números por pared: 300 ocupan menos de 10 KB. */
export const encodeWalls = (walls: Wall[]) => JSON.stringify(unique(walls.map((wall) => makeWall(wall, wall.kind, wall.open))).sort(order)
  .map(({ x1, y1, x2, y2, kind, open }) => [x1, y1, x2, y2, KINDS.findIndex((entry) => entry[0] === kind && entry[1] === !!open)]));
export const decodeWalls = (json: unknown): Wall[] => unique(list(json).slice(0, LIMITS.walls).flatMap((row) => {
  if (!Array.isArray(row) || !row.slice(0, 4).every(finite) || !KINDS[row[4]]) return [];
  const [x1, y1, x2, y2, kind] = row;
  return [makeWall({ x1, y1, x2, y2 }, ...KINDS[kind])];
}));
const whole = (value: unknown, most: number, fallback = 0) => (finite(value) ? Math.min(most, Math.max(0, Math.round(value))) : fallback);
const COLOR = /^#[0-9a-f]{6}$/;
export const readColor = (value: unknown, fallback: string) => (typeof value === 'string' && COLOR.test(value.toLowerCase()) ? value.toLowerCase() : fallback);
export const readGlow = (value: any) => ({ bright: whole(value?.bright, 1000), dim: whole(value?.dim, 1000), color: readColor(value?.color, '#ffffff') });
export const encodeLights = (lights: Light[]) => JSON.stringify(lights.map(({ id, x, y, off, ...glow }) => ({ id, x: round(x), y: round(y), ...readGlow(glow), ...(off ? { off } : {}) })));
export const decodeLights = (json: unknown): Light[] => list(json).slice(0, LIMITS.lights).flatMap((row: any, index) =>
  (finite(row?.x) && finite(row?.y) ? [{ id: typeof row.id === 'string' && row.id ? row.id.slice(0, 40) : `luz-${index}`, x: row.x, y: row.y, ...readGlow(row), ...(row.off === true ? { off: true } : {}) }] : []));
export function readGrid(value: any): Grid {
  const at = (entry: unknown, least: number, most: number, fallback: number) => (finite(entry) && entry >= least && entry <= most ? entry : fallback);
  return { size: at(value?.size, 4, 8192, 70), x: at(value?.x, -8192, 8192, 0), y: at(value?.y, -8192, 8192, 0), feet: Math.round(at(value?.feet, 1, 100000, 5)) };
}
/** Lo que se guarda de una ficha, además de a qué mapa pertenece. */
export const tokenFields = (token: Omit<Token, 'id'>) => ({
  name: token.name.trim().slice(0, 40) || '?', ...place(token), size: token.size, color: readColor(token.color, '#5a5048'), hidden: !!token.hidden, locked: !!token.locked,
  darkvision: whole(token.darkvision, 1000), light: token.light ? readGlow(token.light) : null, userId: token.userId ?? '', characterId: token.characterId ?? '',
  combatantId: token.combatantId ?? '', moved: token.moved ? readMoved(token.moved) : null, base: token.base ? readBase(token.base) : null
});
export const readMoved = (value: any): NonNullable<Token['moved']> => ({ turn: String(value?.turn ?? '').slice(0, 200), feet: whole(value?.feet, 100000), ...place({ x: finite(value?.x) ? value.x : 0, y: finite(value?.y) ? value.y : 0 }) });
const readBase = (value: any): NonNullable<Token['base']> => ({ size: Object.hasOwn(SIZES, value?.size) ? value.size : 'medium', darkvision: whole(value?.darkvision, 1000), form: String(value?.form ?? '').slice(0, 200) });
/** Con centésimas alcanza, y así volver al mismo casillero da el mismo número. */
export const place = ({ x, y }: Pick<Token, 'x' | 'y'>) => ({ x: at(x), y: at(y) });
const at = (value: number) => Math.min(3000, Math.max(-100, Math.round(value * 100) / 100));
export function readToken(id: string, value: any): Token {
  const size: Size = Object.hasOwn(SIZES, value?.size) ? value.size : 'medium';
  const text = (entry: unknown, most: number) => (typeof entry === 'string' ? entry.slice(0, most) : '');
  return {
    id, name: text(value?.name, 40).trim() || '?', ...place({ x: finite(value?.x) ? value.x : 0.5, y: finite(value?.y) ? value.y : 0.5 }), size, color: readColor(value?.color, '#5a5048'),
    darkvision: whole(value?.darkvision, 1000), ...(value?.hidden === true ? { hidden: true } : {}), ...(value?.locked === true ? { locked: true } : {}),
    ...(value?.light ? { light: readGlow(value.light) } : {}), ...(value?.userId ? { userId: text(value.userId, 128) } : {}), ...(value?.characterId ? { characterId: text(value.characterId, 200) } : {}),
    ...(value?.combatantId ? { combatantId: text(value.combatantId, 200) } : {}), ...(value?.moved ? { moved: readMoved(value.moved) } : {}), ...(value?.base ? { base: readBase(value.base) } : {})
  };
}

// ----- Cambios y deshacer -----

/** Lo que cambió, y solo eso. Deshacer una pared no devuelve a su lugar la ficha que alguien movió mientras tanto. */
export interface Change {
  grid?: Grid; ambient?: Ambient; walls?: Wall[]; lights?: Light[];
  /** Una ficha nueva va entera; una que ya estaba, con lo que cambió; null es que se sacó. */
  tokens?: Record<string, Partial<Token> | null>;
}
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
export function changeOf(before: Scene, after: Scene): Change | null {
  const change: Change = {};
  if (!same(before.grid, after.grid)) change.grid = after.grid;
  if (before.ambient !== after.ambient) change.ambient = after.ambient;
  if (before.walls !== after.walls && encodeWalls(before.walls) !== encodeWalls(after.walls)) change.walls = after.walls;
  if (!same(before.lights, after.lights)) change.lights = after.lights;
  if (before.tokens !== after.tokens) {
    const tokens: NonNullable<Change['tokens']> = {};
    const had = new Map(before.tokens.map((token) => [token.id, token])), has = new Set(after.tokens.map(({ id }) => id));
    for (const { id } of before.tokens) if (!has.has(id)) tokens[id] = null;
    for (const token of after.tokens) {
      const old = had.get(token.id);
      if (!old) { tokens[token.id] = token; continue; }
      const keys = (Object.keys({ ...old, ...token }) as (keyof Token)[]).filter((key) => !same(old[key], token[key]));
      if (keys.length) tokens[token.id] = Object.fromEntries(keys.map((key) => [key, token[key]]));
    }
    if (Object.keys(tokens).length) change.tokens = tokens;
  }
  return Object.keys(change).length ? change : null;
}
export function applyChange(scene: Scene, { tokens, ...rest }: Change): Scene {
  if (!tokens) return { ...scene, ...rest };
  const known = new Set(scene.tokens.map(({ id }) => id));
  return { ...scene, ...rest, tokens: [
    ...scene.tokens.flatMap((token) => (tokens[token.id] === null ? [] : [tokens[token.id] ? { ...token, ...tokens[token.id] } : token])),
    // Una ficha que otra persona ya sacó no vuelve a medias.
    ...Object.entries(tokens).flatMap(([id, token]) => (token && !known.has(id) && token.name && token.size ? [token as Token] : []))
  ] };
}
