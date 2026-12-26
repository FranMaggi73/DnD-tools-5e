<script lang="ts">
  import Icon, { type IconName } from '../../src/lib/components/Icon.svelte';
  import MapView, { type MapTool } from '../../src/lib/mesa/MapView.svelte';
  import { SIZES, tokenDistance, type Diagonals, type Light, type Scene, type Size, type Token, type Wall } from '../../src/lib/mesa/scene';
  import { Explored } from '../../src/lib/mesa/explored';
  import { drawExample, exampleScene, stressScene } from './example';

  const example = drawExample();
  let scene = $state.raw<Scene>(exampleScene());
  let image = $state.raw<CanvasImageSource | null>(example);
  let past = $state.raw<Scene[]>([]);
  let explored = $state.raw(newExplored());
  let own = $state<string[]>(['lyra', 'bruna']);
  let wide = $state(window.innerWidth >= 1000);
  let mode = $state<'dm' | 'player' | 'both'>(window.innerWidth >= 1000 ? 'both' : 'dm');
  let shownMode = $derived(mode === 'both' && !wide ? 'dm' : mode);
  let tool = $state<MapTool>('select');
  let playerTool = $state<MapTool>('select');
  let selected = $state('');
  let playerSelected = $state('');
  let snapping = $state(true);
  let showGrid = $state(true);
  let diagonals = $state<Diagonals>('simple');
  let dmMap = $state<MapView>();
  let playerMap = $state<MapView>();
  let result = $state('');
  let measuring = false;
  let spent: number[] = [];

  function newExplored() { return new Explored(scene.width, scene.height); }
  const labels = { map: 'Mapa. Con una ficha elegida, las flechas la mueven; sin ficha, o con Mayúscula, mueven el mapa. Más y menos acercan y alejan. Cero muestra todo.', feet: (feet: number) => `${feet} pies` };

  function change(next: Scene) { past = [...past.slice(-49), scene]; scene = next; }
  function undo() { const last = past.at(-1); if (last) { scene = last; past = past.slice(0, -1); } }
  function start(next: Scene, picture: CanvasImageSource | null) {
    scene = next; image = picture; past = []; selected = ''; playerSelected = '';
    explored = newExplored();
  }

  const TOOLS: { id: MapTool; label: string; icon: IconName }[] = [
    { id: 'select', label: 'Mover', icon: 'focus' }, { id: 'ruler', label: 'Medir', icon: 'tool' }, { id: 'wall', label: 'Pared', icon: 'minus' },
    { id: 'door', label: 'Puerta', icon: 'exit' }, { id: 'secret', label: 'Puerta secreta', icon: 'lock' }, { id: 'light', label: 'Luz', icon: 'spark' }, { id: 'erase', label: 'Borrar', icon: 'trash' }
  ];
  const HELP: Record<MapTool, string> = {
    select: 'Arrastrá una ficha o una luz. Tocá una puerta para abrirla. Arrastrá el fondo para mover el mapa.',
    ruler: 'Arrastrá para medir en pies.', wall: 'Arrastrá para dibujar. La punta se pega a otras paredes y a la grilla.', door: 'Arrastrá para dibujar una puerta. Después se abre tocándola.',
    secret: 'Como una puerta, pero cerrada no se le marca al jugador.', light: 'Tocá donde va la luz. Después podés cambiar cuánto alumbra.', erase: 'Tocá una pared, una puerta o una luz para borrarla.'
  };
  const SIZE_NAMES: Record<Size, string> = { tiny: 'Diminuto', small: 'Pequeño', medium: 'Mediano', large: 'Grande', huge: 'Enorme', gargantuan: 'Gargantuesco' };

  let token = $derived(scene.tokens.find(({ id }) => id === selected));
  let light = $derived(scene.lights.find(({ id }) => id === selected));
  let door = $derived(scene.walls.find(({ id, kind }) => id === selected && kind !== 'wall'));
  const edit = <T extends { id: string }>(list: T[], id: string, patch: Partial<T>) => list.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
  const editToken = (patch: Partial<Token>) => change({ ...scene, tokens: edit(scene.tokens, selected, patch) });
  const editLight = (patch: Partial<Light>) => change({ ...scene, lights: edit(scene.lights, selected, patch) });
  const editDoor = (patch: Partial<Wall>) => change({ ...scene, walls: edit(scene.walls, selected, patch) });
  const editGrid = (patch: Partial<Scene['grid']>) => change({ ...scene, grid: { ...scene.grid, ...patch } });
  const value = (event: Event) => (event.currentTarget as HTMLInputElement).value;
  /** Un campo a medio escribir no rompe el mapa. */
  const number = (event: Event, least: number, most: number, use: (value: number) => void) => {
    const read = (event.currentTarget as HTMLInputElement).valueAsNumber;
    if (Number.isFinite(read) && read >= least && read <= most) use(read);
  };
  function addToken() {
    const id = Math.random().toString(36).slice(2, 10);
    const { grid, width, height } = scene;
    change({ ...scene, tokens: [...scene.tokens, { id, name: 'Nueva', x: Math.floor((width / 2 - grid.x) / grid.size) + 0.5, y: Math.floor((height / 2 - grid.y) / grid.size) + 0.5, size: 'medium', color: '#2f6b2f', darkvision: 0 }] });
    selected = id;
  }
  async function loadImage(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    const picture = await createImageBitmap(file).catch(() => null);
    if (!picture) { result = 'No se pudo leer esa imagen.'; return; }
    const tokens = scene.tokens.filter(({ id }) => own.includes(id)).map((entry, index) => ({ ...entry, x: 1.5 + index, y: 1.5 }));
    start({ width: picture.width, height: picture.height, grid: { size: 70, x: 0, y: 0, feet: 5 }, ambient: 'day', walls: [], lights: [], tokens }, picture);
  }

  /** Mueve una ficha con antorcha durante unos segundos y cuenta cuánto tarda cada cuadro. */
  async function measure() {
    if (measuring) return;
    const before = { scene, image, past, own, explored, mode };
    measuring = true;
    result = 'Midiendo…';
    const base = stressScene();
    base.tokens[0] = { ...base.tokens[0], light: { bright: 20, dim: 20 } };
    const lines: string[] = [];
    for (const who of ['dm', 'player'] as const) {
      mode = who; own = base.tokens.slice(0, 5).map(({ id }) => id);
      start(base, null);
      await new Promise((done) => setTimeout(done, 400));
      spent = [];
      const begun = performance.now();
      await new Promise<void>((done) => {
        const step = () => {
          const gone = performance.now() - begun;
          if (gone > 3000) return done();
          const angle = gone / 500;
          scene = { ...base, tokens: base.tokens.map((entry, index) => (index ? entry : { ...entry, x: 20 + Math.cos(angle) * 8, y: 15 + Math.sin(angle) * 6 })) };
          next();
        };
        // Entre cuadro y cuadro, como llega el movimiento de un dedo.
        const next = () => requestAnimationFrame(() => setTimeout(step));
        next();
      });
      const at = (list: number[], share: number) => [...list].sort((a, b) => a - b)[Math.floor(list.length * share)].toFixed(1);
      lines.push(`${who === 'dm' ? 'Dirige' : 'Jugador'}: ${Math.round((spent.length / (performance.now() - begun)) * 1000)} cuadros por segundo; cada uno ${at(spent, 0.5)} ms (95 %: ${at(spent, 0.95)})`);
    }
    ({ scene, image, past, own, explored, mode } = before);
    result = lines.join('. ');
    measuring = false;
  }
  // Para probar la página desde afuera.
  Object.assign(window, { mapa: { scene: () => scene, explored: () => explored, dm: () => dmMap, player: () => playerMap } });
  if (new URLSearchParams(location.search).has('medir')) setTimeout(measure, 500);
