<script lang="ts">
  import { m } from '$lib/i18n';
  import { formatList, formatNumber } from '$lib/i18n/format';
  import { AREAS } from '$lib/api/maps';
  import Icon from '$lib/components/Icon.svelte';
  import { COMMON, SHAPES, type Shape } from '$lib/mesa/measure';
  import type { MapTool } from '$lib/mesa/MapView.svelte';
  import type { Measured, Measuring, SharedArea } from '$lib/mesa/measuring.svelte';
  import NumberField from './NumberField.svelte';
  import type { LiveMap } from './live.svelte';
  interface Props { live: LiveMap; measure: Measuring; tool: MapTool; /** Lo que da la medida en curso. */ reading?: Measured; onFollow: () => void; onDrop: () => void; onEdit: () => void }
  let { live, measure, tool, reading, onFollow, onDrop, onEdit }: Props = $props();

  let { area } = $derived(measure);
  let route = $derived(reading?.route);
  let full = $state(false);
  let cost = $derived.by(() => {
    if (!route?.steps.length) return m.mesa.measure.none;
    const { feet, pace } = route, { speed } = measure;
    if (speed === null || !pace) return m.mesa.measure.unknown(feet);
    if (pace === 'walk') return m.mesa.measure.walk(feet, speed, speed - feet);
    return pace === 'dash' ? m.mesa.measure.dash(feet, speed * 2, speed * 2 - feet) : m.mesa.measure.beyond(feet, speed * 2, feet - speed * 2);
  });
  let hit = $derived.by(() => {
    const names = reading?.area?.tokens.map(({ token, behind }) => (behind ? m.mesa.measure.behind(token.name) : token.name)) ?? [];
    return names.length ? m.mesa.measure.reaches(formatList(names)) : m.mesa.measure.reachesNone;
  });
  const LENGTH = $derived<Record<Shape, string>>({ circle: m.mesa.measure.radius, cone: m.mesa.measure.length, square: m.mesa.measure.side, line: m.mesa.measure.length });
  /** Cambiar de forma conserva la medida si es de las suyas. */
  const reshape = (shape: Shape) => { if (area) measure.shape({ shape, size: COMMON[shape].includes(area.size) ? area.size : COMMON[shape][1] }); };
  function share() {
    if (!area) return;
    full = !live.share(area, measure.editing);
    if (!full) measure.dropArea();
  }
  const edit = (shared: SharedArea) => { const { id, userId: _, ...copy } = shared; measure.area = copy; measure.editing = id; onEdit(); };
  /** De quién es: el nombre de su ficha en este mapa, si tiene. */
  const author = (shared: SharedArea) => live.tokens.find(({ userId }) => userId === shared.userId)?.name;
</script>

