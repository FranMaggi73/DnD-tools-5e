<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName } from '$lib/api/catalogText';
  import { conditionLabel, type CharacterRules } from '$lib/rules/2024';
  import StatusChip from './StatusChip.svelte';
  interface Props {
    conditions: string[];
    rules: Pick<CharacterRules, 'lifeState' | 'concentration' | 'exhaustion' | 'heroicInspiration'>;
    /** Texto para cuando no hay nada que mostrar. */
    empty?: string;
  }

  let { conditions, rules, empty = '' }: Props = $props();
  let spell = $derived(catalogName('spells', rules.concentration));
  let none = $derived(!conditions.length && rules.lifeState === 'alive' && !rules.concentration && !rules.exhaustion && !rules.heroicInspiration);
</script>

{#if !none || empty}
  <div class="flex flex-wrap items-center gap-1.5">
    {#if rules.lifeState !== 'alive'}<StatusChip label={m.rules.lifeState[rules.lifeState]} icon="skull" tone={rules.lifeState === 'stable' ? 'plain' : 'severe'} />{/if}
    {#if rules.concentration}<StatusChip label={spell} icon="focus" title={m.rules.chips.concentration(spell)} />{/if}
    {#each conditions as condition}<StatusChip label={conditionLabel(condition)} />{/each}
    {#if rules.exhaustion}<StatusChip label={m.rules.chips.exhaustion(rules.exhaustion, 2 * rules.exhaustion)} />{/if}
    {#if rules.heroicInspiration}<StatusChip label={m.rules.chips.inspiration} icon="spark" title={m.rules.chips.inspirationReady} />{/if}
    {#if none}<span class="text-ink-soft">{empty}</span>{/if}
  </div>
{/if}
