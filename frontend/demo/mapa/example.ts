import type { Light, Scene, Token, Wall } from '../../src/lib/mesa/scene';

/** Un mapa propio, dibujado acá mismo: no usa imágenes de nadie. Las paredes salen del mismo plano que el dibujo. */
const COLS = 34, ROWS = 22, CELL = 64;
const at = (x: number, y: number) => y * COLS + x;
export function seeded(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}

const floor = new Set<number>();
const carve = (x: number, y: number, w: number, h: number) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) floor.add(at(i, j)); };
carve(2, 2, 8, 7); // Entrada
carve(10, 5, 3, 1);
carve(13, 2, 12, 11); // Sala de columnas
for (const x of [15, 22]) for (const y of [4, 7, 10]) floor.delete(at(x, y));
carve(25, 5, 3, 1);
carve(28, 2, 4, 6); // Cripta
carve(5, 9, 1, 5);
carve(2, 14, 9, 6); // Depósito
carve(11, 17, 4, 1);
carve(14, 15, 1, 3);
carve(14, 15, 4, 1);
carve(18, 15, 8, 5); // Taller
carve(20, 13, 1, 2);
carve(30, 8, 1, 3);
carve(28, 11, 4, 8); // Cámara secreta
carve(26, 17, 2, 1);

const doors: Wall[] = [
  { id: 'puerta-entrada', x1: 11.5, y1: 5, x2: 11.5, y2: 6, kind: 'door' },
  { id: 'puerta-cripta', x1: 26.5, y1: 5, x2: 26.5, y2: 6, kind: 'door' },
  { id: 'puerta-deposito', x1: 5, y1: 11.5, x2: 6, y2: 11.5, kind: 'door' },
  { id: 'puerta-taller', x1: 20, y1: 13.5, x2: 21, y2: 13.5, kind: 'door', open: true },
  { id: 'secreta-cripta', x1: 30, y1: 9.5, x2: 31, y2: 9.5, kind: 'secret' },
  { id: 'secreta-taller', x1: 27, y1: 17, x2: 27, y2: 18, kind: 'secret' }
];

/** Una pared en cada borde entre piso y roca, uniendo las que siguen derecho. */
function walls(): Wall[] {
  const out: Wall[] = [];
  const isFloor = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS && floor.has(at(x, y));
  const run = (lines: number, length: number, edge: (line: number, i: number) => boolean, make: (line: number, from: number, to: number) => Omit<Wall, 'id' | 'kind'>) => {
    for (let line = 0; line <= lines; line++) for (let i = 0, from = -1; i <= length; i++) {
      const here = i < length && edge(line, i);
      if (here && from < 0) from = i;
      if (!here && from >= 0) { out.push({ id: `pared-${out.length}`, kind: 'wall', ...make(line, from, i) }); from = -1; }
    }
  };
  run(ROWS, COLS, (y, x) => isFloor(x, y) !== isFloor(x, y - 1), (y, from, to) => ({ x1: from, y1: y, x2: to, y2: y }));
  run(COLS, ROWS, (x, y) => isFloor(x, y) !== isFloor(x - 1, y), (x, from, to) => ({ x1: x, y1: from, x2: x, y2: to }));
  return out;
}

const lights: Light[] = [
  { id: 'antorcha', x: 3.5, y: 3.5, bright: 20, dim: 20, color: '#ffcf8a' },
  { id: 'brasero-1', x: 18.5, y: 4.5, bright: 15, dim: 15, color: '#ffb870' },
  { id: 'brasero-2', x: 19.5, y: 10.5, bright: 15, dim: 15, color: '#ffb870' },
  { id: 'cripta', x: 30, y: 3.5, bright: 5, dim: 15, color: '#9fd0ff' },
  { id: 'taller', x: 24, y: 16.5, bright: 10, dim: 10, color: '#ffd9a0' },
  { id: 'camara', x: 30, y: 15, bright: 10, dim: 15, color: '#d0a0ff' }
];
const tokens: Token[] = [
  { id: 'lyra', name: 'Lyra', x: 4.5, y: 5.5, size: 'medium', color: '#1f6f8b', darkvision: 60 },
  { id: 'bruna', name: 'Bruna', x: 6.5, y: 6.5, size: 'medium', color: '#9a5b13', darkvision: 0, light: { bright: 20, dim: 20, color: '#ffc880' } },
  { id: 'ogro', name: 'Ogro', x: 19, y: 7, size: 'large', color: '#6b2320', darkvision: 60 },
  { id: 'lobo', name: 'Lobo', x: 23.5, y: 11.5, size: 'medium', color: '#5a5048', darkvision: 60 },
  { id: 'rata', name: 'Rata', x: 8.25, y: 16.25, size: 'tiny', color: '#4a3a30', darkvision: 30 },
  { id: 'oso', name: 'Oso gigante', x: 6.5, y: 17.5, size: 'huge', color: '#5b3a1e', darkvision: 0 },
  { id: 'sombra', name: 'Sombra', x: 30.5, y: 6.5, size: 'medium', color: '#3a2a55', darkvision: 60, hidden: true }
];

