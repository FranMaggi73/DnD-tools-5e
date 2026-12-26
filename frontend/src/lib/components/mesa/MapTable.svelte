<script lang="ts">
  import { untrack } from 'svelte';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import Icon, { type IconName } from '$lib/components/Icon.svelte';
  import MapView, { type MapTool } from '$lib/mesa/MapView.svelte';
  import { playerScene } from '$lib/mesa/stored';
  import { toCell, type Token } from '$lib/mesa/scene';
  import { getCreature } from '$lib/api/creatures';
  import { mapsApi } from '$lib/api/maps';
  import { Measuring } from '$lib/mesa/measuring.svelte';
  import { LiveMap } from './live.svelte';
  import MeasurePanel from './MeasurePanel.svelte';
  import MapsDialog from './MapsDialog.svelte';
  import MapSettings from './MapSettings.svelte';
  import AddTokens from './AddTokens.svelte';
  import TokenPanel from './TokenPanel.svelte';
  import LightPanel from './LightPanel.svelte';
  import DoorPanel from './DoorPanel.svelte';
  interface Props { campaignId: string; uid: string; isMaster: boolean }

  let { campaignId, uid, isMaster }: Props = $props();
  const live = untrack(() => new LiveMap(campaignId, uid, isMaster));

  const measure = new Measuring();

  let view = $state<MapView>();
  let tool = $state<MapTool>('select');
  let selected = $state('');
  let gridCells = $state(1);
  let showGrid = $state(true);
  let mapsOpen = $state(false);
  let adding = $state(false);

  /** Lo que dijo la ficha del personaje al agregarla. */
  let checked = $state.raw<{ id: string; darkvision: number | null } | null>(null);

  let scene = $derived(live.scene);
  /** Lo que se dibuja: imitando a alguien, solo lo que le llegaría. */
  let drawn = $derived(scene && live.viewer ? playerScene(scene) : scene);
  let shown = $derived(!!live.map && live.table.mapId === live.map.id);
  let own = $derived(live.eyes ? live.tokens.filter(({ userId, hidden }) => userId === live.eyes && !hidden).map(({ id }) => id) : null);
  /** Quiénes tienen ficha en este mapa. */
  let players = $derived(isMaster ? [...new Map(live.tokens.filter(({ userId, hidden }) => userId && !hidden).map((entry) => [entry.userId!, entry.name]))] : []);
  let token = $derived(scene?.tokens.find(({ id }) => id === selected));
  let light = $derived(scene?.lights.find(({ id }) => id === selected));
  let door = $derived(scene?.walls.find(({ id, kind }) => id === selected && kind !== 'wall'));
  const movable = (entry: Token) => (isMaster ? !live.viewer : !live.table.locked && !entry.locked);
  $effect(() => { void live.mapId; selected = ''; tool = 'select'; live.viewer = ''; measure.clear(); });
  $effect(() => { if (live.viewer && !players.some(([id]) => id === live.viewer)) live.viewer = ''; });

  const labels = $derived({ map: m.mesa.mapLabel, feet: m.mesa.feet });
  const TOOLS = $derived<{ id: MapTool; label: string; icon: IconName; help: string }[]>([
    { id: 'select', label: m.mesa.tools.select, icon: 'focus', help: isMaster ? m.mesa.tools.selectHelpLights : live.map?.fog ? m.mesa.tools.selectHelpSight : m.mesa.tools.selectHelpPlayer },
    { id: 'ruler', label: m.mesa.tools.ruler, icon: 'ruler', help: m.mesa.tools.rulerHelp },
    { id: 'route', label: m.mesa.tools.route, icon: 'route', help: !measure.tokenId ? m.mesa.measure.pickToken : measure.marking ? m.mesa.measure.hardHelp : m.mesa.tools.routeHelp },
    { id: 'area', label: m.mesa.tools.area, icon: 'area', help: m.mesa.tools.areaHelp },
    ...(isMaster && !live.viewer ? [
      { id: 'wall', label: m.mesa.tools.wall, icon: 'wall', help: m.mesa.tools.wallHelp }, { id: 'door', label: m.mesa.tools.door, icon: 'door', help: m.mesa.tools.doorHelp },
      { id: 'secret', label: m.mesa.tools.secret, icon: 'secret', help: m.mesa.tools.secretHelp }, { id: 'light', label: m.mesa.tools.light, icon: 'torch', help: m.mesa.tools.lightHelp },
      { id: 'erase', label: m.mesa.tools.erase, icon: 'eraser', help: m.mesa.tools.eraseHelp }
    ] as const : [])
  ]);
  let help = $derived(tool === 'grid' ? m.mesa.grid.markHelp(gridCells) : TOOLS.find(({ id }) => id === tool)?.help ?? '');
  let measuring = $derived(tool === 'ruler' || tool === 'route' || tool === 'area');
  /** Cada medida arranca lista: con la ficha que estaba elegida, o con un área a la vista. */
  function choose(next: MapTool) {
    tool = next;
    if (next === 'route' && !measure.tokenId) measure.pick(live.tokens.find(({ id }) => id === selected) ?? live.tokens.find(({ id }) => own?.length === 1 && id === own[0]));
    if (next === 'area' && !measure.area && view && scene) measure.place(toCell(scene.grid, view.middle()));
  }
  // La velocidad la dice la ficha: la propia o, para quien dirige, cualquiera. De lo demás no hay dato, y se puede escribir.
  let source = $derived.by(() => {
    const entry = tool === 'route' ? live.tokens.find(({ id }) => id === measure.tokenId) : undefined;
    if (entry?.characterId && (isMaster || entry.userId === uid)) return entry.characterId;
    return isMaster && entry && live.secret.creatures[entry.id] ? `creature:${live.secret.creatures[entry.id]}` : '';
  });
  $effect(() => {
    const from = source;
    let gone = false;
    const know = (feet: number | null) => { if (!gone) measure.sheet = feet; };
    const off = from.startsWith('creature:') ? void getCreature(from.slice(9)).then(({ speed }) => know(speed?.walk ?? null), () => know(null)) : from ? mapsApi.watchSpeed(from, know, () => know(null)) : undefined;
    return () => { gone = true; off?.(); measure.sheet = null; };
  });
  function onkeydown(event: KeyboardEvent) {
    if (!isMaster || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== 'z') return;
    if ((event.target as Element).closest('input, textarea, select, [role="dialog"]')) return;
    event.preventDefault();
    live.undo();
  }
