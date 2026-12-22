<script lang="ts">
  import { diceInText } from '$lib/rules/dice';
  import { dice, roll } from '$lib/stores/dice.svelte';
  interface Props {
    text: string;
    /** Nombre de la acción: acompaña al resultado. */
    label?: string;
    author?: string;
    secret?: boolean;
  }

  let { text, label = '', author = '', secret = false }: Props = $props();
  let parts = $derived(diceInText(text));
</script>

{#each parts as part}{#if part.formula && dice.campaignId}<button
      type="button"
      class="roll-inline"
      title={part.kind === 'attack' ? 'Tirar ataque' : 'Tirar dados'}
      aria-label={`Tirar ${part.kind === 'attack' ? 'ataque' : 'dados'}${label ? ` de ${label}` : ''}: ${part.formula}`}
      onclick={() => roll(part.formula, `${label}${part.kind === 'attack' ? ' (ataque)' : ''}`.trim(), { author, secret })}
      >🎲 {part.text}</button
    >{:else}{part.text}{/if}{/each}

<style>
  .roll-inline {
    display: inline;
    padding: 0.05rem 0.35rem;
    border: 1px solid #8b4513;
    border-radius: 0.375rem;
    background: rgba(218, 165, 32, 0.25);
    font-weight: 700;
    white-space: nowrap;
  }
  .roll-inline:hover { background: rgba(218, 165, 32, 0.5); }
  .roll-inline:focus-visible { outline: 2px solid #654321; outline-offset: 1px; }
</style>