export function exampleScene(): Scene {
  const scale = <T extends object>(item: T, keys: (keyof T)[]): T => ({ ...item, ...Object.fromEntries(keys.map((key) => [key, Number(item[key]) * CELL])) });
  return { width: COLS * CELL, height: ROWS * CELL, grid: { size: CELL, x: 0, y: 0, feet: 5 }, ambient: 'dark',
    walls: [...walls(), ...doors].map((wall) => scale(wall, ['x1', 'y1', 'x2', 'y2'])), lights: lights.map((light) => scale(light, ['x', 'y'])), tokens: tokens.map((token) => ({ ...token })) };
}

export function drawExample(): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width: COLS * CELL, height: ROWS * CELL });
  const ctx = canvas.getContext('2d')!;
  const random = seeded(7);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const px = x * CELL, py = y * CELL;
    if (!floor.has(at(x, y))) {
      ctx.fillStyle = `hsl(28 12% ${22 + random() * 4}%)`;
      ctx.fillRect(px, py, CELL, CELL);
      ctx.strokeStyle = 'rgba(0,0,0,.3)';
      for (let i = 0; i < 4; i++) { const sx = px + random() * CELL, sy = py + random() * CELL; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 12, sy + 12); ctx.stroke(); }
      continue;
    }
    ctx.fillStyle = '#5d5548';
    ctx.fillRect(px, py, CELL, CELL);
    // Cuatro losas por casillero, cada una de su tono.
    for (const [dx, dy, w, h] of [[0, 0, 40, 28], [40, 0, 24, 28], [0, 28, 26, 36], [26, 28, 38, 36]]) {
      ctx.fillStyle = `hsl(${36 + random() * 8} ${14 + random() * 8}% ${62 + random() * 10}%)`;
      ctx.beginPath();
      ctx.roundRect(px + dx + 1.5, py + dy + 1.5, w - 3, h - 3, 4);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(40,30,20,.16)';
    for (let i = 0; i < 26; i++) ctx.fillRect(px + random() * CELL, py + random() * CELL, 1 + random() * 3, 1 + random() * 3);
  }
  const rug = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color; ctx.fillRect(x * CELL + 8, y * CELL + 8, w * CELL - 16, h * CELL - 16);
    ctx.strokeStyle = '#e2c27a'; ctx.lineWidth = 4; ctx.strokeRect(x * CELL + 18, y * CELL + 18, w * CELL - 36, h * CELL - 36);
  };
  rug(17, 6, 4, 3, '#7c2f2b');
  rug(29, 13, 2, 4, '#46346b');
  const crate = (x: number, y: number) => {
    ctx.fillStyle = '#80582f'; ctx.fillRect(x * CELL + 8, y * CELL + 8, 48, 48);
    ctx.strokeStyle = '#4a2f16'; ctx.lineWidth = 4; ctx.strokeRect(x * CELL + 10, y * CELL + 10, 44, 44);
    ctx.beginPath(); ctx.moveTo(x * CELL + 10, y * CELL + 10); ctx.lineTo(x * CELL + 54, y * CELL + 54); ctx.stroke();
  };
  for (const [x, y] of [[2, 14], [3, 14], [2, 15], [10, 19], [9, 19], [25, 19], [18, 19], [2, 8]]) crate(x, y);
  // Sombra al pie de cada pared.
  ctx.lineCap = 'round';
  for (const [width, color] of [[16, 'rgba(20,12,6,.35)'], [7, '#1f1812']] as const) {
    ctx.lineWidth = width; ctx.strokeStyle = color; ctx.beginPath();
    for (const wall of walls()) { ctx.moveTo(wall.x1 * CELL, wall.y1 * CELL); ctx.lineTo(wall.x2 * CELL, wall.y2 * CELL); }
    ctx.stroke();
  }
  return canvas;
}

/** Para medir: 300 paredes, 12 luces y 20 fichas en un campo de columnas, con vistas largas en todas las direcciones. */
export function stressScene(): Scene {
  const random = seeded(3), cell = 50, cols = 40, rows = 30;
  const walls: Wall[] = [];
  const box = (x: number, y: number, w: number, h: number) => {
    const points = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    points.forEach(([x1, y1], i) => { const [x2, y2] = points[(i + 1) % 4]; walls.push({ id: `p${walls.length}`, kind: 'wall', x1: x1 * cell, y1: y1 * cell, x2: x2 * cell, y2: y2 * cell }); });
  };
  box(0, 0, cols, rows);
  for (let i = 0; i < 74; i++) box(2 + (i % 10) * 3.7 + random(), 2 + Math.floor(i / 10) * 3.3 + random(), 0.5 + random(), 0.5 + random());
  const place = () => ({ x: 1.5 + Math.floor(random() * (cols - 3)), y: 1.5 + Math.floor(random() * (rows - 3)) });
  return { width: cols * cell, height: rows * cell, grid: { size: cell, x: 0, y: 0, feet: 5 }, ambient: 'dark', walls,
    lights: Array.from({ length: 12 }, (_, i) => { const { x, y } = place(); return { id: `l${i}`, x: x * cell, y: y * cell, bright: 20, dim: 20, color: '#ffd9a0' }; }),
    tokens: Array.from({ length: 20 }, (_, i) => ({ id: `t${i}`, name: `Ficha ${i + 1}`, ...place(), size: i % 7 === 6 ? 'large' as const : 'medium' as const, color: i < 5 ? '#1f6f8b' : '#6b2320', darkvision: i % 2 ? 60 : 0 })) };
}
