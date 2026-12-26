<script lang="ts">
  import { m } from '$lib/i18n';
  import { fighterName } from '$lib/api/catalogText';
  import { STATE_LABELS, type PublicCombatant } from '$lib/rules/tablePlay';
  import { conditionLabel } from '$lib/rules/2024';
  import FighterRow from './FighterRow.svelte';
  import Icon from './Icon.svelte';
  import StatusChip from './StatusChip.svelte';
  interface Props {
    canViewSheet?: boolean;
    fighter: PublicCombatant;
    current?: boolean;
    /** Al costado del mapa. */
    narrow?: boolean;
    /** La trajo quien mira: puede abrir su ficha y tirar sus ataques. */
    summoned?: boolean;
    onViewSheet?: () => void;
  }

  let { canViewSheet = false, fighter, current = false, narrow = false, summoned = false, onViewSheet }: Props = $props();
  let state = $derived(fighter.state);
  let fallen = $derived(!!state && ['unconscious', 'stable', 'dead'].includes(state));
</script>

{#snippet chips()}{#if state && fallen}<StatusChip label={STATE_LABELS[state]} icon="skull" tone={state === 'stable' ? 'plain' : 'severe'} />{/if}{#each fighter.conditions as condition}<StatusChip label={conditionLabel(condition)} />{/each}{/snippet}
{#snippet extra()}
  <button type="button" class="btn-ink w-full sm:w-auto" aria-label={m.combat.card.openAndRoll(fighterName(fighter))} onclick={() => onViewSheet?.()}><Icon name="d20" />{summoned ? m.combat.card.summonSheet : m.combat.card.ownSheet}</button>
{/snippet}

<FighterRow
  id={fighter.id}
  name={fighterName(fighter)}
  hero={!!fighter.characterId || !!fighter.allyId}
  ally={fighter.allyName}
  {current}
  {narrow}
  mine={canViewSheet}
  initiative={fighter.initiative}
  armorClass={fighter.armorClass}
  currentHp={fighter.currentHp}
  maxHp={fighter.maxHp}
  status={state && !fallen ? STATE_LABELS[state] : ''}
  down={state ? fallen || state === 'down' : fighter.currentHp !== null && fighter.currentHp <= 0}
  dead={state === 'dead'}
  chips={fallen || fighter.conditions.length ? chips : undefined}
  extra={(canViewSheet && current) || (summoned && fighter.monsterSlug) ? extra : undefined}
/>
