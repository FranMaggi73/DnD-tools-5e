<script lang="ts" module>
  /** Lo que acompaña al próximo golpe. Lo comparten los ataques de una misma lista. */
  export interface Strike {
    /** Lo que se suma al daño de ese golpe: furia, ataque furtivo, el dado de un conjuro. */
    extra: string;
    critical: boolean;
    error: string;
  }
</script>

<script lang="ts">
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { damageRoll, damageText, type Damage } from '$lib/rules/attacks';
  import { dice, roll } from '$lib/stores/dice.svelte';
  import { singleTap } from '$lib/utils/singleTap';
  interface Props {
    damage: Damage;
    type: string;
    /** Como está guardado: así va a la mesa. */
    name: string;
    /** Como se lee en la pantalla. */
    shown: string;
    author: string;
    strike: Strike;
    twoHanded?: boolean;
    canRoll?: boolean;
    /** Lo que se resiste con una salvación no tiene crítico. */
    canCrit?: boolean;
  }

  let { damage, type, name, shown, author, strike = $bindable(), twoHanded = false, canRoll = true, canCrit = true }: Props = $props();
  let critical = $derived(canCrit && strike.critical);
  let total = $derived.by(() => {
    try { return damageRoll(damage, strike.extra, critical); } catch { return damageRoll(damage, '', critical); }
  });
  const tap = singleTap();
  function hit() {
    if (!tap()) return;
    strike.error = '';
    try {
      const { formula } = damageRoll(damage, strike.extra, critical);
      if (!formula) return;
      roll(formula, { kind: 'damage', key: name, type, twoHanded, critical }, { author });
      if (canCrit) strike.critical = false;
    } catch (cause) {
      strike.error = errorText(cause, m.characters.attacks.rollFailed);
    }
  }
</script>

{#if canRoll && dice.campaignId && total.formula}
  <button type="button" class={['damage', critical && 'critical']} onclick={hit} aria-label={(twoHanded ? m.characters.attacks.rollTwoHanded : m.characters.attacks.roll)(shown, total.formula)}>{total.formula.replace(/([+-])/g, ' $1 ').replace(/-/g, '−')}{#if twoHanded}<small>{` ${m.characters.attacks.twoHanded}`}</small>{/if}</button>
{:else}<span class="flat"><strong>{total.formula ? damageText(damage) : total.flat}</strong>{#if twoHanded}<small>{` ${m.characters.attacks.twoHanded}`}</small>{/if}</span>{/if}

<style>
  .damage { min-height: 2.25rem; padding: 0.125rem 0.75rem; border: 1px solid var(--rule-strong); border-radius: 0.5rem; background: var(--parchment-light); font-weight: 700; }
  .damage:hover { background: var(--gold); }
  .damage:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .damage.critical { border-color: var(--hurt); box-shadow: inset 0 0 0 1px var(--hurt); }
  small { font-size: inherit; font-weight: 400; }
  .flat { display: inline-flex; align-items: center; gap: 0.25rem; min-height: 2.25rem; }
  @media (max-width: 1023px) { .damage { min-height: 2.75rem; } }
</style>
