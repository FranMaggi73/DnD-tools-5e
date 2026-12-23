<script lang="ts">
  import { untrack } from 'svelte';
  interface Props {
    round: number;
    current: string;
    next?: string;
    /** El turno actual es del personaje de quien mira. */
    mine?: boolean;
    /** El turno es de su invocación y no del personaje. */
    summoned?: boolean;
    mineNext?: boolean;
    turnKey?: string;
    canAdvance?: boolean;
    busy?: boolean;
    /** Aviso para el DM sobre este turno. */
    note?: string;
    onNext?: () => void;
  }

  let { round, current, next = '', mine = false, summoned = false, mineNext = false, turnKey = '', canAdvance = false, busy = false, note = '', onNext }: Props = $props();

  // Un aviso por turno propio: vibra en el celular y cambia el título de la pestaña.
  $effect(() => {
    turnKey;
    if (!mine) return;
    untrack(() => { try { navigator.vibrate?.([120, 80, 120]); } catch {} });
  });
</script>

<div class="turn-bar" class:mine>
  <div class="flex-1 min-w-0" role="status">
    <p class="round">Ronda {round}</p>
    <p class="who">{mine ? (summoned ? `¡Mové a ${current}!` : '¡Es tu turno!') : current || 'Empieza el combate'}</p>
    {#if note}<p class="next">{note}</p>{/if}
    {#if mineNext}<p class="next font-bold">Preparate: después te toca a vos.</p>
    {:else if next}<p class="next truncate">Sigue {next}</p>{/if}
  </div>
  {#if canAdvance}
    <button type="button" class="btn-gold shrink-0" disabled={busy} onclick={() => onNext?.()}>Siguiente<span class="wide">&nbsp;turno</span></button>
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
    border-radius: 0.75rem;
    background: var(--leather);
    color: var(--parchment);
    box-shadow: 0 0 0 1px rgba(239, 224, 187, 0.22), 0 10px 24px rgba(0, 0, 0, 0.5);
  }
  .round, .next { font-size: 1rem; line-height: 1.3; opacity: 0.85; }
  .who { font-family: 'Cinzel', serif; font-size: 1.25rem; font-weight: 700; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .turn-bar.mine { background: var(--gold); color: var(--ink); }
  .turn-bar.mine :is(.round, .next) { opacity: 1; }
  .btn-gold { gap: 0; }
  /* En celulares angostos, el lugar es para el nombre. */
  @media (max-width: 479px) { .wide { display: none; } }
  @media (min-width: 640px) { .turn-bar { top: 4rem; padding-inline: 1rem; } .who { font-size: 1.625rem; } }
  @media (min-width: 1024px) { .turn-bar { top: 5rem; } }
</style>
