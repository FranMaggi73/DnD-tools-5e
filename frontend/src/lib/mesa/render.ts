import { feetToMap, SIZES, toMap, type Grid, type Point, type Scene, type Token, type Wall } from './scene';
import { sources, wholeMap, type Sight } from './vision';
import { fromScreen, type Box, type Camera } from './camera';
import type { Explored } from './explored';
import { drawAbove, drawBelow, type Overlay } from './overlay';

/** Lo que se nota de una ficha durante el juego. Los textos ya vienen en el idioma de quien mira. */
export interface Badge {
  /** Cuánta vida le queda, de 0 a 1, si quien mira la conoce. */
  life?: number;
  /** Si no la conoce, lo que se nota a simple vista: 3 entera, 2 herida, 1 muy herida, 0 nada. */
  steps?: number;
  note?: string;
  concentration?: boolean;
  fallen?: 'down' | 'dead';
  turn?: boolean;
}
export interface Frame {
  scene: Scene;
  camera: Camera;
  image: CanvasImageSource | null;
  /** La vista de quien dirige: con las paredes, las luces y lo oculto. */
  master: boolean;
  /** Las fichas con las que se mira, o null si se ve todo. */
  eyes: Token[] | null;
  /** Las propias. */
  own: string[];
  /** Las que se dibujan. */
  tokens: Token[];
  /** Vida, estados y turno, por ficha. */
  badges?: Record<string, Badge>;
  /** Las marcadas como objetivo. */
  targets?: readonly string[];
  explored: Explored | null;
  selected: string;
  showGrid: boolean;
  /** Mientras se dibuja una pared. */
  draft?: Pick<Wall, 'x1' | 'y1' | 'x2' | 'y2' | 'kind'> | null;
  /** Una medida en curso, en medidas del mapa. */
  ruler?: { from: Point; to: Point; text: string } | null;
  /** Dónde va a quedar la ficha que se arrastra. */
  landing?: Token | null;
  /** Lo que se está midiendo y las áreas a la vista. */
  overlay?: Overlay | null;
  /** El cuadrado que se marca para ajustar la grilla. */
  box?: { from: Point; to: Point } | null;
}

// Grises con los que se multiplica el mapa. Lo tenue es la mitad justa: sumarle otra mitad da brillante,
// que es lo que hace la visión en la oscuridad.
const HALF = 'rgb(128,128,128)';
const EXPLORED = [46, 52, 74];
/** Para quien dirige lo oscuro no llega a negro: tiene que poder leer todo el mapa. */
const DM_FLOOR = 'rgb(74,78,100)';

const layer = () => {
  const canvas = document.createElement('canvas');
  return { canvas, ctx: canvas.getContext('2d')! };
};
/** Recuerda el dibujo de cada polígono, que es lo más caro de armar. */
const paths = new WeakMap<Float64Array, Path2D>();
function pathOf(shape: Float64Array) {
  let path = paths.get(shape);
  if (!path) {
    path = new Path2D();
    for (let i = 0; i < shape.length; i += 2) path.lineTo(shape[i], shape[i + 1]);
    path.closePath();
    paths.set(shape, path);
  }
  return path;
}
const tint = (color: string | undefined, share: number) => {
  const value = parseInt((color ?? '#ffffff').slice(1), 16);
  return `rgb(${[16, 8, 0].map((shift) => Math.round(((value >> shift) & 255) * share)).join()})`;
};

export class MapRenderer {
  #ctx: CanvasRenderingContext2D;
  // La luz, lo que ve una ficha y la suma de todas, a la mitad de tamaño: alcanza y cuesta la cuarta parte.
  #light = layer();
  #one = layer();
  #mask = layer();
  #memory = layer();
  #memoryOf: Explored | null = null;
  #memoryVersion = -1;
  #lightKey = '';

