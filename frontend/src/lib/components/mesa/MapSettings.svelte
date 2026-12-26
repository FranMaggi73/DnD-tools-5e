<script lang="ts">
  import { m } from '$lib/i18n';
  import Icon from '$lib/components/Icon.svelte';
  import { AMBIENTS } from '$lib/mesa/stored';
  import { DIAGONALS, type Ambient, type Diagonals, type Grid } from '$lib/mesa/scene';
  import NumberField from './NumberField.svelte';
  import type { LiveMap } from './live.svelte';
  interface Props { live: LiveMap; showGrid: boolean; gridCells: number; /** Se está marcando la grilla sobre el mapa. */ marking: boolean; onMark: () => void }
  let { live, showGrid = $bindable(), gridCells = $bindable(), marking, onMark }: Props = $props();

  let map = $derived(live.map!);
  let scene = $derived(live.scene!);
  const setGrid = (patch: Partial<Grid>) => live.change({ ...scene, grid: { ...scene.grid, ...patch } });
  let clearing = $state(false);
  const hundredth = (value: number) => Math.round(value * 100) / 100;
</script>

<details class="fold" open>
  <summary>{m.mesa.light.title}</summary>
  <div class="group">
    <label class="cell">{m.mesa.light.ambient}
      <select class="field-ink" value={scene.ambient} onchange={(event) => live.change({ ...scene, ambient: event.currentTarget.value as Ambient })}>{#each AMBIENTS as kind (kind)}<option value={kind}>{m.mesa.light[kind]}</option>{/each}</select>
    </label>
    <label class="tick"><input type="checkbox" class="checkbox" checked={map.fog} onchange={(event) => live.setMap(map.id, { fog: event.currentTarget.checked })} />{m.mesa.light.fog}</label>
    <p class="text-ink-soft">{m.mesa.light.fogHint}</p>
    {#if clearing}
      <div class="panel grid gap-2" role="alert"><p>{m.mesa.sight.clearConfirm}</p>
        <div class="flex gap-2"><button type="button" class="btn-ink" onclick={() => { live.setMap(map.id, { epoch: map.epoch + 1 }); clearing = false; }}>{m.mesa.sight.clearDo}</button><button type="button" class="btn-quiet" onclick={() => (clearing = false)}>{m.common.cancel}</button></div>
      </div>
    {:else if map.fog}<button type="button" class="btn-quiet" onclick={() => (clearing = true)}><Icon name="restart" />{m.mesa.sight.clear}</button>{/if}
  </div>
</details>
<details class="fold" open>
  <summary>{m.mesa.sight.title}</summary>
  <div class="group">
    <p class="flex gap-2"><Icon name="lock" class="mt-1 shrink-0" /><span>{m.mesa.sight.kept}</span></p>
    <p class="flex gap-2"><Icon name="warning" class="mt-1 shrink-0" /><span>{m.mesa.sight.open}</span></p>
    <p class="font-bold">{m.mesa.sight.advice}</p>
  </div>
</details>
<details class="fold">
  <summary>{m.mesa.grid.title}</summary>
  <div class="group">
    <p>{m.mesa.grid.hint}</p>
    <div class="flex flex-wrap items-end gap-2">
      <label class="cell">{m.mesa.grid.cells}
        <select class="field-ink" bind:value={gridCells}>{#each [1, 2, 3, 5, 10] as count (count)}<option value={count}>{count} × {count}</option>{/each}</select>
      </label>
      <button type="button" class={marking ? 'btn-gold' : 'btn-quiet'} aria-pressed={marking} onclick={onMark}><Icon name="focus" />{m.mesa.grid.mark}</button>
    </div>
    <div class="numbers">
      <NumberField label={m.mesa.grid.across} value={hundredth(map.width / scene.grid.size)} min={1} max={400} step={0.1} onSet={(count) => setGrid({ size: hundredth(map.width / count) })} />
      <NumberField label={m.mesa.grid.feet} value={scene.grid.feet} min={1} max={100000} step={1} whole onSet={(feet) => setGrid({ feet })} />
      <NumberField label={m.mesa.grid.right} value={scene.grid.x} min={-8192} max={8192} step={1} onSet={(x) => setGrid({ x })} />
      <NumberField label={m.mesa.grid.below} value={scene.grid.y} min={-8192} max={8192} step={1} onSet={(y) => setGrid({ y })} />
    </div>
    <label class="tick"><input type="checkbox" class="checkbox" bind:checked={showGrid} />{m.mesa.grid.show}</label>
  </div>
</details>
<details class="fold">
  <summary>{m.mesa.play.title}</summary>
  <div class="group">
    <label class="tick"><input type="checkbox" class="checkbox" checked={live.table.locked} onchange={(event) => live.setTable({ locked: event.currentTarget.checked })} />{m.mesa.tokens.lockAll}</label>
    <label class="cell">{m.mesa.diagonals.label}
      <select class="field-ink" value={live.table.diagonals} onchange={(event) => live.setTable({ diagonals: event.currentTarget.value as Diagonals })}>
        {#each DIAGONALS as kind (kind)}<option value={kind}>{m.mesa.diagonals[kind]}</option>{/each}
      </select>
      <small>{m.mesa.diagonals.hint}</small>
    </label>
  </div>
</details>
<details class="fold">
  <summary>{m.mesa.notes.title}</summary>
  <div class="group">
    <textarea class="field-ink w-full" rows="5" maxlength="10000" aria-label={m.mesa.notes.title} value={live.secret.notes} onchange={(event) => live.setSecret({ notes: event.currentTarget.value })}></textarea>
    <p class="text-ink-soft">{m.mesa.notes.hint}</p>
  </div>
</details>

<style>
  .fold:first-of-type { border-top: 0; }
  .group { display: grid; gap: 0.625rem; }
  .cell { display: grid; gap: 0.125rem; min-width: 0; }
  .cell small { color: var(--ink-soft); font-size: 0.9375rem; }
  .numbers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; align-items: end; }
  .tick { display: flex; align-items: center; gap: 0.625rem; min-height: 2.75rem; }
  .field-ink { width: 100%; min-width: 0; }
</style>
