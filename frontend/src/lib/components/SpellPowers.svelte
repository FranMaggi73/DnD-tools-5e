<script lang="ts">
  import { m } from '$lib/i18n';
  import { classText } from '$lib/api/catalogText';
  import Rich from '$lib/i18n/Rich.svelte';
  import type { Sheet } from '$lib/rules/classes';
  import { formatModifier, type AbilityScores } from '$lib/types';
  import { spellPowers } from '$lib/utils/sheetLabels';

  let { sheet }: { sheet: Sheet & { abilityScores: AbilityScores } } = $props();
  let powers = $derived(spellPowers(sheet));
</script>

{#snippet figure(text: string)}<strong class="text-xl">{text}</strong>{/snippet}

{#each powers as { name, dc, bonus }}
  {#if powers.length > 1}<p><Rich parts={m.builder.spells.powers(classText(name), String(dc), formatModifier(bonus))} mark={figure} /></p>
  {:else}
    <p><Rich parts={m.builder.spells.saveDc(String(dc))} mark={figure} /></p>
    <p><Rich parts={m.builder.spells.attack(formatModifier(bonus))} mark={figure} /></p>
  {/if}
{/each}