</script>

<svelte:window onresize={() => (wide = window.innerWidth >= 1000)} />

<main>
  <header>
    <h1>Prueba del mapa</h1>
    <div class="switch" role="group" aria-label="Qué vista mostrar">
      <button type="button" aria-pressed={shownMode === 'dm'} onclick={() => (mode = 'dm')}>Dirige</button>
      <button type="button" aria-pressed={shownMode === 'player'} onclick={() => (mode = 'player')}>Jugador</button>
      {#if wide}<button type="button" aria-pressed={shownMode === 'both'} onclick={() => (mode = 'both')}>Las dos</button>{/if}
    </div>
  </header>

  <div class={['tables', { both: shownMode === 'both' }]}>
    {#if shownMode !== 'player'}
      <section aria-label="Vista de quien dirige">
        <div class="bar">
          {#each TOOLS as { id, label, icon } (id)}
            <button type="button" class="tool" aria-pressed={tool === id} aria-label={label} title={label} onclick={() => (tool = id)}><Icon name={icon} /></button>
          {/each}
          <button type="button" class="tool" aria-label="Deshacer" title="Deshacer" disabled={!past.length} onclick={undo}><Icon name="undo" /></button>
        </div>
        <div class="map">
          <MapView bind:this={dmMap} {scene} {image} {tool} bind:selected {snapping} {showGrid} {diagonals} {labels} onChange={change} onFrame={(ms) => measuring && spent.push(ms)} />
          {@render zoomers(dmMap)}
        </div>
        <p class="help"><strong>{TOOLS.find(({ id }) => id === tool)!.label}.</strong> {HELP[tool]}</p>
      </section>
    {/if}
    {#if shownMode !== 'dm'}
      <section aria-label="Vista de jugador">
        <div class="bar">
          <label class="who">Juega
            <select class="field-ink" value={own.join()} onchange={(event) => { own = value(event).split(','); explored = newExplored(); playerSelected = ''; }}>
              <option value="lyra">Lyra: ve 60 pies en la oscuridad</option>
              <option value="bruna">Bruna: visión normal, con antorcha</option>
              <option value="lyra,bruna">Las dos</option>
            </select>
          </label>
          <button type="button" class="tool" aria-pressed={playerTool === 'ruler'} aria-label="Medir" title="Medir" onclick={() => (playerTool = playerTool === 'ruler' ? 'select' : 'ruler')}><Icon name="tool" /></button>
          <button type="button" class="tool" aria-label="Olvidar lo explorado" title="Olvidar lo explorado" onclick={() => (explored = newExplored())}><Icon name="restart" /></button>
        </div>
        <div class="map">
          <MapView bind:this={playerMap} {scene} {image} {own} {explored} tool={playerTool} bind:selected={playerSelected} {snapping} {showGrid} {diagonals} {labels} onChange={change} onFrame={(ms) => measuring && spent.push(ms)} />
          {@render zoomers(playerMap, true)}
        </div>
        <p class="help">Arrastrá tu ficha: no atraviesa paredes ni puertas cerradas. Lo que ya viste queda atenuado.</p>
      </section>
    {/if}
  </div>

  {#if result}<p class="result parchment-sheet" role="status" data-result>{result}</p>{/if}

  <div class="panels parchment-sheet">
    <section>
      <h2>Mapa</h2>
      <label>Luz ambiente
        <select class="field-ink" value={scene.ambient} onchange={(event) => change({ ...scene, ambient: value(event) as Scene['ambient'] })}>
          <option value="day">Día</option><option value="dim">Penumbra</option><option value="dark">Oscuridad</option>
        </select>
      </label>
      <div class="row">
        <label>Casillero<input class="field-ink" type="number" min="10" max="400" step="0.5" value={scene.grid.size} onchange={(event) => number(event, 10, 400, (size) => editGrid({ size }))} /></label>
        <label>Correr →<input class="field-ink" type="number" min="-400" max="400" value={scene.grid.x} onchange={(event) => number(event, -400, 400, (x) => editGrid({ x }))} /></label>
        <label>Correr ↓<input class="field-ink" type="number" min="-400" max="400" value={scene.grid.y} onchange={(event) => number(event, -400, 400, (y) => editGrid({ y }))} /></label>
      </div>
      <label class="tick"><input type="checkbox" bind:checked={showGrid} /> Mostrar la grilla</label>
      <label class="tick"><input type="checkbox" bind:checked={snapping} /> Ajustar a la grilla</label>
      <label>Diagonales
        <select class="field-ink" bind:value={diagonals}>
          <option value="simple">Todas cuentan 5 pies</option><option value="alternate">Una 5, la siguiente 10</option><option value="straight">En línea recta</option>
        </select>
      </label>
    </section>

    <section>
      <h2>Elegido</h2>
      {#if token}
        <label>Nombre<input class="field-ink" maxlength="40" value={token.name} onchange={(event) => editToken({ name: value(event).trim() || 'Sin nombre' })} /></label>
        <label>Tamaño
          <select class="field-ink" value={token.size} onchange={(event) => editToken({ size: value(event) as Size })}>
            {#each Object.keys(SIZES) as size (size)}<option value={size}>{SIZE_NAMES[size as Size]}</option>{/each}
          </select>
        </label>
        <label>Visión en la oscuridad, en pies<input class="field-ink" type="number" min="0" max="300" step="5" value={token.darkvision} onchange={(event) => number(event, 0, 300, (darkvision) => editToken({ darkvision }))} /></label>
        <label class="tick"><input type="checkbox" checked={!!token.light} onchange={(event) => editToken({ light: event.currentTarget.checked ? { bright: 20, dim: 20, color: '#ffc880' } : undefined })} /> Lleva una antorcha</label>
        <label class="tick"><input type="checkbox" checked={!!token.hidden} onchange={(event) => editToken({ hidden: event.currentTarget.checked })} /> Oculta para los jugadores</label>
        <p>A Lyra: {scene.tokens.some(({ id }) => id === 'lyra') ? labels.feet(tokenDistance(scene.grid, scene.tokens.find(({ id }) => id === 'lyra')!, token, diagonals)) : 'no está en el mapa'}</p>
        <button type="button" class="btn-quiet" onclick={() => change({ ...scene, tokens: scene.tokens.filter(({ id }) => id !== selected) })}><Icon name="trash" />Sacar del mapa</button>
      {:else if light}
        <div class="row">
          <label>Brillante, en pies<input class="field-ink" type="number" min="0" max="300" step="5" value={light.bright} onchange={(event) => number(event, 0, 300, (bright) => editLight({ bright }))} /></label>
          <label>Tenue, en pies más<input class="field-ink" type="number" min="0" max="300" step="5" value={light.dim} onchange={(event) => number(event, 0, 300, (dim) => editLight({ dim }))} /></label>
        </div>
        <label>Color<input type="color" value={light.color ?? '#ffffff'} onchange={(event) => editLight({ color: value(event) })} /></label>
        <label class="tick"><input type="checkbox" checked={!light.off} onchange={(event) => editLight({ off: !event.currentTarget.checked })} /> Encendida</label>
      {:else if door}
        <label class="tick"><input type="checkbox" checked={!!door.open} onchange={(event) => editDoor({ open: event.currentTarget.checked })} /> Abierta</label>
        <label class="tick"><input type="checkbox" checked={door.kind === 'secret'} onchange={(event) => editDoor({ kind: event.currentTarget.checked ? 'secret' : 'door' })} /> Secreta</label>
      {:else}<p>Tocá una ficha, una luz o una puerta en la vista de quien dirige.</p>{/if}
      <label>Ir a una ficha
        <select class="field-ink" value={token?.id ?? ''} onchange={(event) => { selected = value(event); dmMap?.focusMap(); }}>
          <option value="">Ninguna</option>
          {#each scene.tokens as { id, name } (id)}<option value={id}>{name}</option>{/each}
        </select>
      </label>
      <button type="button" class="btn-quiet" onclick={addToken}><Icon name="plus" />Agregar ficha</button>
    </section>

    <section>
      <h2>Probar</h2>
      <label>Usar una imagen tuya (no sale de esta computadora)<input class="file" type="file" accept="image/*" onchange={loadImage} /></label>
      <button type="button" class="btn-quiet" onclick={() => start(exampleScene(), example)}><Icon name="restart" />Volver al ejemplo</button>
      <button type="button" class="btn-quiet" onclick={measure}><Icon name="hourglass" />Medir rendimiento</button>
      <p>Hay {scene.walls.length} paredes y puertas, {scene.lights.length} luces y {scene.tokens.length} fichas. Nada de esto se guarda.</p>
    </section>
  </div>
</main>

{#snippet zoomers(map: MapView | undefined, player = false)}
  <div class="zoomers">
    {#if player}<button type="button" class="tool" aria-label="Ir a mi ficha" title="Ir a mi ficha" onclick={() => map?.toOwn()}><Icon name="hero" /></button>{/if}
    <button type="button" class="tool" aria-label="Acercar" title="Acercar" onclick={() => map?.zoom(1.3)}><Icon name="plus" /></button>
    <button type="button" class="tool" aria-label="Alejar" title="Alejar" onclick={() => map?.zoom(1 / 1.3)}><Icon name="minus" /></button>
    <button type="button" class="tool" aria-label="Ver todo" title="Ver todo" onclick={() => map?.fitAll()}><Icon name="map" /></button>
  </div>
{/snippet}

<style>
  main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; padding: 0.5rem; }
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; color: var(--parchment); }
  h1 { font-size: 1.25rem; }
  .switch { display: flex; }
  .switch button, .tool { min-height: 2.75rem; border: 1px solid rgba(236, 220, 182, 0.45); background: #2c1810; color: var(--parchment); }
  .switch button { padding: 0 0.875rem; }
  .switch button:first-child { border-radius: 0.5rem 0 0 0.5rem; }
  .switch button:last-child { border-radius: 0 0.5rem 0.5rem 0; }
  .tool { display: inline-grid; place-items: center; width: 2.75rem; border-radius: 0.5rem; }
  .bar > .tool { flex: 0 1 2.75rem; min-width: 2.25rem; }
  .tool:disabled { opacity: 0.45; }
  [aria-pressed='true'] { background: var(--gold) !important; color: var(--ink) !important; font-weight: 700; }
  .tables { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
  .tables.both { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tables section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.375rem; min-width: 0; align-content: start; }
  .bar { display: flex; align-items: center; gap: 0.25rem; min-height: 2.75rem; }
  .who { display: flex; flex: 1; align-items: center; gap: 0.5rem; min-width: 0; color: var(--parchment); }
  .who select { flex: 1; min-width: 0; width: 100%; }
  .map { position: relative; height: min(62vh, 46rem); min-height: 18rem; border: 1px solid rgba(236, 220, 182, 0.35); border-radius: 0.5rem; overflow: hidden; }
  .zoomers { position: absolute; right: 0.5rem; bottom: 0.5rem; display: grid; gap: 0.25rem; }
  .help { min-height: 3rem; color: var(--parchment); }
  .result { padding: 0.75rem; }
  .panels { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); gap: 1.25rem; padding: 0.875rem; }
  .panels section { display: grid; gap: 0.625rem; align-content: start; min-width: 0; }
  .panels h2 { font-size: 1.125rem; }
  .panels label:not(.tick) { display: grid; gap: 0.125rem; min-width: 0; }
  .panels .field-ink { width: 100%; min-width: 0; }
  .file { width: 100%; min-width: 0; }
  .tick { display: flex; align-items: center; gap: 0.5rem; min-height: 2.25rem; }
  .tick input { width: 1.25rem; height: 1.25rem; accent-color: #8b4513; }
  .row { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 0.5rem; align-items: end; }
</style>
