<script lang="ts" module>
  export type MapTool = 'select' | 'wall' | 'door' | 'secret' | 'light' | 'erase' | 'ruler' | 'route' | 'area' | 'grid';
  /** Los textos los pone la pantalla: el motor no sabe de idiomas. */
  export interface MapLabels { map: string; feet: (feet: number) => string }
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { distance, nearestOn, SIZES, snap, snapWall, toCell, toMap, type Diagonals, type Light, type Point, type Scene, type Token, type Wall } from './scene';
  import { blocked, bulk, Sight, slide, visibleTokens, type Known } from './vision';
  import { cutWalls, makeWall, openScene } from './stored';
  import { fit, fromScreen, keep, pinch, toScreen, zoomAt, type Camera } from './camera';
  import { MapRenderer, type Badge, type Frame } from './render';
  import type { Explored } from './explored';
  import { areaCells, behindWalls, cellKey, covers, firstBlock, middleOf, paceOf, reachOf, routeSteps, rulerFeet, spaceOf, tokensIn, type Pace } from './measure';
  import { Measuring, type Measured, type SharedArea } from './measuring.svelte';
  import { handleAt, type Overlay } from './overlay';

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
    /** Lo que se está midiendo. */
    measure?: Measuring;
    /** Las áreas a la vista de todos. */
    areas?: SharedArea[];
    /** Lo que alumbra una luz nueva. */
    newLight?: Pick<Light, 'bright' | 'dim' | 'color'>;
    /** Vida, estados y turno de cada ficha. */
    badges?: Record<string, Badge>;
    /** Las marcadas como objetivo. */
    targets?: readonly string[];
    /** Mientras se elige un objetivo, tocar una ficha la señala en vez de moverla. */
    onPick?: ((token: Token) => void) | null;
    /** Se tocó una ficha sin moverla, o el mapa vacío. */
    onTap?: (token: Token | null) => void;
    labels: MapLabels;
    /** Recién al soltar: es lo que se guardaría. `step` es quién se movió y cuántos pies. */
    onChange: (scene: Scene, step?: { id: string; feet: number }) => void;
    onExplore?: () => void;
    /** Milisegundos de cálculo y dibujo de cada cuadro. */
    onFrame?: (ms: number) => void;
  }
  let { scene: given, image = null, own = null, explored = null, fog = true, movable = () => true, gridCells = 1, tool = 'select', selected = $bindable(''), snapping = true, diagonals = 'simple', showGrid = true,
    newLight = { bright: 20, dim: 20, color: '#ffd9a0' }, measure = new Measuring(), areas = [], badges, targets, onPick = null, onTap, labels, onChange, onExplore, onFrame }: Props = $props();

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
    | { kind: 'draw' | 'grid'; from: Point }
    // Al medir se recuerda lo que había: si llega otro dedo, era para mover el mapa.
    | { kind: 'stop'; index: number; fresh: boolean; before: Point[] }
    | { kind: 'hard'; on: boolean; before: ReadonlySet<string> }
    | { kind: 'area'; turning: boolean; grab: Point; before: Measuring['area'] }
    | { kind: 'tap'; at: Point }
    // Una ficha que no se puede mover: arrastrar desde ahí mueve el mapa.
    | { kind: 'look'; token: Token; at: Point }
    | { kind: 'pick'; token: Token; at: Point };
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
  /** Lo que ya vio quien juega. Mientras no se sepa, no se cuenta nada como visto. */
  const known: Known = (x, y) => (explored ? explored.has(x, y) : !own || !fog);
  let seen = $state(0);

  // Lo explorado se anota hasta diez veces por segundo: mientras se ve, da igual, y en un celular se nota.
  let noted = 0, waiting: ReturnType<typeof setTimeout> | undefined;
  function explore() {
    clearTimeout(waiting);
    waiting = undefined;
    noted = performance.now();
    if (explored && eyes && timed(() => explored.add(scene, sight, eyes))) { seen++; onExplore?.(); }
    again++;
  }
  $effect.pre(() => {
    void scene;
    if (!explored || !eyes) return;
    untrack(() => { if (performance.now() - noted > 100) explore(); else waiting ??= setTimeout(explore, 100); });
  });
  $effect(() => () => clearTimeout(waiting));

  // ----- Medidas: cuentan solo con las fichas a la vista y las paredes que conoce quien mira. -----
  let walls = $derived.by(() => { void tokens; void seen; return own ? { list: sight.walls, known, pull: pull() } : { list: sight.walls, known: undefined, pull: 0 }; });
  let walker = $derived(tool === 'route' ? tokens.find(({ id }) => id === measure.tokenId) : undefined);
  // Si la ficha se movió, o ya no se ve, el recorrido no vale más.
  $effect(() => {
    if (tool !== 'route' || !measure.tokenId) return;
    const { x, y } = walker ?? {}, [start] = measure.route;
    if (x === undefined || start?.x !== x || start.y !== y) untrack(() => measure.pick(walker));
  });
  const whole = (feet: number) => Math.ceil(feet - 0.005);
  let rulerOut = $derived(tool === 'ruler' ? rulerFeet(scene.grid, measure.stops, diagonals) : []);
  let route = $derived.by(() => {
    if (!walker || !measure.route.length) return null;
    const { size } = walker, points = measure.route, { speed } = measure;
    const steps = routeSteps(scene.grid, points, size, diagonals, measure.hard);
    const paces = steps.map(({ feet }): Pace => (speed === null ? 'walk' : paceOf(feet + measure.spent, speed)));
    let passed = 0;
    const stops = points.map((point, i) => { if (i) passed += Math.max(Math.abs(Math.round(point.x - points[i - 1].x)), Math.abs(Math.round(point.y - points[i - 1].y))); return whole(steps[passed - 1]?.feet ?? 0); });
    return { steps, paces, stops, block: firstBlock(walls.list, scene, points[0], steps, size, walls.known, walls.pull) };
  });
  let reach = $derived.by(() => {
    const { speed } = measure;
    if (!walker || !measure.reaching || !speed) return [];
    const cells = new Map<string, { x: number; y: number; feet: number }>();
    // Más de 240 pies no entra en ninguna pantalla y en un celular se nota.
    for (const step of reachOf(scene, walls.list, walker, Math.min(240, Math.max(0, speed * 2 - measure.spent)), diagonals, measure.hard, walls.known, walls.pull)) for (const cell of spaceOf({ ...step, size: walker.size })) {
      const key = cellKey(cell.x, cell.y), had = cells.get(key);
      if (!had || had.feet > step.feet) cells.set(key, { ...cell, feet: step.feet });
    }
    return [...cells.values()].map(({ x, y, feet }) => ({ x, y, pace: paceOf(feet + measure.spent, speed) }));
  });
  let placed = $derived([...areas.filter(({ id }) => id !== measure.editing), ...(measure.area ? [measure.area] : [])].map((area) => {
    const cells = areaCells(area, scene.grid).filter(({ x, y }) => { const at = toMap(scene.grid, { x: x + 0.5, y: y + 0.5 }); return at.x > 0 && at.y > 0 && at.x < scene.width && at.y < scene.height; });
    return { area, cells, behind: behindWalls(area, cells, scene.grid, walls.list, walls.known, walls.pull), active: area === measure.area };
  }));
  let measured = $derived.by((): Measured => {
    const mark = placed.find(({ active }) => active);
    return {
      ruler: rulerOut,
      route: walker && route ? { token: walker, steps: route.steps, stops: route.stops, feet: route.stops.at(-1) ?? 0, pace: measure.speed === null ? null : route.paces.at(-1) ?? 'walk', blocked: route.block >= 0, movable: mine(walker) } : null,
      area: mark ? { cells: mark.cells.length, walls: mark.behind.size > 0, tokens: tokensIn(tokens, mark.cells, mark.behind) } : null
    };
  });
  /** Lo que da la medida en curso, para mostrarlo con palabras. */
  export const reading = () => measured;
  /** Las fichas que ve quien mira: las demás no se nombran. */
  export const visible = () => tokens;
  let overlay = $derived.by((): Overlay | null => {
    if (!placed.length && tool !== 'ruler' && tool !== 'route') return null;
    return {
      reach, hard: tool === 'route' ? [...measure.hard].map((key) => { const [x, y] = key.split(',').map(Number); return { x, y }; }) : [], areas: placed,
      ruler: tool === 'ruler' && measure.stops.length ? { points: measure.stops, texts: rulerOut.map(labels.feet) } : null,
      route: walker && route ? { ...route, token: walker, start: measure.route[0], stops: measure.route, texts: route.stops.map(labels.feet) } : null
    };
  });
  /** Lleva la ficha al final del recorrido, con un solo cambio. La de quien juega se queda antes de la primera pared, la haya visto o no. */
  export function follow() {
    if (!walker || !route || !mine(walker) || !route.steps.length) return;
    const { steps } = route, { id, size } = walker;
    const stop = own ? firstBlock(sight.walls, scene, measure.route[0], steps, size) : -1;
    const end = stop < 0 ? steps.at(-1)! : steps[stop - 1];
    if (end) change({ tokens: given.tokens.map((token) => (token.id === id ? { ...token, x: end.x, y: end.y } : token)) }, { id, feet: whole(end.feet) });
    measure.pick(end ? { id, x: end.x, y: end.y } : walker);
  }
  const listOf = () => (tool === 'route' ? measure.route : measure.stops);
  function setList(points: Point[]) { if (tool === 'route') measure.route = points; else measure.stops = points; }
  /** Dónde cae una parada: la regla va de medio a medio de los casilleros; la ficha, de a un casillero desde donde está. */
  function stopAt(at: Point): Point {
    const cell = toCell(scene.grid, { x: Math.min(scene.width - 1, Math.max(1, at.x)), y: Math.min(scene.height - 1, Math.max(1, at.y)) });
    const [start] = measure.route;
    return tool === 'route' ? { x: start.x + Math.round(cell.x - start.x), y: start.y + Math.round(cell.y - start.y) } : middleOf(cell);
  }
  const MOST = 40;
  export function dropStop() { const list = listOf(); if (list.length > (tool === 'route' ? 1 : 0)) setList(list.slice(0, -1)); }
  function paintHard(at: Point, on: boolean) {
    const { x, y } = toCell(scene.grid, at), key = cellKey(Math.floor(x), Math.floor(y));
    if (measure.hard.has(key) === on) return;
    const next = new Set(measure.hard);
    if (on) next.add(key); else next.delete(key);
    measure.hard = next;
  }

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
    picture = { scene: shown, camera, image, master: !own, eyes, own: own ?? [], tokens: drawn, badges, targets, explored, selected, showGrid, draft, ruler, landing, box, overlay };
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
  let fitted = '', last = { width: 0, height: 0 };
  $effect(() => {
    const map = `${scene.width}x${scene.height}`;
    if (!view.width || !view.height) return;
    untrack(() => { if (fitted === map) camera = camera.zoom === fit(scene, last).zoom ? fit(scene, view) : keep(camera, scene, view); else if (own) toOwn(); else fitAll(); });
    fitted = map;
    last = { ...view };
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
  /** Lleva una ficha al medio, sin alejarse. Mientras se arrastra algo, el mapa no se mueve solo. */
  export function center(id: string) {
    const token = tokens.find((entry) => entry.id === id);
    if (!token || gesture || !view.width) return;
    const at = toMap(scene.grid, token), zoom = Math.max(camera.zoom, 40 / scene.grid.size);
    camera = keep({ zoom, x: at.x - view.width / zoom / 2, y: at.y - view.height / zoom / 2 }, scene, view);
  }
  /** Lo que se interpone entre dos fichas, con las paredes que conoce quien mira. */
  export function between(from: Token, to: Token): boolean {
    const area: NonNullable<Measuring['area']> = { shape: 'circle', x: from.x, y: from.y, size: 0, width: 0, angle: 0, label: '' };
    const cells = spaceOf(to);
    return behindWalls(area, cells, scene.grid, walls.list, walls.known, walls.pull).size === cells.length;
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

  const away = (token: Token, point: Point) => { const at = toMap(scene.grid, token); return Math.hypot(at.x - point.x, at.y - point.y); };
  /** Lo que hay debajo del dedo: primero lo que se puede mover, después lo más chico y lo más cercano. */
  function tokenAt(point: Point) {
    return tokens.filter((token) => {
      const at = toMap(scene.grid, token);
      return Math.hypot(at.x - point.x, at.y - point.y) <= Math.max((SIZES[token.size] * scene.grid.size) / 2, near(14));
    }).sort((a, b) => Number(mine(b)) - Number(mine(a)) || SIZES[a.size] - SIZES[b.size] || away(a, point) - away(b, point))[0];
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
  const measureDrag = (from: Point, to: Point) => labels.feet(distance(scene.grid, toCell(scene.grid, from), toCell(scene.grid, to), diagonals));
  const change = (patch: Partial<Scene>, step?: { id: string; feet: number }) => onChange({ ...given, ...patch }, step);
  export function toggleDoor(id: string) { change({ walls: scene.walls.map((wall) => (wall.id === id ? { ...wall, open: !wall.open } : wall)) }); }

  function cancel() {
    if (gesture?.kind === 'stop') setList(gesture.before);
    else if (gesture?.kind === 'hard') measure.hard = gesture.before;
    else if (gesture?.kind === 'area') measure.area = gesture.before;
    settle();
  }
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
    if (tool === 'route' && !walker) {
      const token = tokenAt(at);
      if (token) measure.pick(token); else gesture = { kind: 'pan', at: screen, moved: true };
      return;
    }
    if (tool === 'route' && measure.marking) {
      const { x, y } = toCell(scene.grid, at), on = !measure.hard.has(cellKey(Math.floor(x), Math.floor(y)));
      gesture = { kind: 'hard', on, before: measure.hard };
      paintHard(at, on);
      return;
    }
    if (tool === 'ruler' || tool === 'route') {
      const before = listOf(), least = Math.min(near(16), scene.grid.size / 2);
      // Tocar una parada la corre; en cualquier otro lado, suma una.
      const index = before.findLastIndex((point, i) => { const spot = toMap(scene.grid, point); return (i > 0 || tool === 'ruler') && Math.hypot(spot.x - at.x, spot.y - at.y) <= least; });
      if (index < 0 && before.length >= MOST) return;
      gesture = { kind: 'stop', index: index < 0 ? before.length : index, fresh: !before.length, before };
      if (index < 0) setList([...before, stopAt(at)]);
      return;
    }
    if (tool === 'area') {
      const { area } = measure;
      if (!area) { measure.place(toCell(scene.grid, at)); gesture = { kind: 'area', turning: false, grab: { x: 0, y: 0 }, before: null }; return; }
      const handle = handleAt(area, scene.grid, camera.zoom), origin = toMap(scene.grid, area), cell = toCell(scene.grid, at);
      const turning = area.shape !== 'circle' && Math.hypot(handle.x - at.x, handle.y - at.y) <= near(24);
      if (turning || covers(area, scene.grid, cell.x, cell.y) || Math.hypot(origin.x - at.x, origin.y - at.y) <= near(24)) gesture = { kind: 'area', turning, grab: { x: origin.x - at.x, y: origin.y - at.y }, before: area };
      else gesture = { kind: 'pan', at: screen, moved: true };
      return;
    }
    if (tool === 'select') {
      const token = tokenAt(at);
      if (token && onPick) { gesture = { kind: 'pick', token, at: screen }; return; }
      if (token) {
        selected = token.id;
        const center = toMap(scene.grid, token);
        if (mine(token)) gesture = { kind: 'token', id: token.id, grab: { x: center.x - at.x, y: center.y - at.y }, start: token, real: center, moved: false };
        else gesture = { kind: 'look', token, at: screen };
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
    if ((gesture.kind === 'look' || gesture.kind === 'pick') && Math.hypot(screen.x - gesture.at.x, screen.y - gesture.at.y) >= 12) gesture = { kind: 'pan', at: gesture.at, moved: true };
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
      ruler = { from: toMap(scene.grid, start), to: toMap(scene.grid, landing), text: measureDrag(toMap(scene.grid, start), toMap(scene.grid, landing)) };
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
    } else if (gesture.kind === 'stop') {
      const list = listOf(), next = stopAt(at), was = list[gesture.index];
      if (!was || (was.x === next.x && was.y === next.y)) return;
      // La primera vez, arrastrar ya mide: el comienzo queda donde se apoyó el dedo.
      if (gesture.fresh) { gesture.fresh = false; gesture.index = 1; setList([...list, next]); } else setList(list.with(gesture.index, next));
    } else if (gesture.kind === 'hard') paintHard(at, gesture.on);
    else if (gesture.kind === 'area' && measure.area) {
      if (gesture.turning) { const origin = toMap(scene.grid, measure.area); measure.shape({ angle: ((Math.round((Math.atan2(at.y - origin.y, at.x - origin.x) * 180) / Math.PI / 5) * 5) + 360) % 360 }); }
      else moveArea(toCell(scene.grid, { x: at.x + gesture.grab.x, y: at.y + gesture.grab.y }));
    }
  }

  /** El origen va a un cruce, al medio de un lado o al centro de un casillero, siempre dentro del mapa. */
  function moveArea(cell: Point) {
    const least = toCell(scene.grid, { x: 0, y: 0 }), most = toCell(scene.grid, { x: scene.width, y: scene.height });
    const fit = (value: number, axis: 'x' | 'y') => Math.min(Math.floor(most[axis] * 2) / 2, Math.max(Math.ceil(least[axis] * 2) / 2, Math.round(value * 2) / 2));
    measure.shape({ x: fit(cell.x, 'x'), y: fit(cell.y, 'y') });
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
    if (done.kind === 'pick') onPick?.(done.token);
    else if (done.kind === 'look') onTap?.(done.token);
    else if (done.kind === 'token' && !done.moved) onTap?.(done.start);
    else if (done.kind === 'pan' && !done.moved && !onPick) {
      const door = own ? null : wallAt(at, true);
      if (door) { selected = door.id; toggleDoor(door.id); } else { selected = ''; onTap?.(null); }
    } else if (done.kind === 'token' && done.moved && landing) {
      const { x, y } = own ? rest({ ...done.start, ...toCell(scene.grid, done.real) }, done.start) : landing;
      change({ tokens: given.tokens.map((token) => (token.id === done.id ? { ...token, x, y } : token)) }, { id: done.id, feet: distance(scene.grid, done.start, { x, y }, diagonals) });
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

  /** Que lo que se mueve con el teclado no se salga de la pantalla. */
  function follows(cell: Point) {
    const at = toScreen(camera, toMap(scene.grid, cell)), edge = 48;
    const past = (value: number, size: number) => Math.min(0, value - edge) + Math.max(0, value - size + edge);
    camera = keep({ ...camera, x: camera.x + past(at.x, view.width) / camera.zoom, y: camera.y + past(at.y, view.height) / camera.zoom }, scene, view);
  }
  /** Medir con el teclado: las flechas llevan la última parada, Enter la deja y suma otra. */
  function measureKey(event: KeyboardEvent, arrow?: [number, number]): boolean {
    if (event.shiftKey && arrow) return false;
    if (tool === 'area') {
      const { area } = measure;
      if (!area) { if (event.key !== 'Enter' && !arrow) return false; measure.place(toCell(scene.grid, middle())); return true; }
      if (arrow) { moveArea({ x: area.x + arrow[0], y: area.y + arrow[1] }); follows(measure.area!); }
      else if (event.key === 'r' || event.key === 'R') measure.turn(event.shiftKey ? -15 : 15);
      else if (event.key === 'Escape') measure.dropArea();
      else return false;
      return true;
    }
    const list = listOf();
    if (tool === 'route' && !walker) return false;
    const [first] = list, last = list.at(-1);
    if (event.key === 'Escape') { if (list.length < 2 && tool === 'route') measure.pick(undefined); else setList(tool === 'route' ? [first] : []); return true; }
    if (event.key === 'Backspace') { dropStop(); return true; }
    if (!last) { if (event.key !== 'Enter' && !arrow) return false; setList([stopAt(middle())]); return true; }
    if (event.key === 'Enter') { if (list.length < MOST) setList([...list, last]); return true; }
    if (tool === 'route' && (event.key === 'd' || event.key === 'D')) { const at = toMap(scene.grid, last), { x, y } = toCell(scene.grid, at); paintHard(at, !measure.hard.has(cellKey(Math.floor(x), Math.floor(y)))); return true; }
    if (!arrow) return false;
    const next = stopAt(toMap(scene.grid, { x: last.x + arrow[0], y: last.y + arrow[1] }));
    setList(tool === 'route' && list.length === 1 ? [first, next] : list.with(-1, next));
    follows(next);
    return true;
  }
  function onkeydown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[event.key];
    const token = scene.tokens.find(({ id }) => id === selected);
    if ((tool === 'ruler' || tool === 'route' || tool === 'area') && !gesture && measureKey(event, arrow)) { event.preventDefault(); return; }
    if (arrow) {
      const [dx, dy] = arrow;
      if (token && mine(token) && !event.shiftKey && tool === 'select') {
        const step = Math.min(1, SIZES[token.size]);
        const next = { x: token.x + dx * step, y: token.y + dy * step };
        const from = toMap(scene.grid, token), to = toMap(scene.grid, next);
        const inside = to.x >= 0 && to.y >= 0 && to.x <= scene.width && to.y <= scene.height;
        if (inside && !(own && blocked(sight.walls, from, to, bulk(token.size) * scene.grid.size))) change({ tokens: given.tokens.map((entry) => (entry.id === token.id ? { ...entry, ...next } : entry)) }, { id: token.id, feet: Math.round(step * scene.grid.feet) });
      } else camera = keep({ ...camera, x: camera.x + dx * near(60), y: camera.y + dy * near(60) }, scene, view);
    } else if (event.key === '+' || event.key === '=') zoom(1.25);
    else if (event.key === '-') zoom(0.8);
    else if (event.key === '0') fitAll();
    else if (event.key === 'Enter' && token && !gesture && tool === 'select') { if (onPick) onPick(token); else onTap?.(token); }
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
