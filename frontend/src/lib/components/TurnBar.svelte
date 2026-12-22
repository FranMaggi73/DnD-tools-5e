<script lang="ts">
  import { untrack } from 'svelte';
  interface Props {
    round: number;
    current: string;
    next?: string;
    /** El turno actual es del personaje de quien mira. */
    mine?: boolean;
    mineNext?: boolean;
    turnKey?: string;
    canAdvance?: boolean;
    busy?: boolean;
    onNext?: () => void;
    onRestart?: () => void;
  }

  let { round, current, next = '', mine = false, mineNext = false, turnKey = '', canAdvance = false, busy = false, onNext, onRestart }: Props = $props();

  // Un aviso por turno propio: vibra en el celular y cambia el título de la pestaña.
  $effect(() => {
    turnKey;
    if (!mine) return;
    untrack(() => { try { navigator.vibrate?.([120, 80, 120]); } catch {} });
  });
</script>

<div class="turn-bar" class:mine>
  <div class="flex-1 min-w-0" role="status">
    <p class="text-xs opacity-80">Ronda {round}</p>
    <p class="font-medieval font-bold text-lg sm:text-xl leading-tight truncate">{mine ? '⚔️ ¡Es tu turno!' : current || 'Turno en curso'}</p>
    {#if mineNext}<p class="text-sm font-semibold">Preparate: después te toca a vos.</p>
    {:else if next}<p class="text-sm opacity-80 truncate">Sigue: {next}</p>{/if}
  </div>
  {#if canAdvance}
    <div class="flex items-center gap-1 shrink-0">
      <button type="button" class="btn btn-ghost btn-sm btn-circle text-lg" title="Volver a la ronda 1, desde la iniciativa más alta" aria-label="Volver a la ronda 1, desde la iniciativa más alta" disabled={busy} onclick={() => onRestart?.()}>↺</button>
      <button type="button" class="btn btn-dnd" disabled={busy} onclick={() => onNext?.()}>Siguiente turno</button>
    </div>
  {/if}
</div>

<style>
  .turn-bar {
    position: sticky;
    top: 3.5rem;
    z-index: 25;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.75rem;
    padding: 0.625rem 0.875rem;
    border: 2px solid #daa520;
    border-radius: 0.5rem;
    background: #2c1810;
    color: #f5e9d0;
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
  }
  .turn-bar.mine { background: #daa520; color: #2c1810; }
  @media (min-width: 640px) { .turn-bar { top: 4rem; } }
  @media (min-width: 1024px) { .turn-bar { top: 5rem; } }
</style>
