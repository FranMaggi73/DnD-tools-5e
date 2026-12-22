<script lang="ts">
  import { conditionLabel, type CharacterRules } from '$lib/rules/2024';
  import StatusChip from './StatusChip.svelte';
  interface Props {
    conditions: string[];
    rules: Pick<CharacterRules, 'lifeState' | 'concentration' | 'exhaustion' | 'heroicInspiration'>;
    /** Texto para cuando no hay nada que mostrar. */
    empty?: string;
  }

  let { conditions, rules, empty = '' }: Props = $props();
  const lifeLabels = { alive: 'Vivo', unconscious: 'Inconsciente', stable: 'Estable', dead: 'Muerto' };
  let none = $derived(!conditions.length && rules.lifeState === 'alive' && !rules.concentration && !rules.exhaustion && !rules.heroicInspiration);
</script>

{#if !none || empty}
  <div class="flex flex-wrap items-center gap-1.5">
    {#if rules.lifeState !== 'alive'}<StatusChip label={lifeLabels[rules.lifeState]} icon="skull" tone={rules.lifeState === 'stable' ? 'plain' : 'severe'} />{/if}
    {#if rules.concentration}<StatusChip label={rules.concentration} icon="focus" title={`Concentración: ${rules.concentration}`} />{/if}
    {#each conditions as condition}<StatusChip label={conditionLabel(condition)} />{/each}
    {#if rules.exhaustion}<StatusChip label={`Agotamiento ${rules.exhaustion}: −${2 * rules.exhaustion} al d20`} />{/if}
    {#if rules.heroicInspiration}<StatusChip label="Inspiración" icon="spark" title="Inspiración heroica disponible" />{/if}
    {#if none}<span class="text-ink-soft">{empty}</span>{/if}
  </div>
{/if}
