<script lang="ts">
  import { m } from '$lib/i18n';
  import Icon from '$lib/components/Icon.svelte';
  import { SIZES, snap, type Size, type Token } from '$lib/mesa/scene';
  import GlowFields from './GlowFields.svelte';
  import NumberField from './NumberField.svelte';
  import { CREATURE_SIZES } from '$lib/rules/creatures';
  import type { LiveMap } from './live.svelte';
  import { api } from '$lib/api/api';
  import { fighterOf } from './onMap';
  import type { Fight } from './fight.svelte';
  interface Props { live: LiveMap; fight: Fight; /** Sumarla al combate en curso. */ onJoin: () => void; token: Token; /** Los pies que dice la ficha; null si nombra la visión y no dice cuánto. */ checked?: number | null; onClose: () => void }
  let { live, fight, onJoin, token, checked, onClose }: Props = $props();

  let scene = $derived(live.scene!);
  let fighter = $derived(fighterOf(token, fight.combatants));
  /** Si está peleando, se oculta en los dos lados a la vez. */
  function hide() {
    if (!fighter) { edit({ hidden: !token.hidden }); return; }
    const { id, hideStats = false, notes = '' } = fighter;
    fight.run(() => api.setCombatVisibility(id, { hidden: !token.hidden, hideStats, notes }));
  }
  const edit = (patch: Partial<Token>) => live.change({ ...scene, tokens: scene.tokens.map((entry) => (entry.id === token.id ? { ...entry, ...patch } : entry)) });
</script>

<section>
  <div class="flex items-center justify-between gap-2"><h2 class="group-title !mb-0 font-body">{token.name}</h2><button type="button" class="btn-icon" aria-label={m.mesa.tokens.unselect} onclick={onClose}><Icon name="close" /></button></div>
  {#if token.userId}<p class="text-ink-soft">{m.mesa.tokens.ofPlayer}</p>{/if}
  <div class="two">
    <button type="button" class={token.hidden ? 'btn-gold' : 'btn-quiet'} aria-pressed={!!token.hidden} disabled={!!fighter && fight.busy} onclick={hide}><Icon name={token.hidden ? 'hidden' : 'eye'} />{token.hidden ? m.mesa.tokens.hidden : m.mesa.tokens.visible}</button>
    <button type="button" class={token.locked ? 'btn-gold' : 'btn-quiet'} aria-pressed={!!token.locked} onclick={() => edit({ locked: !token.locked })}><Icon name="lock" />{token.locked ? m.mesa.tokens.locked : m.mesa.tokens.lock}</button>
  </div>
  {#if fight.encounter}
    {#if fighter}<p class="text-ink-soft">{m.table.fighting}</p>{:else}<button type="button" class="btn-quiet w-full" onclick={onJoin}><Icon name="swords" />{m.table.join}</button>{/if}
  {/if}
  <label class="cell">{m.mesa.tokens.name}<input class="field-ink" maxlength="40" value={token.name} onchange={(event) => { const name = event.currentTarget.value.trim(); if (name) edit({ name }); else event.currentTarget.value = token.name; }} /><small>{m.mesa.tokens.nameHint}</small></label>
  <div class="row">
    <label class="cell">{m.mesa.tokens.size}
      <select class="field-ink" value={token.size} onchange={(event) => { const size = event.currentTarget.value as Size; edit({ size, ...snap(token, size) }); }}>{#each Object.keys(SIZES) as size (size)}<option value={size}>{CREATURE_SIZES[size[0].toUpperCase() + size.slice(1)]}</option>{/each}</select>
    </label>
    <label class="cell">{m.mesa.color}<input type="color" value={token.color} onchange={(event) => edit({ color: event.currentTarget.value })} /></label>
  </div>
  <NumberField label={m.mesa.tokens.darkvision} value={token.darkvision} min={0} max={1000} whole onSet={(darkvision) => edit({ darkvision })} />
  {#if checked !== undefined}<p class={checked === null ? 'notice' : 'text-ink-soft'}>{checked === null ? m.mesa.tokens.darkvisionUnknown : m.mesa.tokens.darkvisionFrom(checked)}</p>{/if}
  <label class="tick"><input type="checkbox" class="checkbox" checked={!!token.light} onchange={(event) => edit({ light: event.currentTarget.checked ? { bright: 20, dim: 20, color: '#ffc880' } : undefined })} />{m.mesa.tokens.carries}</label>
  {#if token.light}<GlowFields glow={token.light} onSet={(patch) => edit({ light: { ...token.light!, ...patch } })} />{/if}
  <button type="button" class="btn-quiet w-full" onclick={() => { live.change({ ...scene, tokens: scene.tokens.filter(({ id }) => id !== token.id) }); onClose(); }}><Icon name="trash" />{m.mesa.tokens.remove}</button>
</section>

<style>
  section { display: grid; gap: 0.625rem; padding-bottom: 0.875rem; }
  .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
  .two button { padding-inline: 0.5rem; }
  .row { display: grid; grid-template-columns: minmax(0, 1fr) 5rem; gap: 0.5rem; }
  .cell { display: grid; gap: 0.125rem; min-width: 0; }
  .cell small { color: var(--ink-soft); font-size: 0.9375rem; }
  .tick { display: flex; align-items: center; gap: 0.625rem; min-height: 2.75rem; }
  .field-ink { width: 100%; min-width: 0; }
  input[type='color'] { width: 100%; height: 2.75rem; padding: 0.25rem; border: 1px solid var(--rule-strong); border-radius: 0.5rem; background: var(--parchment-light); }
</style>
