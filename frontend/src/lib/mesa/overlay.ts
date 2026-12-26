import { areaHandle, areaOutline, cellKey, type Area, type Pace, type Step } from './measure';
import { feetToMap, SIZES, toMap, type Grid, type Point, type Token } from './scene';

/** Las medidas que se dibujan encima del mapa, ya calculadas. Todo en casilleros. */
export interface Overlay {
  reach: { x: number; y: number; pace: Pace }[];
  hard: Point[];
  ruler: { points: Point[]; texts: string[] } | null;
  route: { token: Token; steps: Step[]; start: Point; paces: Pace[]; stops: Point[]; texts: string[]; /** El primer paso que corta una pared, o -1. */ block: number } | null;
  areas: { area: Area; cells: Point[]; behind: ReadonlySet<string>; /** La que se está acomodando. */ active: boolean }[];
}
type Label = (text: string, x: number, y: number, size: number) => void;
type Ctx = CanvasRenderingContext2D;

const PACE: Record<Pace, string> = { walk: '#7be38f', dash: '#ffd166', beyond: '#ff7a6b' };
/** Cuánto más allá de la punta queda la manija para girar, en puntos de la pantalla. */
export const HANDLE = 24;
export function handleAt(area: Area, grid: Grid, zoom: number): Point {
  const tip = toMap(grid, areaHandle(area, grid)), turn = (area.angle * Math.PI) / 180;
  return { x: tip.x + (Math.cos(turn) * HANDLE) / zoom, y: tip.y + (Math.sin(turn) * HANDLE) / zoom };
}