</script>

<svelte:window {onkeydown} />

{#if live.failure}
  <div class="notice mb-2" role="alert">
    <span>{live.failure.saving ? m.mesa.saveFailed : m.mesa.loadFailed} {errorText(live.failure.cause)}</span>
    <span class="flex shrink-0 gap-1">
      {#if !live.failure.saving}<button type="button" class="btn-quiet" onclick={() => live.retry()}>{m.common.retry}</button>{/if}
      <button type="button" class="btn-icon" aria-label={m.common.close} onclick={() => (live.failure = null)}><Icon name="close" /></button>
    </span>
  </div>
{/if}
{#if live.offline && !live.loading}
  <p class="offline" role="status"><Icon name="warning" />{live.pending ? m.mesa.offlinePending : m.mesa.offline}</p>
{/if}

{#if live.loading}
  <p class="flex items-center justify-center gap-2 py-16 text-[#ecdcb6]" role="status"><span class="loading loading-spinner"></span>{m.mesa.opening}</p>
{:else if !live.map || !scene}
  <div class="parchment-sheet mx-auto mt-6 max-w-xl p-6 text-center">
    <Icon name="map" class="mx-auto mb-3 text-5xl" />
    <h1 class="mb-2 text-2xl">{isMaster ? m.mesa.noMaps : m.mesa.nothingShown}</h1>
    <p>{isMaster ? m.mesa.noMapsHint : m.mesa.nothingShownHint}</p>
    {#if isMaster}<button type="button" class="btn-ink mt-4" onclick={() => (mapsOpen = true)}><Icon name="plus" />{m.mesa.maps.add}</button>{/if}
  </div>
{:else}
  <div class={['table', { master: isMaster }]}>
    <div class="stage">
      <div class="bar">
        {#if isMaster}
          <button type="button" class="name" onclick={() => (mapsOpen = true)}><Icon name="map" /><span class="truncate">{live.map.name}</span><Icon name="down" /></button>
          <button type="button" class="share" aria-pressed={shown} title={shown ? m.mesa.maps.hide : m.mesa.maps.show} onclick={() => live.setTable({ mapId: shown ? '' : live.mapId })}>
            <Icon name={shown ? 'eye' : 'hidden'} />{shown ? m.mesa.maps.shown : m.mesa.maps.notShown}
          </button>
        {:else}<h1 class="name plain"><span class="truncate">{live.map.name}</span></h1>{/if}
      </div>
      <div class="bar tools" role="toolbar" aria-label={m.mesa.tools.label}>
        {#each TOOLS as { id, label, icon } (id)}
          <button type="button" class="tool" aria-pressed={tool === id} aria-label={label} title={label} onclick={() => choose(id)}><Icon name={icon} /></button>
        {/each}
        {#if isMaster && !live.viewer}
          <button type="button" class="tool" aria-label={m.mesa.undo} title={m.mesa.undo} disabled={!live.canUndo} onclick={() => live.undo()}><Icon name="undo" /></button>
          <button type="button" class="tool" aria-label={m.mesa.tokens.add} title={m.mesa.tokens.add} onclick={() => (adding = true)}><Icon name="plus" /></button>
        {/if}
      </div>
      <div class={['map', { measuring }]}>
        <MapView bind:this={view} scene={drawn!} image={live.image} {own} fog={live.map.fog} explored={live.explored} onExplore={() => live.noteExplored()} {movable} {tool} {gridCells} bind:selected {showGrid} {measure} areas={live.areas} diagonals={live.table.diagonals} {labels}
          onChange={(next) => { if (isMaster) { live.change(next); if (tool === 'grid') tool = 'select'; } else live.move(next); }} />
        {#if live.eyes && live.map.fog && !own?.length}<p class="alone parchment-sheet">{m.mesa.sight.noToken}</p>{/if}
        {#if !live.image}<p class="wait" role="status"><span class="loading loading-spinner"></span>{m.mesa.pictureLoading}</p>{/if}
        <div class="zoomers">
          {#if own?.length}<button type="button" class="tool" aria-label={m.mesa.zoom.own} title={m.mesa.zoom.own} onclick={() => view?.toOwn()}><Icon name="hero" /></button>{/if}
          <button type="button" class="tool" aria-label={m.mesa.zoom.in} title={m.mesa.zoom.in} onclick={() => view?.zoom(1.3)}><Icon name="plus" /></button>
          <button type="button" class="tool" aria-label={m.mesa.zoom.out} title={m.mesa.zoom.out} onclick={() => view?.zoom(1 / 1.3)}><Icon name="minus" /></button>
          <button type="button" class="tool" aria-label={m.mesa.zoom.all} title={m.mesa.zoom.all} onclick={() => view?.fitAll()}><Icon name="map" /></button>
        </div>
      </div>
      <p class="help">{live.viewer ? m.mesa.sight.viewing(players.find(([id]) => id === live.viewer)?.[1] ?? '') : help}</p>
      {#if measuring || live.areas.length}<MeasurePanel {live} {measure} {tool} reading={view?.reading()} onFollow={() => view?.follow()} onDrop={() => view?.dropStop()} onEdit={() => (tool = 'area')} />{/if}
      {#if !isMaster && live.table.locked}<p class="help"><Icon name="lock" /> {m.mesa.tokens.allLockedPlayer}</p>{/if}
    </div>
    {#if isMaster}
      <aside class="parchment-sheet panel-side">
        {#if players.length}
          <label class="as">{m.mesa.sight.viewAs}
            <select class="field-ink" value={live.viewer} onchange={(event) => { live.viewer = event.currentTarget.value; tool = 'select'; selected = ''; }}>
              <option value="">{m.mesa.sight.viewAsMe}</option>{#each players as [id, name] (id)}<option value={id}>{name}</option>{/each}
            </select>
          </label>
        {/if}
        {#if live.viewer}<!-- Se mira, no se toca. -->
        {:else if token}{#key token.id}<TokenPanel {live} {token} checked={checked?.id === token.id ? checked.darkvision : undefined} onClose={() => (selected = '')} />{/key}
        {:else if light}<LightPanel {live} {light} onClose={() => (selected = '')} />
        {:else if door}<DoorPanel {live} {door} onClose={() => (selected = '')} />{/if}
        <MapSettings {live} bind:showGrid bind:gridCells marking={tool === 'grid'} onMark={() => { tool = tool === 'grid' ? 'select' : 'grid'; selected = ''; }} />
      </aside>
    {/if}
  </div>
{/if}

{#if mapsOpen}<MapsDialog {live} onClose={() => (mapsOpen = false)} />{/if}
{#if adding && scene}<AddTokens {live} center={view?.middle()} onAdded={(id, darkvision) => { selected = id; tool = 'select'; checked = darkvision === undefined ? null : { id, darkvision }; }} onClose={() => (adding = false)} />{/if}

<style>
  .table { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
  .stage { display: flex; flex-direction: column; gap: 0.375rem; min-width: 0; color: var(--parchment); }
  .bar { display: flex; align-items: center; gap: 0.25rem; min-width: 0; }
  .tools { flex-wrap: wrap; }
  .name { display: flex; flex: 0 1 auto; align-items: center; gap: 0.5rem; min-width: 0; min-height: 2.75rem; padding: 0 0.5rem; border-radius: 0.5rem; font-family: inherit; font-size: 1.125rem; font-weight: 700; }
  button.name:hover { background: rgba(236, 220, 182, 0.12); }
  .share { display: inline-flex; flex-shrink: 0; align-items: center; gap: 0.375rem; min-height: 2.75rem; margin-left: auto; padding: 0 0.75rem; border: 1px solid rgba(236, 220, 182, 0.45); border-radius: 0.5rem; }
  .tool { display: inline-grid; flex: 0 0 2.75rem; place-items: center; width: 2.75rem; height: 2.75rem; border: 1px solid rgba(236, 220, 182, 0.45); border-radius: 0.5rem; background: #2c1810; color: var(--parchment); }
  .tool:disabled { opacity: 0.45; }
  [aria-pressed='true'] { background: var(--gold); color: var(--ink); font-weight: 700; }
  :is(.tool, .share, .name):focus-visible { outline: 2px solid #fff; outline-offset: 1px; }
  /* Que asome lo de abajo: ahí está el resto, y sobre el mapa la página no se desplaza. */
  .map { position: relative; height: calc(100dvh - 19rem); min-height: 18rem; border: 1px solid rgba(236, 220, 182, 0.35); border-radius: 0.5rem; overflow: hidden; }
  /* Al medir, el mapa queda siempre a la vista: lo que se desplaza son las opciones. */
  .map.measuring { position: sticky; top: 4rem; z-index: 5; height: 42dvh; min-height: 14rem; }
  /* Arriba: abajo a la derecha flotan los dados. */
  .zoomers { position: absolute; top: 0.5rem; right: 0.5rem; display: grid; gap: 0.25rem; }
  .wait { position: absolute; inset: 0.5rem auto auto 0.5rem; display: flex; align-items: center; gap: 0.5rem; padding: 0.25rem 0.75rem; border-radius: 0.5rem; background: rgba(20, 12, 6, 0.85); }
  .help { min-height: 1.5rem; }
  .alone { position: absolute; inset: auto 0.75rem 0.75rem; max-width: 30rem; padding: 0.75rem; }
  .as { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 0.75rem; padding-bottom: 0.75rem; font-weight: 700; }
  .offline { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.375rem; padding: 0.375rem 0.75rem; border-radius: 0.5rem; background: #fff1c9; color: var(--ink); font-weight: 500; }
  .panel-side { padding: 0.875rem; min-width: 0; }
  @media (min-width: 1024px) {
    .master { grid-template-columns: minmax(0, 1fr) 21rem; }
    .map { height: calc(100dvh - 14.5rem); }
    .map.measuring { height: calc(100dvh - 24rem); }
    /* Los dados flotan abajo a la derecha. */
    .panel-side { max-height: calc(100dvh - 5.5rem); overflow-y: auto; padding-bottom: 4.5rem; }
  }
</style>
