<script lang="ts">
  import type { PublicCombatant } from '$lib/rules/tablePlay';
  import { conditionLabel } from '$lib/rules/2024';
  import FighterRow from './FighterRow.svelte';
  import Icon from './Icon.svelte';
  import StatusChip from './StatusChip.svelte';
  interface Props {
    canViewSheet?: boolean;
    fighter: PublicCombatant;
    current?: boolean;
    onViewSheet?: () => void;
  }

  let { canViewSheet = false, fighter, current = false, onViewSheet }: Props = $props();
</script>

{#snippet chips()}{#each fighter.conditions as condition}<StatusChip label={conditionLabel(condition)} />{/each}{/snippet}
{#snippet extra()}
  <button type="button" class="btn-ink w-full sm:w-auto" aria-label={`Ver ficha de ${fighter.name} y tirar`} onclick={() => onViewSheet?.()}><Icon name="d20" />Mi ficha y tiradas</button>
{/snippet}

<FighterRow
  id={fighter.id}
  name={fighter.name}
  hero={!!fighter.characterId}
  {current}
  mine={canViewSheet}
  initiative={fighter.initiative}
  armorClass={fighter.armorClass}
  currentHp={fighter.currentHp}
  maxHp={fighter.maxHp}
  down={fighter.currentHp !== null && fighter.currentHp <= 0}
  chips={fighter.conditions.length ? chips : undefined}
  extra={canViewSheet && current ? extra : undefined}
/>