  constructor(readonly canvas: HTMLCanvasElement, readonly sight: Sight) { this.#ctx = canvas.getContext('2d', { alpha: false })!; }

  /** `view` es el tamaño en pantalla y `ratio`, los puntos reales por cada uno. */
  draw(frame: Frame, view: Box, ratio: number) {
    const { scene, camera } = frame;
    const ctx = this.#ctx;
    const width = Math.max(1, Math.round(view.width * ratio)), height = Math.max(1, Math.round(view.height * ratio));
    if (this.canvas.width !== width || this.canvas.height !== height) { this.canvas.width = width; this.canvas.height = height; }
    this.sight.update(scene.walls);
    const place = (target: CanvasRenderingContext2D, scale: number) => target.setTransform(camera.zoom * scale, 0, 0, camera.zoom * scale, -camera.x * camera.zoom * scale, -camera.y * camera.zoom * scale);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0c0a09';
    ctx.fillRect(0, 0, width, height);
    place(ctx, ratio);
    if (frame.image) ctx.drawImage(frame.image, 0, 0, scene.width, scene.height);
    else { ctx.fillStyle = '#cdbf9d'; ctx.fillRect(0, 0, scene.width, scene.height); }
    if (frame.showGrid) this.#grid(scene, camera, view);

    const mask = this.#shade(frame, view, place);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(mask, 0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';

    place(ctx, ratio);
    this.#walls(frame);
    if (frame.master) this.#lamps(frame);
    if (frame.overlay) drawBelow(ctx, scene.grid, frame.overlay, camera.zoom);
    if (frame.landing) this.#landing(scene.grid, frame.landing, camera.zoom);
    for (const token of frame.tokens) this.#token(scene.grid, token, frame);
    for (const token of frame.tokens) this.#name(scene.grid, token, frame, ratio);
    if (frame.overlay) drawAbove(ctx, scene.grid, frame.overlay, camera.zoom, (text, x, y, size) => { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; this.#label(text, x, y, size, ratio); });
    if (frame.ruler) this.#ruler(frame.ruler, camera.zoom);
    if (frame.box) {
      const { from, to } = frame.box;
      ctx.strokeStyle = '#ffe08a'; ctx.fillStyle = 'rgba(255,224,138,.2)'; ctx.lineWidth = 2 / camera.zoom;
      ctx.fillRect(from.x, from.y, to.x - from.x, to.y - from.y);
      ctx.strokeRect(from.x, from.y, to.x - from.x, to.y - from.y);
    }
  }

  #shade(frame: Frame, view: Box, place: (ctx: CanvasRenderingContext2D, scale: number) => void): HTMLCanvasElement {
    const { scene, camera, eyes, explored, master } = frame;
    const width = Math.ceil(view.width / 2), height = Math.ceil(view.height / 2);
    for (const { canvas } of [this.#light, this.#one, this.#mask]) if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width; canvas.height = height;
      this.#lightKey = '';
    }
    const lights = sources(scene, master);
    const flood = (ctx: CanvasRenderingContext2D, color: string) => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = color; ctx.fillRect(0, 0, width, height); };

    const key = JSON.stringify([this.sight.version, camera, scene.ambient, lights]);
    if (key !== this.#lightKey) {
      this.#lightKey = key;
      const ctx = this.#light.ctx;
      flood(ctx, scene.ambient === 'day' ? '#fff' : scene.ambient === 'dim' ? HALF : '#000');
      if (scene.ambient !== 'day') {
        ctx.globalCompositeOperation = 'lighten';
        place(ctx, 0.5);
        const seen = { ...fromScreen(camera, { x: 0, y: 0 }), right: camera.x + view.width / camera.zoom, bottom: camera.y + view.height / camera.zoom };
        for (const light of lights) {
          const { x, y, bright, reach, color } = light;
          if (x + reach < seen.x || y + reach < seen.y || x - reach > seen.right || y - reach > seen.bottom) continue;
          const glow = ctx.createRadialGradient(x, y, 0, x, y, reach);
          const edge = bright / reach;
          // Un escalón apenas suavizado: se tiene que notar hasta dónde llega cada una.
          if (edge > 0) { glow.addColorStop(0, tint(color, 1)); glow.addColorStop(Math.max(0, edge - 0.04), tint(color, 0.94)); }
          if (edge < 1) { glow.addColorStop(edge, tint(color, 0.56)); glow.addColorStop(0.96, tint(color, 0.46)); }
          glow.addColorStop(1, '#000');
          ctx.fillStyle = glow;
          ctx.fill(pathOf(this.sight.from(light, reach)));
        }
      }
    }
    const { canvas, ctx } = this.#mask;
    if (!eyes) {
      flood(ctx, DM_FLOOR);
      ctx.globalCompositeOperation = 'lighten';
      ctx.drawImage(this.#light.canvas, 0, 0);
      return canvas;
    }
    flood(ctx, '#000');
    for (const eye of eyes) {
      const at = toMap(scene.grid, eye);
      const shape = pathOf(this.sight.from(at, wholeMap(scene)));
      const one = this.#one.ctx;
      flood(one, '#000');
      one.save();
      place(one, 0.5);
      one.clip(shape);
      one.setTransform(1, 0, 0, 1, 0, 0);
      one.drawImage(this.#light.canvas, 0, 0);
      if (eye.darkvision) {
        place(one, 0.5);
        one.globalCompositeOperation = 'lighter';
        one.fillStyle = HALF;
        one.beginPath();
        one.arc(at.x, at.y, feetToMap(scene.grid, eye.darkvision), 0, Math.PI * 2);
        one.fill();
      }
      one.restore();
      ctx.globalCompositeOperation = 'lighten';
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.#one.canvas, 0, 0);
    }
    if (explored) {
      this.#remember(explored);
      ctx.globalCompositeOperation = 'lighten';
      place(ctx, 0.5);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.#memory.canvas, 0, 0, explored.cols * explored.unit, explored.rows * explored.unit);
    }
    return canvas;
  }

  #remember(explored: Explored) {
    if (explored === this.#memoryOf && explored.version === this.#memoryVersion) return;
    this.#memoryOf = explored;
    this.#memoryVersion = explored.version;
    const { canvas, ctx } = this.#memory;
    if (canvas.width !== explored.cols || canvas.height !== explored.rows) { canvas.width = explored.cols; canvas.height = explored.rows; }
    const pixels = ctx.createImageData(explored.cols, explored.rows);
    const colors = new Uint32Array(pixels.data.buffer);
    const [r, g, b] = EXPLORED;
    const seen = (255 << 24) | (b << 16) | (g << 8) | r, black = 255 << 24;
    for (let i = 0; i < colors.length; i++) colors[i] = explored.cells[i] ? seen : black;
    ctx.putImageData(pixels, 0, 0);
  }

  #grid({ grid, width, height }: Scene, camera: Camera, view: Box) {
    if (grid.size * camera.zoom < 6) return; // Tan lejos sería una mancha.
    const ctx = this.#ctx;
    const left = Math.max(0, camera.x), top = Math.max(0, camera.y);
    const right = Math.min(width, camera.x + view.width / camera.zoom), bottom = Math.min(height, camera.y + view.height / camera.zoom);
    ctx.beginPath();
    for (let x = grid.x + Math.ceil((left - grid.x) / grid.size) * grid.size; x <= right; x += grid.size) { ctx.moveTo(x, top); ctx.lineTo(x, bottom); }
    for (let y = grid.y + Math.ceil((top - grid.y) / grid.size) * grid.size; y <= bottom; y += grid.size) { ctx.moveTo(left, y); ctx.lineTo(right, y); }
    ctx.strokeStyle = 'rgba(20,12,6,.38)';
    ctx.lineWidth = 1 / camera.zoom;
    ctx.stroke();
  }

  #walls({ scene, master, selected, draft, camera }: Frame) {
    const ctx = this.#ctx, thin = 1 / camera.zoom;
    ctx.lineCap = 'round';
    const line = ({ x1, y1, x2, y2 }: Pick<Wall, 'x1' | 'y1' | 'x2' | 'y2'>, color: string, width: number, dash: number[] = []) => {
      ctx.setLineDash(dash.map((size) => size * thin));
      ctx.strokeStyle = color;
      ctx.lineWidth = width * thin;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.setLineDash([]);
    };
    const show = (wall: Pick<Wall, 'x1' | 'y1' | 'x2' | 'y2' | 'kind' | 'open'>, chosen: boolean) => {
      if (chosen) line(wall, '#fff', 11);
      if (wall.kind === 'wall') { line(wall, 'rgba(10,8,20,.8)', 5); line(wall, '#ffd166', 2.5); return; }
      const color = wall.kind === 'secret' ? '#d9a6ff' : '#ff9f5a';
      line(wall, 'rgba(10,8,20,.85)', 8);
      line(wall, color, wall.open ? 2.5 : 5, wall.open ? [5, 7] : []);
    };
    if (master) for (const wall of scene.walls) show(wall, wall.id === selected);
    else for (const wall of scene.walls) {
      // El jugador ve las puertas que ya conoce. La secreta cerrada es una pared más: no se marca.
      if (wall.kind === 'wall' || (wall.kind === 'secret' && !wall.open) || !this.knows?.(wall)) continue;
      line(wall, 'rgba(20,10,4,.9)', 7);
      line(wall, '#c98b52', wall.open ? 2 : 4, wall.open ? [4, 6] : []);
    }
    if (draft) show(draft, false);
  }
  /** Si quien mira ya vio esta puerta. Lo da la pantalla, que sabe qué zonas se exploraron. */
  knows: ((wall: Wall) => boolean) | null = null;

  #lamps({ scene, selected, camera }: Frame) {
    const ctx = this.#ctx, r = 8 / camera.zoom;
    for (const light of scene.lights) {
      ctx.beginPath();
      ctx.arc(light.x, light.y, r, 0, Math.PI * 2);
      ctx.fillStyle = light.off ? '#4b4640' : light.color ?? '#fff';
      ctx.fill();
      ctx.lineWidth = (light.id === selected ? 4 : 2) / camera.zoom;
      ctx.strokeStyle = light.id === selected ? '#fff' : '#1d120a';
      ctx.stroke();
      if (light.id !== selected) continue;
      ctx.lineWidth = 1.5 / camera.zoom;
      ctx.setLineDash([6 / camera.zoom, 5 / camera.zoom]);
      for (const feet of [light.bright, light.bright + light.dim]) { ctx.beginPath(); ctx.arc(light.x, light.y, feetToMap(scene.grid, feet), 0, Math.PI * 2); ctx.stroke(); }
      ctx.setLineDash([]);
    }
  }

  #landing(grid: Grid, token: Token, zoom: number) {
    const ctx = this.#ctx, at = toMap(grid, token), side = SIZES[token.size] * grid.size;
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2 / zoom;
    ctx.fillRect(at.x - side / 2, at.y - side / 2, side, side);
    ctx.strokeRect(at.x - side / 2, at.y - side / 2, side, side);
  }

