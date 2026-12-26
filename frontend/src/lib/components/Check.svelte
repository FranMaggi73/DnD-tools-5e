<script lang="ts">
  import { m } from '$lib/i18n';
  import { formatModifier } from '$lib/types';
  import type { DiceRoll } from '$lib/rules/dice';
  import { shownRollLabel, type RollWhat } from '$lib/rules/rollLabel';
  import { singleTap } from '$lib/utils/singleTap';
  import { rollCheck } from '$lib/stores/dice.svelte';
  interface Props {
    what: RollWhat;
    bonus: number;
    /** Sin quien tire, el valor es solo de lectura. */
    author?: string | null;
    trained?: boolean;
    /** Más angosto en el celular, para las listas de dos columnas. */
    compact?: boolean;
    onRoll?: (result: DiceRoll) => void;
  }

  const tap = singleTap();
  function check() {
    if (!tap()) return;
    const result = rollCheck(what, bonus, { author: author! });
    if (result) onRoll?.(result);
  }
  let { what, bonus, author = null, trained = false, compact = false, onRoll }: Props = $props();
</script>

<!-- El borde avisa que el valor se puede tocar para tirar. -->
{#if author !== null}
  <button type="button" class="check" class:trained class:compact data-roll aria-label={m.rolls.tray.rollFor(shownRollLabel(what), formatModifier(bonus))} onclick={check}>{formatModifier(bonus)}</button>
{:else}<span class="check plain" class:trained class:compact>{formatModifier(bonus)}</span>{/if}

<style>
  .check {
    display: inline-grid;
    place-items: center;
    min-width: 3rem;
    min-height: 2.25rem;
    padding-inline: 0.5rem;
    border: 1px solid var(--rule-strong);
    border-radius: 0.5rem;
    background: var(--parchment-light);
    color: var(--ink);
    font-size: 1.125rem;
    font-weight: 500;
    line-height: 1;
    transition: background-color 0.15s;
  }
  .trained { font-weight: 800; }
  button.trained { border-color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }
  button.check:hover { background: var(--gold); }
  button.check:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .plain { min-height: 0; min-width: 2.5rem; padding: 0.25rem 0; border: 0; background: none; }
  @media (max-width: 1023px) { button.check { min-height: 2.75rem; } }
  @media (max-width: 479px) { .compact { min-width: 2.5rem; padding-inline: 0.25rem; } }
</style>
