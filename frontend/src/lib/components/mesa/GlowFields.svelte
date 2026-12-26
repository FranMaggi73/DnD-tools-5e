<script lang="ts" module>
  /** Lo que alumbra cada una según el SRD 5.2.1, equipo de aventuras. En pies: brillante, y tenue más allá. */
  const PRESETS = { candle: { bright: 5, dim: 5 }, torch: { bright: 20, dim: 20 }, lamp: { bright: 15, dim: 30 }, lantern: { bright: 30, dim: 30 } };
  type Preset = keyof typeof PRESETS;
</script>

<script lang="ts">
  import { m } from '$lib/i18n';
  import type { Glow } from '$lib/mesa/scene';
  import NumberField from './NumberField.svelte';
  let { glow, onSet }: { glow: Glow; onSet: (patch: Partial<Glow>) => void } = $props();
</script>

<div class="flex flex-wrap gap-1.5" role="group" aria-label={m.mesa.light.preset}>
  {#each Object.keys(PRESETS) as key (key)}
    <button type="button" class="preset" aria-pressed={glow.bright === PRESETS[key as Preset].bright && glow.dim === PRESETS[key as Preset].dim} onclick={() => onSet(PRESETS[key as Preset])}>{m.mesa.light.presets[key as Preset]}</button>
  {/each}
</div>
<div class="row">
  <NumberField label={m.mesa.light.bright} value={glow.bright} min={0} max={1000} whole onSet={(bright) => onSet({ bright })} />
  <NumberField label={m.mesa.light.dimMore} value={glow.dim} min={0} max={1000} whole onSet={(dim) => onSet({ dim })} />
</div>
<label class="cell">{m.mesa.color}<input type="color" value={glow.color ?? '#ffffff'} onchange={(event) => onSet({ color: event.currentTarget.value })} /></label>

<style>
  .preset { min-height: 2.5rem; padding: 0 0.75rem; border: 1px solid var(--rule-strong); border-radius: 0.5rem; }
  .preset[aria-pressed='true'] { background: var(--gold); font-weight: 700; }
  .preset:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
  .cell { display: grid; gap: 0.125rem; }
  input[type='color'] { width: 100%; height: 2.75rem; padding: 0.25rem; border: 1px solid var(--rule-strong); border-radius: 0.5rem; background: var(--parchment-light); }
</style>