function line(ctx: Ctx, grid: Grid, points: Point[], color: string, zoom: number) {
  if (points.length < 2) return;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [width, paint] of [[7, 'rgba(16,10,6,.85)'], [3, color]] as const) {
    ctx.beginPath();
    for (const point of points) { const { x, y } = toMap(grid, point); ctx.lineTo(x, y); }
    ctx.lineWidth = width / zoom; ctx.strokeStyle = paint; ctx.stroke();
  }
}
function dot(ctx: Ctx, grid: Grid, point: Point, color: string, zoom: number, r = 5) {
  const { x, y } = toMap(grid, point);
  ctx.beginPath(); ctx.arc(x, y, r / zoom, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 2 / zoom; ctx.strokeStyle = 'rgba(16,10,6,.9)'; ctx.stroke();
}

/** Lo que va debajo de las fichas: pisos y zonas. */
export function drawBelow(ctx: Ctx, grid: Grid, { reach, hard, areas }: Overlay, zoom: number) {
  const { size } = grid, thin = 1 / zoom;
  const box = (cell: Point, inset = 0) => ctx.rect(grid.x + cell.x * size + inset, grid.y + cell.y * size + inset, size - inset * 2, size - inset * 2);
  for (const pace of ['walk', 'dash'] as const) {
    ctx.beginPath();
    for (const cell of reach) if (cell.pace === pace) box(cell, size * 0.06);
    ctx.fillStyle = pace === 'walk' ? 'rgba(80,220,120,.30)' : 'rgba(255,205,80,.24)';
    ctx.fill();
  }
  if (hard.length) {
    // Rayas cruzadas: se tiene que distinguir sin depender del color.
    ctx.beginPath();
    for (const cell of hard) {
      const x = grid.x + cell.x * size, y = grid.y + cell.y * size;
      for (const at of [0.25, 0.5, 0.75]) { ctx.moveTo(x + size * (at - 0.12), y + size * 0.65); ctx.lineTo(x + size * at, y + size * 0.35); ctx.lineTo(x + size * (at + 0.12), y + size * 0.65); }
    }
    for (const [width, color] of [[4, 'rgba(16,10,6,.8)'], [2, '#ffb38a']] as const) { ctx.lineWidth = width * thin; ctx.strokeStyle = color; ctx.stroke(); }
  }
  for (const { area, cells, behind, active } of areas) {
    const open = cells.filter(({ x, y }) => !behind.has(cellKey(x, y))), shut = cells.filter(({ x, y }) => behind.has(cellKey(x, y)));
    ctx.beginPath(); for (const cell of open) box(cell, thin);
    ctx.fillStyle = active ? 'rgba(255,214,90,.34)' : 'rgba(255,110,70,.34)'; ctx.fill();
    if (shut.length) {
      // Detrás de una pared: solo rayado, para que la mesa decida.
      ctx.beginPath();
      for (const { x, y } of shut) { const left = grid.x + x * size, top = grid.y + y * size; ctx.moveTo(left, top + size); ctx.lineTo(left + size, top); ctx.moveTo(left, top + size / 2); ctx.lineTo(left + size / 2, top); ctx.moveTo(left + size / 2, top + size); ctx.lineTo(left + size, top + size / 2); }
      ctx.lineWidth = 1.5 * thin; ctx.strokeStyle = active ? 'rgba(255,224,138,.75)' : 'rgba(255,150,120,.75)'; ctx.stroke();
    }
    const outline = areaOutline(area, grid), origin = toMap(grid, area);
    ctx.beginPath();
    if (outline) { for (const point of outline) { const { x, y } = toMap(grid, point); ctx.lineTo(x, y); } ctx.closePath(); }
    else ctx.arc(origin.x, origin.y, feetToMap(grid, area.size), 0, Math.PI * 2);
    for (const [width, color] of [[5, 'rgba(16,10,6,.75)'], [2.5, active ? '#ffe08a' : '#ff9b7a']] as const) { ctx.lineWidth = width * thin; ctx.strokeStyle = color; ctx.stroke(); }
  }
}

/** Lo que va encima de todo: líneas y números. */
export function drawAbove(ctx: Ctx, grid: Grid, { ruler, route, areas }: Overlay, zoom: number, label: Label) {
  const say = (text: string, point: Point, size = 16) => { const { x, y } = toMap(grid, point); label(text, x, y - 22 / zoom, size); };
  for (const { area, active } of areas) {
    if (area.label) say(area.label, area, 14);
    if (!active) continue;
    dot(ctx, grid, area, '#ffe08a', zoom);
    if (area.shape === 'circle') continue;
    const at = handleAt(area, grid, zoom);
    ctx.beginPath(); ctx.arc(at.x, at.y, 9 / zoom, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3 / zoom; ctx.strokeStyle = '#1d120a'; ctx.stroke();
  }
  if (ruler) {
    line(ctx, grid, ruler.points, '#fff', zoom);
    ruler.points.forEach((point) => dot(ctx, grid, point, '#fff', zoom));
    ruler.texts.forEach((text, i) => { if (i) say(text, ruler.points[i], i === ruler.texts.length - 1 ? 18 : 14); });
  }
  if (route) {
    const { steps, start, paces, stops, texts, block, token } = route;
    // Un tramo por color, desde el final del anterior.
    for (let i = 0; i < steps.length; ) {
      let end = i;
      while (end + 1 < steps.length && paces[end + 1] === paces[i]) end++;
      line(ctx, grid, [i ? steps[i - 1] : start, ...steps.slice(i, end + 1)], PACE[paces[i]], zoom);
      i = end + 1;
    }
    const last = steps.at(-1);
    if (last) {
      const at = toMap(grid, last), side = Math.max(1, SIZES[token.size]) * grid.size;
      ctx.setLineDash([6 / zoom, 5 / zoom]);
      ctx.lineWidth = 2.5 / zoom; ctx.strokeStyle = PACE[paces[paces.length - 1]];
      ctx.strokeRect(at.x - side / 2, at.y - side / 2, side, side);
      ctx.setLineDash([]);
    }
    stops.forEach((point, i) => dot(ctx, grid, point, '#fff', zoom, i ? 5 : 3));
    if (block >= 0) {
      const a = toMap(grid, block ? steps[block - 1] : start), b = toMap(grid, steps[block]), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, r = 8 / zoom;
      ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
      for (const [width, color] of [[8, 'rgba(16,10,6,.9)'], [4, '#ff7a6b']] as const) { ctx.lineWidth = width / zoom; ctx.strokeStyle = color; ctx.stroke(); }
    }
    texts.forEach((text, i) => { if (i && text) say(text, stops[i], i === texts.length - 1 ? 18 : 14); });
  }
}
