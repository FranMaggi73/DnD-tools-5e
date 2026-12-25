<script lang="ts">
  import { m } from '$lib/i18n';
  import { diceInText } from '$lib/rules/dice';
  import { emphasized } from '$lib/utils/catalogBlocks';
  import { dice, roll } from '$lib/stores/dice.svelte';
  interface Props {
    text: string;
    /** Nombre de la acción: acompaña al resultado. */
    label?: string;
    /** El mismo nombre como se lee en la pantalla, si está traducido. A la mesa va `label`. */
    shown?: string;
    author?: string;
    secret?: boolean;
    /** Tira el doble de dados. No cambia la tirada de ataque. */
    critical?: boolean;
    /** Botones más grandes, para quien tira desde el celular en su turno. */
    large?: boolean;
  }

  let { text, label = '', shown = label, author = '', secret = false, critical = false, large = false }: Props = $props();
  /** Las tiradas se buscan sin las marcas de énfasis, que después se dibujan. */
  let parts = $derived(emphasized(text, diceInText));
  const action = (kind: string, formula: string) => {
    const { attackFor, attackFormula, diceFor, diceFormula } = m.rules.roll;
    if (kind === 'attack') return shown ? attackFor(shown, formula) : attackFormula(formula);
    return shown ? diceFor(shown, formula) : diceFormula(formula);
  };
  /** El nombre de la acción va como está; lo que le agrega la app, en el idioma de quien lee. */
  const title = (kind: string) => (kind === 'attack' ? { kind: 'action' as const, key: label } : critical ? { kind: 'critical' as const, key: label } : label);
  const formula = (part: { formula: string; kind: string }) => (critical && part.kind === 'dice' ? part.formula.replace(/(\d+)d/g, (_, count) => `${2 * Number(count)}d`) : part.formula);
</script>

{#each parts as part}{#if part.formula && dice.campaignId}<button
    type="button"
    class={['roll-inline', large && 'large']}
    title={part.kind === 'attack' ? m.rules.roll.attack : m.rules.roll.dice}
    aria-label={action(part.kind, formula(part))}
    onclick={() => roll(formula(part), title(part.kind), { author, secret, shown })}
    >{part.text}</button
  >{:else if part.bold || part.italic}<span class={[part.bold && 'font-bold', part.italic && 'italic']}>{part.text}</span>{:else}{part.text}{/if}{/each}

<style>
  .roll-inline { display: inline; padding: 0.125rem 0.4375rem; border: 1px solid var(--rule-strong); border-radius: 0.375rem; background: var(--parchment-light); font-weight: 700; white-space: nowrap; }
  .large { display: inline-flex; align-items: center; justify-content: center; min-width: 2.75rem; min-height: 2.75rem; margin-block: 0.125rem; }
  .roll-inline:hover { background: var(--gold); }
  .roll-inline:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
</style>
