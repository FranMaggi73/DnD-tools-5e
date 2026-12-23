<script lang="ts">
  import { diceInText } from '$lib/rules/dice';
  import { dice, roll } from '$lib/stores/dice.svelte';
  interface Props {
    text: string;
    /** Nombre de la acción: acompaña al resultado. */
    label?: string;
    author?: string;
    secret?: boolean;
    /** Tira el doble de dados. No cambia la tirada de ataque. */
    critical?: boolean;
    /** Botones más grandes, para quien tira desde el celular en su turno. */
    large?: boolean;
  }

  let { text, label = '', author = '', secret = false, critical = false, large = false }: Props = $props();
  let parts = $derived(diceInText(text));
  const formula = (part: { formula: string; kind: string }) => (critical && part.kind === 'dice' ? part.formula.replace(/(\d+)d/g, (_, count) => `${2 * Number(count)}d`) : part.formula);
</script>

{#each parts as part}{#if part.formula && dice.campaignId}<button
    type="button"
    class={['roll-inline', large && 'large']}
    title={part.kind === 'attack' ? 'Tirar ataque' : 'Tirar dados'}
    aria-label={`Tirar ${part.kind === 'attack' ? 'ataque' : 'dados'}${label ? ` de ${label}` : ''}: ${formula(part)}`}
    onclick={() => roll(formula(part), `${label}${part.kind === 'attack' ? ' (ataque)' : critical ? ' (crítico)' : ''}`.trim(), { author, secret })}
    >{part.text}</button
  >{:else}{part.text}{/if}{/each}

<style>
  .roll-inline { display: inline; padding: 0.125rem 0.4375rem; border: 1px solid var(--rule-strong); border-radius: 0.375rem; background: var(--parchment-light); font-weight: 700; white-space: nowrap; }
  .large { display: inline-flex; align-items: center; justify-content: center; min-width: 2.75rem; min-height: 2.75rem; margin-block: 0.125rem; }
  .roll-inline:hover { background: var(--gold); }
  .roll-inline:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
</style>