  #token(grid: Grid, token: Token, { own: mine, selected, camera, badges, targets }: Frame) {
    const ctx = this.#ctx, at = toMap(grid, token), r = (SIZES[token.size] * grid.size) / 2 * 0.88;
    const own = mine.includes(token.id), badge = badges?.[token.id];
    if (badge?.turn) this.#turn(at, r, camera.zoom);
    ctx.globalAlpha = token.hidden ? 0.5 : 1;
    ctx.beginPath();
    ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
    ctx.fillStyle = token.color;
    ctx.fill();
    ctx.lineWidth = Math.max(r * 0.12, 1.5 / camera.zoom);
    ctx.strokeStyle = own ? '#ffe08a' : '#f8efd8';
    if (token.hidden) ctx.setLineDash([r * 0.3, r * 0.2]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (token.id === selected) {
      ctx.beginPath();
      ctx.arc(at.x, at.y, r + 4 / camera.zoom, 0, Math.PI * 2);
      ctx.lineWidth = 3 / camera.zoom;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Las letras se dibujan en puntos reales: escaladas con el mapa salen torcidas.
    if (r * camera.zoom > 8) {
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${r * 0.85}px "Alegreya Sans", sans-serif`;
      ctx.fillText([...token.name].slice(0, 2).join(''), at.x, at.y + r * 0.05);
    }
    if (badge) this.#badge(at, r, badge, camera.zoom);
    if (targets?.includes(token.id)) this.#target(at, r, camera.zoom);
    ctx.globalAlpha = 1;
  }
  /** Los nombres van encima de todas las fichas: si no, la de al lado los tapa. */
  #name(grid: Grid, token: Token, { camera, badges }: Frame, ratio: number) {
    const ctx = this.#ctx, at = toMap(grid, token), r = (SIZES[token.size] * grid.size) / 2 * 0.88, badge = badges?.[token.id];
    ctx.globalAlpha = token.hidden ? 0.5 : 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (r * camera.zoom > 14) {
      this.#label(token.name, at.x, at.y + r + 10 / camera.zoom, 13, ratio);
      if (badge?.note) this.#label(badge.note, at.x, at.y + r + 24 / camera.zoom, 12, ratio, '#ffd98a');
    }
    ctx.globalAlpha = 1;
  }
  /** A quien le toca: un aro ancho y una punta que lo señala, para que no dependa solo del color. */
  #turn({ x, y }: Point, r: number, zoom: number) {
    const ctx = this.#ctx, gap = 6 / zoom, tip = 11 / zoom;
    for (const [width, color] of [[9, 'rgba(16,10,6,.85)'], [5, '#ffc53d']] as const) { ctx.beginPath(); ctx.arc(x, y, r + gap, 0, Math.PI * 2); ctx.lineWidth = width / zoom; ctx.strokeStyle = color; ctx.stroke(); }
    const top = y - r - gap - 5 / zoom;
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x - tip, top - tip * 1.3); ctx.lineTo(x + tip, top - tip * 1.3); ctx.closePath();
    ctx.lineJoin = 'round'; ctx.lineWidth = 4 / zoom; ctx.strokeStyle = 'rgba(16,10,6,.85)'; ctx.stroke();
    ctx.fillStyle = '#ffc53d'; ctx.fill();
  }
  #target({ x, y }: Point, r: number, zoom: number) {
    const ctx = this.#ctx, out = r + 7 / zoom;
    for (const [width, color] of [[7, 'rgba(16,10,6,.85)'], [3.5, '#ff6b57']] as const) {
      ctx.lineWidth = width / zoom; ctx.strokeStyle = color; ctx.beginPath();
      for (let i = 0; i < 4; i++) { const turn = (i * Math.PI) / 2 + Math.PI / 4; ctx.moveTo(x + Math.cos(turn - 0.45) * out, y + Math.sin(turn - 0.45) * out); ctx.arc(x, y, out, turn - 0.45, turn + 0.45); }
      ctx.stroke();
    }
  }
  #badge({ x, y }: Point, r: number, { life, steps, concentration, fallen }: Badge, zoom: number) {
    const ctx = this.#ctx;
    if (fallen) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(14,10,8,.62)'; ctx.fill();
      const d = r * 0.5;
      ctx.lineCap = 'round'; ctx.beginPath();
      ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d);
      // Muerto, tachado del todo; caído, una sola raya.
      if (fallen === 'dead') { ctx.moveTo(x + d, y - d); ctx.lineTo(x - d, y + d); }
      for (const [width, color] of [[0.28, 'rgba(16,10,6,.9)'], [0.15, '#ff8a78']] as const) { ctx.lineWidth = r * width; ctx.strokeStyle = color; ctx.stroke(); }
    }
    const share = life ?? (steps ?? 0) / 3;
    if (r * zoom > 9 && !fallen) {
      const width = r * 1.5, height = Math.max(r * 0.2, 4 / zoom), left = x - width / 2, top = y + r * 0.62, line = 1.5 / zoom;
      ctx.fillStyle = 'rgba(16,10,6,.92)'; ctx.fillRect(left - line, top - line, width + line * 2, height + line * 2);
      ctx.fillStyle = share > 0.5 ? '#6fd67c' : share > 0.25 ? '#ffc53d' : '#ff6b57';
      if (steps === undefined) ctx.fillRect(left, top, width * share, height);
      // Sin números, tres tramos: se nota cuánto le queda, no cuánto es.
      else for (let i = 0; i < steps; i++) ctx.fillRect(left + (i * width) / 3 + (i ? line / 2 : 0), top, width / 3 - line / 2, height);
    }
    if (concentration && r * zoom > 9) {
      const at = { x: x - r * 0.72, y: y - r * 0.72 }, size = Math.max(r * 0.3, 7 / zoom);
      ctx.beginPath(); ctx.arc(at.x, at.y, size, 0, Math.PI * 2); ctx.fillStyle = '#d9c4ff'; ctx.fill(); ctx.lineWidth = 2 / zoom; ctx.strokeStyle = '#1d120a'; ctx.stroke();
      ctx.fillStyle = '#1d120a'; ctx.font = `700 ${size * 1.5}px "Alegreya Sans", sans-serif`; ctx.fillText('C', at.x, at.y + size * 0.08);
    }
  }
  #label(text: string, x: number, y: number, size: number, ratio: number, color = '#fff') {
    const ctx = this.#ctx, before = ctx.getTransform();
    const { x: px, y: py } = before.transformPoint({ x, y });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = `700 ${size * ratio}px "Alegreya Sans", sans-serif`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5 * ratio;
    ctx.strokeStyle = 'rgba(16,10,6,.92)';
    ctx.strokeText(text, px, py);
    ctx.fillStyle = color;
    ctx.fillText(text, px, py);
    ctx.setTransform(before);
  }

  #ruler({ from, to, text }: NonNullable<Frame['ruler']>, zoom: number) {
    const ctx = this.#ctx;
    for (const [width, color] of [[6, 'rgba(16,10,6,.85)'], [2.5, '#fff']] as const) {
      ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y);
      ctx.lineWidth = width / zoom; ctx.strokeStyle = color; ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    this.#label(text, to.x, to.y - 34 / zoom, 17, ctx.getTransform().a / zoom);
  }
}
