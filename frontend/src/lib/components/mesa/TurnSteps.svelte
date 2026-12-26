<script lang="ts">
  import { m } from '$lib/i18n';
  import Icon from '$lib/components/Icon.svelte';
  import { paceOf } from '$lib/mesa/measure';
  interface Props {
    name: string;
    /** Los pies que ya se movió en este turno. */
    used: number;
    speed: number | null;
    /** Es el turno de quien mira. */
    mine: boolean;
    onAct: () => void;
    onCenter: () => void;
    onRoute: () => void;
    onBack: () => void;
    onForget: () => void;
  }

  // Lo que se movió quien tiene el turno. Se avisa al pasarse; decide la mesa.
  let { name, used, speed, mine, onAct, onCenter, onRoute, onBack, onForget }: Props = $props();
  let pace = $derived(speed === null ? null : paceOf(used, speed));
  let text = $derived.by(() => {
    if (speed === null || !pace) return m.table.movedUnknown(used);
    if (pace === 'walk') return m.table.moved(used, speed, speed - used);
    return pace === 'dash' ? m.table.movedDash(used, speed * 2) : m.table.movedOver(used, speed * 2);
  });
</script>

<div class="parchment-sheet">
  <p role="status" class:over={pace === 'beyond'}>{#if pace === 'beyond'}<Icon name="warning" /> {/if}<strong>{mine ? m.table.yourMove : name}</strong> {text}</p>
  <span>
    <button type="button" class="btn-quiet first" aria-label={m.table.actionsOf(name)} onclick={onAct}><Icon name="swords" />{m.table.actions}</button>
    <button type="button" class="btn-quiet" onclick={onCenter}><Icon name="focus" />{m.table.center}</button>
    <button type="button" class="btn-quiet" onclick={onRoute}><Icon name="route" />{m.table.tryMove}</button>
    {#if used}
      <button type="button" class="btn-quiet" onclick={onBack}><Icon name="undo" />{m.table.moveBack}</button>
      <button type="button" class="btn-quiet" title={m.table.forgetHint} onclick={onForget}>{m.table.forget}</button>
    {/if}
  </span>
</div>

<style>
  div { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 0.75rem; padding: 0.25rem 0.75rem; }
  p { flex: 1 1 14rem; padding-block: 0.25rem; }
  .over { color: #8c1c13; font-weight: 700; }
  span { display: flex; flex-wrap: wrap; }
  .first { background: var(--gold); color: var(--ink); font-weight: 700; }
  span button { padding-inline: 0.5rem; }
</style>
