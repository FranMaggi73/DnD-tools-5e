<script lang="ts" module>
  export type MapTool = 'select' | 'wall' | 'door' | 'secret' | 'light' | 'erase' | 'ruler' | 'grid';
  /** Los textos los pone la pantalla: el motor no sabe de idiomas. */
  export interface MapLabels { map: string; feet: (feet: number) => string }
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { distance, nearestOn, SIZES, snap, snapWall, toCell, toMap, type Diagonals, type Light, type Point, type Scene, type Token, type Wall } from './scene';
  import { blocked, bulk, Sight, slide, visibleTokens, type Known } from './vision';
  import { cutWalls, makeWall, openScene } from './stored';
  import { fit, fromScreen, keep, pinch, toScreen, zoomAt, type Camera } from './camera';
  import { MapRenderer, type Frame } from './render';
  import type { Explored } from './explored';

  interface Props {
    scene: Scene;
    image?: CanvasImageSource | null;
    /** Las fichas de quien juega. Sin esto, es la vista de quien dirige. */
    own?: string[] | null;
    explored?: Explored | null;
    /** Si quien juega ve solo lo que ven sus fichas. */
    fog?: boolean;
    /** Qué fichas se pueden mover. */
    movable?: (token: Token) => boolean;
    /** Cuántos casilleros abarca el cuadrado con el que se ajusta la grilla. */
    gridCells?: number;
    tool?: MapTool;
    selected?: string;
    snapping?: boolean;
    diagonals?: Diagonals;
    showGrid?: boolean;
    /** Lo que alumbra una luz nueva. */
    newLight?: Pick<Light, 'bright' | 'dim' | 'color'>;
    labels: MapLabels;
    /** Recién al soltar: es lo que se guardaría. */
    onChange: (scene: Scene) => void;
    onExplore?: () => void;
    /** Milisegundos de cálculo y dibujo de cada cuadro. */
    onFrame?: (ms: number) => void;
  }
  let { scene: given, image = null, own = null, explored = null, fog = true, movable = () => true, gridCells = 1, tool = 'select', selected = $bindable(''), snapping = true, diagonals = 'simple', showGrid = true,
    newLight = { bright: 20, dim: 20, color: '#ffd9a0' }, labels, onChange, onExplore, onFrame }: Props = $props();

  let scene = $derived(own && !fog ? openScene(given) : given);
  const sight = new Sight();
  let canvas = $state<HTMLCanvasElement>();
  let renderer: MapRenderer | null = null;
  let view = $state({ width: 0, height: 0 });
  let camera = $state.raw<Camera>({ x: 0, y: 0, zoom: 1 });
  /** Lo que se está arrastrando, ya corrido. El resto del mapa sigue recibiendo los cambios de los demás. */
  let moving = $state.raw<Token | null>(null);
  let shifting = $state.raw<Light | null>(null);
  let box = $state.raw<{ from: Point; to: Point } | null>(null);
  let draft = $state.raw<Omit<Wall, 'id'> | null>(null);
  let ruler = $state.raw<{ from: Point; to: Point; text: string } | null>(null);
  let landing = $state.raw<Token | null>(null);

  /** Pide otro dibujo por algo que no está en los datos. */
  let again = $state(0);

  type Gesture =
    | { kind: 'pan'; at: Point; moved: boolean }
    | { kind: 'token'; id: string; grab: Point; start: Token; /** Hasta dónde llega de verdad, contando lo que no vio. */ real: Point; moved: boolean }
    | { kind: 'light'; id: string; grab: Point; moved: boolean }
    | { kind: 'draw' | 'ruler' | 'grid'; from: Point }
    | { kind: 'tap'; at: Point };
  let gesture: Gesture | null = null;
  let space = false;
  const fingers = new Map<number, Point>();

  const swap = <T extends { id: string }>(list: T[], item: T | null) => (item ? list.map((entry) => (entry.id === item.id ? item : entry)) : list);
  // Quien juega ve lo nuevo recién al soltar: mientras arrastra, se mira desde donde la ficha está de verdad.
  let shown = $derived(own || (!moving && !shifting) ? scene : { ...scene, tokens: swap(scene.tokens, moving), lights: swap(scene.lights, shifting) });
  let eyes = $derived(own && fog ? scene.tokens.filter(({ id }) => own.includes(id)) : null);
  /** Lo que se tardó en calcular desde el último dibujo. */
  let work = 0;
  function timed<T>(task: () => T): T {
    const start = performance.now();
    try { return task(); } finally { work += performance.now() - start; }
  }
  let tokens = $derived.by(() => timed(() => {
    sight.update(shown.walls);
    if (!own) return shown.tokens;
    return eyes ? visibleTokens(scene, sight, eyes) : scene.tokens.filter(({ hidden }) => !hidden);
  }));
  let drawn = $derived(own ? swap(tokens, moving) : tokens);
  const known: Known = (x, y) => !explored || explored.has(x, y);

  // Lo explorado se anota hasta diez veces por segundo: mientras se ve, da igual, y en un celular se nota.
  let noted = 0, waiting: ReturnType<typeof setTimeout> | undefined;
  function explore() {
    clearTimeout(waiting);
    waiting = undefined;
    noted = performance.now();
    if (explored && eyes && timed(() => explored.add(scene, sight, eyes))) onExplore?.();
    again++;
  }
  $effect.pre(() => {
    void scene;
    if (!explored || !eyes) return;
    untrack(() => { if (performance.now() - noted > 100) explore(); else waiting ??= setTimeout(explore, 100); });
  });
  $effect(() => () => clearTimeout(waiting));

  let frame = 0;
  let picture: Frame | null = null;
  // Los nombres se vuelven a dibujar cuando llega la letra de la aplicación.
  document.fonts.ready.then(() => again++);
  $effect(() => {
    if (!canvas || !view.width) return;
    void again;
    if (!renderer) {
      renderer = new MapRenderer(canvas, sight);
      renderer.knows = (wall) => {
        const { scene: { grid }, explored, eyes } = picture!;
        if (!eyes) return true;
        // Un poco a cada lado: justo sobre la puerta no hay nada que ver.
        const x = (wall.x1 + wall.x2) / 2, y = (wall.y1 + wall.y2) / 2, share = (grid.size * 0.2) / (Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1) || 1);
        const dx = (wall.y1 - wall.y2) * share, dy = (wall.x2 - wall.x1) * share;
        return !!explored && (explored.has(x + dx, y + dy) || explored.has(x - dx, y - dy));
      };
    }
    picture = { scene: shown, camera, image, master: !own, eyes, own: own ?? [], tokens: drawn, explored, selected, showGrid, draft, ruler, landing, box };
    void view.height;
    // Si ya hay un dibujo pedido, ese mismo toma lo último: volver a pedirlo en cada cambio lo postergaría sin fin.
    frame ||= requestAnimationFrame(paint);
  });
  function paint() {
    frame = 0;
    if (!renderer || !picture) return;
    timed(() => renderer!.draw(picture!, view, Math.min(2, window.devicePixelRatio || 1)));
    onFrame?.(work);
    work = 0;
  }
  $effect(() => () => cancelAnimationFrame(frame));

  // Al cambiar de tamaño se conserva lo que se miraba; al cambiar de mapa se muestra entero.
  let fitted = '';
  $effect(() => {
    const map = `${scene.width}x${scene.height}`;
    if (!view.width || !view.height) return;
    untrack(() => { if (fitted === map) camera = keep(camera, scene, view); else if (own) toOwn(); else fitAll(); });
    fitted = map;
  });

  export function zoom(factor: number) { camera = zoomAt(camera, { x: view.width / 2, y: view.height / 2 }, factor, scene, view); }
  export function fitAll() { camera = fit(scene, view); }
  /** Lo bastante cerca como para tocar las fichas propias con el dedo. */
  export function toOwn() {
    fitAll();
    const mine = scene.tokens.filter(({ id }) => own?.includes(id)).map((token) => toMap(scene.grid, token));
    if (!mine.length) return;
    const zoom = Math.max(camera.zoom, 40 / scene.grid.size);
    const middle = (axis: 'x' | 'y', size: number) => (Math.min(...mine.map((at) => at[axis])) + Math.max(...mine.map((at) => at[axis]))) / 2 - size / zoom / 2;
    camera = keep({ zoom, x: middle('x', view.width), y: middle('y', view.height) }, scene, view);
  }
  /** El punto del mapa que está en el medio de la pantalla. */
  export const middle = () => fromScreen(camera, { x: view.width / 2, y: view.height / 2 });
  /** Dónde queda en la pantalla un punto del mapa. */
  export const locate = (point: Point) => toScreen(camera, point);
  export function focusMap() { canvas?.focus(); }

  const near = (pixels: number) => pixels / camera.zoom;
  const newId = () => Math.random().toString(36).slice(2, 10);
  const mine = (token: Token) => (!own || own.includes(token.id)) && movable(token);
  const local = (event: PointerEvent | WheelEvent): Point => { const box = canvas!.getBoundingClientRect(); return { x: event.clientX - box.left, y: event.clientY - box.top }; };

  /** Lo que hay debajo del dedo, de lo más chico a lo más grande. */
  function tokenAt(point: Point) {
    return tokens.filter((token) => {
      const at = toMap(scene.grid, token);
      return Math.hypot(at.x - point.x, at.y - point.y) <= Math.max((SIZES[token.size] * scene.grid.size) / 2, near(14));
    }).sort((a, b) => SIZES[a.size] - SIZES[b.size])[0];
  }
  const lightAt = (point: Point) => scene.lights.find((light) => Math.hypot(light.x - point.x, light.y - point.y) <= near(16));
  function wallAt(point: Point, doors = false) {
    let best: Wall | null = null, least = near(14);
    for (const wall of scene.walls) {
      if (doors && wall.kind === 'wall') continue;
      const at = nearestOn(wall, point), far = Math.hypot(at.x - point.x, at.y - point.y);
      if (far < least) { least = far; best = wall; }
    }
    return best;
  }
  const measure = (from: Point, to: Point) => labels.feet(distance(scene.grid, toCell(scene.grid, from), toCell(scene.grid, to), diagonals));
  const change = (patch: Partial<Scene>) => onChange({ ...given, ...patch });
  export function toggleDoor(id: string) { change({ walls: scene.walls.map((wall) => (wall.id === id ? { ...wall, open: !wall.open } : wall)) }); }

  const cancel = settle;
  function settle() {
    gesture = null;
    moving = null; shifting = null; draft = null; ruler = null; landing = null; box = null;
  }

  function onpointerdown(event: PointerEvent) {
    canvas!.focus({ preventScroll: true });
    // Un puntero que ya se soltó no se puede capturar, y no hace falta.
    try { canvas!.setPointerCapture(event.pointerId); } catch { /* sigue igual */ }
    const screen = local(event);
    fingers.set(event.pointerId, screen);
    if (fingers.size > 1) { cancel(); return; }
    const at = fromScreen(camera, screen);
    if (event.button || space) { gesture = { kind: 'pan', at: screen, moved: true }; return; }
    if (tool === 'ruler') { gesture = { kind: 'ruler', from: at }; return; }
    if (tool === 'select') {
      const token = tokenAt(at);
      if (token) {
        selected = token.id;
        const center = toMap(scene.grid, token);
        if (mine(token)) gesture = { kind: 'token', id: token.id, grab: { x: center.x - at.x, y: center.y - at.y }, start: token, real: center, moved: false };
        return;
      }
      const light = own ? undefined : lightAt(at);
      if (light) { selected = light.id; gesture = { kind: 'light', id: light.id, grab: { x: light.x - at.x, y: light.y - at.y }, moved: false }; return; }
      gesture = { kind: 'pan', at: screen, moved: false };
      return;
    }
    if (own) return;
    if (tool === 'grid') { gesture = { kind: 'grid', from: at }; return; }
    if (tool === 'light' || tool === 'erase') { gesture = { kind: 'tap', at: screen }; return; }
    const from = snapWall(scene, at, near(18), snapping);
    gesture = { kind: 'draw', from };
    draft = { x1: from.x, y1: from.y, x2: from.x, y2: from.y, kind: tool };
  }

  function onpointermove(event: PointerEvent) {
    const before = fingers.get(event.pointerId);
    if (!before) return;
    const screen = local(event);
    if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== event.pointerId)![1];
      camera = pinch(camera, [before, other], [screen, other], scene, view);
    }
    fingers.set(event.pointerId, screen);
    if (!gesture || fingers.size > 1) return;
    const at = fromScreen(camera, screen);
    if (gesture.kind === 'pan') {
      if (!gesture.moved && Math.hypot(screen.x - gesture.at.x, screen.y - gesture.at.y) < 4) return;
      camera = keep({ ...camera, x: camera.x - (screen.x - gesture.at.x) / camera.zoom, y: camera.y - (screen.y - gesture.at.y) / camera.zoom }, scene, view);
      gesture.at = screen;
      gesture.moved = true;
    } else if (gesture.kind === 'token') {
      const { id, grab, start } = gesture;
      const goal = { x: Math.min(scene.width, Math.max(0, at.x + grab.x)), y: Math.min(scene.height, Math.max(0, at.y + grab.y)) };
      const now = toMap(scene.grid, moving ?? start);
      if (!gesture.moved && Math.hypot(goal.x - now.x, goal.y - now.y) < near(4)) return;
      gesture.moved = true;
      // Quien dirige pone las fichas donde quiere; las de los jugadores no atraviesan paredes.
      const half = bulk(start.size) * scene.grid.size;
      const token = { ...start, ...toCell(scene.grid, own ? slide(sight.walls, now, goal, half, known, pull()) : goal) };
      if (own) gesture.real = slide(sight.walls, gesture.real, goal, half);
      moving = token;
      landing = rest(token, start, known);
      ruler = { from: toMap(scene.grid, start), to: toMap(scene.grid, landing), text: measure(toMap(scene.grid, start), toMap(scene.grid, landing)) };
    } else if (gesture.kind === 'light') {
      const { id, grab } = gesture;
      gesture.moved = true;
      const light = scene.lights.find((entry) => entry.id === id);
      if (light) shifting = { ...light, x: at.x + grab.x, y: at.y + grab.y };
    } else if (gesture.kind === 'draw') {
      const to = snapWall(scene, at, near(18), snapping);
      draft = { ...draft!, x2: to.x, y2: to.y };
    } else if (gesture.kind === 'grid') {
      const side = Math.max(Math.abs(at.x - gesture.from.x), Math.abs(at.y - gesture.from.y));
      box = { from: gesture.from, to: { x: gesture.from.x + (at.x < gesture.from.x ? -side : side), y: gesture.from.y + (at.y < gesture.from.y ? -side : side) } };
    } else if (gesture.kind === 'ruler') ruler = { from: gesture.from, to: at, text: measure(gesture.from, at) };
  }

  /** A qué distancia de una pared hay que haber visto para saber que está. */
  const pull = () => Math.max(scene.grid.size * 0.2, (explored?.unit ?? 0) * 1.5);
  /** Dónde queda al soltarla: el casillero más cercano que no esté del otro lado de una pared. */
  function rest(token: Token, start: Token, known?: Known): Token {
    if (!snapping) return token;
    const best = snap(token, token.size);
    if (!own) return { ...token, ...best };
    const from = toMap(scene.grid, token), step = Math.min(1, SIZES[token.size]);
    const options = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ x: best.x + dx * step, y: best.y + dy * step })))
      .sort((a, b) => Math.hypot(a.x - token.x, a.y - token.y) - Math.hypot(b.x - token.x, b.y - token.y));
    const free = options.find((cell) => !blocked(sight.walls, from, toMap(scene.grid, cell), bulk(token.size) * scene.grid.size, known, pull()));
    return { ...token, ...(free ?? { x: start.x, y: start.y }) };
  }

  function onpointerup(event: PointerEvent) {
    fingers.delete(event.pointerId);
    const done = gesture;
    if (!done || fingers.size) return;
    if (event.type === 'pointercancel') { cancel(); return; }
    const at = fromScreen(camera, local(event));
    if (done.kind === 'pan' && !done.moved) {
      const door = own ? null : wallAt(at, true);
      if (door) { selected = door.id; toggleDoor(door.id); } else selected = '';
    } else if (done.kind === 'token' && done.moved && landing) {
      const { x, y } = own ? rest({ ...done.start, ...toCell(scene.grid, done.real) }, done.start) : landing;
      change({ tokens: given.tokens.map((token) => (token.id === done.id ? { ...token, x, y } : token)) });
    } else if (done.kind === 'light' && done.moved && shifting) change({ lights: swap(scene.lights, shifting) });
    else if (done.kind === 'grid' && box) {
      const size = Math.round((Math.abs(box.to.x - box.from.x) / gridCells) * 100) / 100;
      const start = (value: number) => Math.round((((value % size) + size) % size) * 100) / 100;
      if (size >= 4 && size * gridCells > near(24)) change({ grid: { ...scene.grid, size, x: start(box.from.x), y: start(box.from.y) } });
    }
    else if (done.kind === 'draw' && draft && Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1) > near(6)) {
      const wall = makeWall(draft, draft.kind);
      change({ walls: [...(wall.kind === 'wall' ? scene.walls : cutWalls(scene.walls, wall)).filter(({ id }) => id !== wall.id), wall] });
      if (wall.kind !== 'wall') selected = wall.id;
    }
    else if (done.kind === 'tap') {
      if (tool === 'light') {
        const light = { id: newId(), ...at, ...newLight };
        change({ lights: [...scene.lights, light] });
        selected = light.id;
      } else {
        const light = lightAt(at), wall = light ? null : wallAt(at);
        if (light) change({ lights: scene.lights.filter((entry) => entry !== light) });
        else if (wall) change({ walls: scene.walls.filter((entry) => entry !== wall) });
      }
    }
    settle();
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[event.key];
    const token = scene.tokens.find(({ id }) => id === selected);
    if (arrow) {
      const [dx, dy] = arrow;
      if (token && mine(token) && !event.shiftKey) {
        const step = Math.min(1, SIZES[token.size]);
        const next = { x: token.x + dx * step, y: token.y + dy * step };
        const from = toMap(scene.grid, token), to = toMap(scene.grid, next);
        const inside = to.x >= 0 && to.y >= 0 && to.x <= scene.width && to.y <= scene.height;
        if (inside && !(own && blocked(sight.walls, from, to, bulk(token.size) * scene.grid.size))) change({ tokens: given.tokens.map((entry) => (entry.id === token.id ? { ...entry, ...next } : entry)) });
      } else camera = keep({ ...camera, x: camera.x + dx * near(60), y: camera.y + dy * near(60) }, scene, view);
    } else if (event.key === '+' || event.key === '=') zoom(1.25);
    else if (event.key === '-') zoom(0.8);
    else if (event.key === '0') fitAll();
    else if (event.key === 'Escape') { if (gesture) cancel(); else selected = ''; }
    else if (event.key === ' ') space = true;
    else return;
    event.preventDefault();
  }

  function zooming(node: HTMLCanvasElement) {
    // Hay que poder frenar el desplazamiento de la página: por eso no va como atributo.
    const onwheel = (event: WheelEvent) => {
      event.preventDefault();
      const lines = event.deltaMode === 1 ? 33 : 1;
      camera = zoomAt(camera, local(event), Math.exp(-Math.max(-240, Math.min(240, event.deltaY * lines)) * (event.ctrlKey ? 0.01 : 0.0018)), scene, view);
    };
    node.addEventListener('wheel', onwheel, { passive: false });
    return () => node.removeEventListener('wheel', onwheel);
  }
</script>

<div class="map" bind:clientWidth={view.width} bind:clientHeight={view.height}>
  <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
  <canvas
    bind:this={canvas}
    tabindex="0"
    role="application"
    aria-label={labels.map}
    class={{ drawing: tool !== 'select' }}
    {@attach zooming}
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onpointercancel={onpointerup}
    oncontextmenu={(event) => event.preventDefault()}
    {onkeydown}
    onkeyup={(event) => { if (event.key === ' ') space = false; }}
    onblur={() => (space = false)}
  ></canvas>
</div>

<style>
  .map { position: relative; width: 100%; height: 100%; overflow: hidden; background: #0c0a09; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab; }
  canvas.drawing { cursor: crosshair; }
  canvas:focus-visible { outline: 2px solid var(--gold); outline-offset: -2px; }
</style>