<section class="parchment-sheet">
  {#if tool === 'ruler'}
    <div class="line">
      <p class="big" role="status">{reading && reading.ruler.length > 1 ? m.mesa.measure.total(reading.ruler.at(-1)!) : m.mesa.measure.start}</p>
      <div class="buttons">
        <button type="button" class="btn-quiet" disabled={!measure.stops.length} onclick={onDrop}><Icon name="undo" />{m.mesa.measure.last}</button>
        <button type="button" class="btn-quiet" disabled={!measure.stops.length} onclick={() => (measure.stops = [])}><Icon name="close" />{m.mesa.measure.clear}</button>
      </div>
    </div>
  {:else if tool === 'route'}
    {#if !route}<p>{m.mesa.measure.pickToken}</p>
    {:else}
      <div class="line">
        <h2 class="group-title !mb-0 font-body">{route.token.name}</h2>
        <button type="button" class="btn-quiet" onclick={() => measure.pick(undefined)}>{m.mesa.measure.other}</button>
      </div>
      <p class={['big', { over: route.pace === 'beyond' }]} role="status">{#if route.pace === 'beyond'}<Icon name="warning" /> {/if}{cost}</p>
      {#if route.blocked}<p class="notice"><span><Icon name="warning" /> {m.mesa.measure.blocked}</span></p>{/if}
      <div class="buttons">
        {#if route.movable}<button type="button" class="btn-ink" disabled={!route.steps.length || (route.blocked && !live.isMaster)} onclick={onFollow}><Icon name="check" />{m.mesa.measure.move}</button>{/if}
        <button type="button" class="btn-quiet" disabled={!route.steps.length} onclick={onDrop}><Icon name="undo" />{m.mesa.measure.last}</button>
        <button type="button" class="btn-quiet" disabled={!route.steps.length} onclick={() => measure.pick(route!.token)}>{m.common.cancel}</button>
      </div>
      <div class="fields">
        <div>
          {#key measure.speed}<NumberField label={m.mesa.measure.speed} value={measure.speed ?? 0} min={0} max={1000} whole onSet={(feet) => (measure.typed[route!.token.id] = feet)} />{/key}
          <small>{measure.typed[route.token.id] !== undefined ? m.mesa.measure.speedTyped : measure.sheet === null ? m.mesa.measure.speedMissing : m.mesa.measure.speedSheet}</small>
        </div>
        <div>
          <label class="tick"><input type="checkbox" class="checkbox" bind:checked={measure.marking} />{m.mesa.measure.hard}</label>
          <label class="tick"><input type="checkbox" class="checkbox" bind:checked={measure.reaching} disabled={!measure.speed} />{m.mesa.measure.reach}</label>
        </div>
      </div>
      {#if measure.reaching}<small>{m.mesa.measure.reachHint}</small>{/if}
      {#if measure.hard.size}<button type="button" class="btn-quiet" onclick={() => (measure.hard = new Set())}>{m.mesa.measure.hardClear}</button>{/if}
    {/if}
  {:else if tool === 'area' && area}
    <div class="shapes" role="group" aria-label={m.mesa.measure.shape}>{#each SHAPES as shape (shape)}<button type="button" class="btn-quiet" aria-pressed={area.shape === shape} onclick={() => reshape(shape)}>{m.mesa.measure.shapes[shape]}</button>{/each}</div>
    <div class="sizes" role="group" aria-label={m.mesa.measure.common}>{#each COMMON[area.shape] as size (size)}<button type="button" class="btn-quiet" aria-pressed={area.size === size} aria-label={m.mesa.feet(size)} onclick={() => measure.shape({ size })}>{formatNumber(size)}</button>{/each}</div>
    <div role="status">
      <p class="big">{#if area.shape === 'circle'}{m.mesa.measure.round(area.size, area.size * 2)}{/if} {m.mesa.measure.cells(reading?.area?.cells ?? 0)}</p>
      <p>{hit}</p>
    </div>
    {#if reading?.area?.walls}<small>{m.mesa.measure.wallNote}</small>{/if}
    <div class="buttons">
      <button type="button" class="btn-ink" onclick={share}><Icon name="eye" />{measure.editing ? m.mesa.measure.update : m.mesa.measure.share}</button>
      {#if area.shape !== 'circle'}
        <button type="button" class="btn-quiet" aria-label={m.mesa.measure.turnLeft} title={m.mesa.measure.turnLeft} onclick={() => measure.turn(-15)}><Icon name="undo" /></button>
        <button type="button" class="btn-quiet" aria-label={m.mesa.measure.turnRight} title={m.mesa.measure.turnRight} onclick={() => measure.turn(15)}><Icon name="undo" class="mirror" /></button>
      {/if}
      <button type="button" class="btn-quiet" onclick={() => measure.dropArea()}><Icon name="close" />{measure.editing ? m.common.cancel : m.mesa.measure.clear}</button>
    </div>
    {#if full}<p class="notice" role="alert">{m.mesa.measure.full(AREAS)}</p>{/if}
    <div class="fields">
      <NumberField label={LENGTH[area.shape]} value={area.size} min={1} max={1000} whole onSet={(size) => measure.shape({ size })} />
      {#if area.shape === 'line'}<NumberField label={m.mesa.measure.width} value={area.width} min={1} max={1000} whole onSet={(width) => measure.shape({ width })} />{/if}
      <label class="name">{m.mesa.measure.name}<input class="field-ink" maxlength="40" value={area.label} onchange={(event) => measure.shape({ label: event.currentTarget.value.trim() })} /></label>
    </div>
    <small>{m.mesa.measure.rule}</small>
  {:else if tool === 'area'}<p>{m.mesa.measure.start}</p>{/if}
  {#if live.areas.length}
    <div>
      <h2 class="group-title !mb-0 font-body">{m.mesa.measure.shared}</h2>
      <ul>
        {#each live.areas as shared (shared.id)}
          <li>
            <span>{m.mesa.measure.sized(shared.label || m.mesa.measure.shapes[shared.shape], shared.size)}{#if author(shared)}<small> · {author(shared)}</small>{/if}</span>
            {#if shared.userId === live.uid && !live.viewer}<button type="button" class="btn-quiet" onclick={() => edit(shared)}>{m.mesa.measure.edit}</button>{/if}
            {#if (shared.userId === live.uid || live.isMaster) && !live.viewer}<button type="button" class="btn-quiet" onclick={() => { if (measure.editing === shared.id) measure.dropArea(); live.unshare(shared.id); full = false; }}>{m.mesa.measure.remove}</button>{/if}
          </li>
        {/each}
      </ul>
    </div>
  {/if}
</section>

<style>
  section { display: grid; gap: 0.5rem; padding: 0.75rem; min-width: 0; color: var(--ink); }
  .line { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; }
  .buttons, .shapes, .sizes { display: flex; flex-wrap: wrap; gap: 0.375rem; }
  .shapes { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .shapes button { padding-inline: 0; }
  .sizes button { flex: 0 1 2.75rem; min-width: 2.5rem; padding-inline: 0.25rem; }
  [aria-pressed='true'] { background: var(--gold); color: var(--ink); font-weight: 700; }
  .big { font-size: 1.125rem; font-weight: 700; }
  .over { color: #8c1c13; }
  .fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 0.5rem 0.75rem; align-items: start; }
  .tick { display: flex; align-items: center; gap: 0.625rem; min-height: 2.75rem; }
  .name { display: grid; gap: 0.125rem; min-width: 0; }
  .name input { width: 100%; min-width: 0; }
  small { color: var(--ink-soft); font-size: 0.9375rem; }
  li { display: flex; align-items: center; gap: 0.375rem; min-height: 2.75rem; }
  li > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .notice :global(svg) { display: inline-block; vertical-align: -0.15em; }
  section :global(.mirror) { transform: scaleX(-1); }
</style>
