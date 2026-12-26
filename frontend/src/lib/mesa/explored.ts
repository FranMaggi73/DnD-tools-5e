import { feetToMap, toMap, type Scene, type Token } from './scene';
import { ambientLevel, sources, wholeMap, type Sight } from './vision';

/** Lado mayor de la cuadrícula de lo explorado: a lo sumo 256 × 256 marcas de un bit, 8 KB. */
const MOST = 256;

/** Zonas ya vistas. Es una cuadrícula propia, pareja sobre el mapa: no depende de la grilla de juego, que se puede corregir. */
export class Explored {
  readonly cols: number;
  readonly rows: number;
  readonly unit: number;
  /** 1 donde ya se vio. */
  cells: Uint8Array;
  /** Cambia cada vez que se suma algo. */
  version = 0;
  #light: Uint8Array;
  #lightKey = '';
  constructor(readonly width: number, readonly height: number, saved?: Uint8Array) {
    this.unit = Math.max(width, height) / MOST;
    this.cols = Math.ceil(width / this.unit - 1e-9);
    this.rows = Math.ceil(height / this.unit - 1e-9);
    this.cells = new Uint8Array(this.cols * this.rows);
    this.#light = new Uint8Array(this.cells.length);
    if (saved?.length === Math.ceil(this.cells.length / 8)) this.cells.forEach((_, i) => { this.cells[i] = (saved[i >> 3] >> (i & 7)) & 1; });
  }
  /** Un bit por marca: así se guarda. */
  pack(): Uint8Array {
    const out = new Uint8Array(Math.ceil(this.cells.length / 8));
    this.cells.forEach((seen, i) => { if (seen) out[i >> 3] |= 1 << (i & 7); });
    return out;
  }
  has(x: number, y: number) {
    const col = Math.floor(x / this.unit), row = Math.floor(y / this.unit);
    return col >= 0 && row >= 0 && col < this.cols && row < this.rows && this.cells[row * this.cols + col] === 1;
  }
  clear() { this.cells.fill(0); this.version++; }
  copy() { return this.cells.slice(); }
  restore(cells: Uint8Array) { this.cells = cells.slice(); this.version++; }
  /** Suma lo que ven estas fichas ahora. Devuelve si había algo nuevo. */
  add(scene: Scene, sight: Sight, eyes: Token[]): boolean {
    sight.update(scene.walls);
    const lights = sources(scene, false);
    const key = JSON.stringify([sight.version, scene.ambient, lights]);
    if (key !== this.#lightKey) {
      this.#lightKey = key;
      this.#light.fill(ambientLevel(scene) ? 1 : 0);
      if (!ambientLevel(scene)) for (const light of lights) {
        this.#fill(sight.from(light, light.reach), light.x, light.y, light.reach, (from, to) => this.#light.fill(1, from, to));
      }
    }
    let news = false;
    for (const eye of eyes) {
      const at = toMap(scene.grid, eye), far = wholeMap(scene);
      const mark = (lit: boolean) => (from: number, to: number) => {
        for (let i = from; i < to; i++) if (!this.cells[i] && (!lit || this.#light[i])) { this.cells[i] = 1; news = true; }
      };
      this.#fill(sight.from(at, far), at.x, at.y, Infinity, mark(true));
      if (eye.darkvision) this.#fill(sight.from(at, far), at.x, at.y, feetToMap(scene.grid, eye.darkvision), mark(false));
    }
    if (news) this.version++;
    return news;
  }
  /** Recorre por renglones las marcas cuyo centro cae dentro del polígono y del círculo. */
  #fill(shape: Float64Array, cx: number, cy: number, radius: number, visit: (from: number, to: number) => void) {
    const { unit, cols, rows } = this;
    const top = Math.max(0, Math.ceil((cy - radius) / unit - 0.5)), bottom = Math.min(rows - 1, Math.floor((cy + radius) / unit - 0.5));
    if (bottom < top) return;
    const hits: number[][] = Array.from({ length: bottom - top + 1 }, () => []);
    for (let i = 0, j = shape.length - 2; i < shape.length; j = i, i += 2) {
      let x1 = shape[j], y1 = shape[j + 1], x2 = shape[i], y2 = shape[i + 1];
      if (y1 > y2) [x1, y1, x2, y2] = [x2, y2, x1, y1];
      const first = Math.max(top, Math.ceil(y1 / unit - 0.5)), last = Math.min(bottom, Math.ceil(y2 / unit - 0.5) - 1);
      for (let row = first; row <= last; row++) hits[row - top].push(x1 + (((row + 0.5) * unit - y1) * (x2 - x1)) / (y2 - y1));
    }
    hits.forEach((line, index) => {
      const row = top + index;
      const half = radius === Infinity ? Infinity : Math.sqrt(Math.max(0, radius ** 2 - ((row + 0.5) * unit - cy) ** 2));
      line.sort((a, b) => a - b);
      for (let i = 0; i + 1 < line.length; i += 2) {
        const from = Math.max(0, Math.ceil(Math.max(line[i], cx - half) / unit - 0.5));
        const to = Math.min(cols, Math.ceil(Math.min(line[i + 1], cx + half) / unit - 0.5));
        if (to > from) visit(row * cols + from, row * cols + to);
      }
    });
  }
}
