<script lang="ts">
  import { m } from '$lib/i18n';
  import { fighterName } from '$lib/api/catalogText';
  import CombatantSheetModal from '$lib/components/CombatantSheetModal.svelte';
  import CharacterPlayModal from '$lib/components/CharacterPlayModal.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import QuickActions from '$lib/components/QuickActions.svelte';
  import SummonModal from '$lib/components/SummonModal.svelte';
  import { conditionLabel } from '$lib/rules/2024';
  import type { MapAction } from '$lib/rules/mapActions';
  import { publicState, STATE_LABELS, type PublicCombatant } from '$lib/rules/tablePlay';
  import type { Combatant } from '$lib/types';
  import CreatureActions from './CreatureActions.svelte';
  import type { Doer } from './aim.svelte';
  import type { Fight } from './fight.svelte';
  import type { Fighter } from './onMap';
  interface Props { fight: Fight; fighter: Fighter; onAim: (by: Doer, action: MapAction) => void; onClose: () => void }

  // Lo que se abre al tocar la ficha de alguien que está peleando: cómo está y, si es de quien mira, lo que puede hacer.
  let { fight, fighter, onAim, onClose }: Props = $props();
  let sheet = $state(false);
  let character = $derived(fight.characters.find(({ id }) => id === fighter.characterId));
  let own = $derived(fight.isDM || (!!character && character.userId === fight.uid) || (!!fight.mine && fighter.allyId === fight.mine.id));
  let life = $derived(character && !fight.isDM ? character : fighter);
  let shape = $derived('state' in fighter && fighter.state ? fighter.state : publicState(fighter as Combatant));
  let hidden = $derived('hidden' in fighter && !!fighter.hidden);
  let out = $derived(['down', 'unconscious', 'stable', 'dead'].includes(shape));
  let by = $derived<Doer>({ fighterId: fighter.id, name: fighter.name, characterId: fighter.characterId || '', secret: hidden });
  const other = (): MapAction => ({ name: 'Ataque', shown: m.table.other, bonus: null, save: null, onSave: null, damage: [], range: null, area: null });
</script>

<section class="parchment-sheet" aria-label={fighterName(fighter)}>
  <header>
    <div>
      <h2>{fighterName(fighter)}</h2>
      <p>{life.currentHp !== null && life.maxHp !== null ? m.combat.hpOf(life.currentHp, life.maxHp) : STATE_LABELS[shape]}{#if fighter.conditions.length} · {fighter.conditions.map(conditionLabel).join(m.combat.separator)}{/if}</p>
    </div>
    {#if own && (character || fighter.monsterSlug)}<button type="button" class="btn-quiet" onclick={() => (sheet = true)}><Icon name="sheet" />{m.table.sheet}</button>{/if}
    <button type="button" class="btn-icon" aria-label={m.common.close} onclick={onClose}><Icon name="close" /></button>
  </header>
  {#if own && out}<p class="text-ink-soft">{m.table.cannotAct(STATE_LABELS[shape])}</p>
  {:else if own}
    <!-- Transformado, ataca como la bestia. -->
    {#if character?.build?.form}<CreatureActions slug={character.build.form.slug} author={fighter.name} secret={hidden} onAim={(action) => onAim(by, action)} />{/if}
    {#if character}<QuickActions {character} onAim={(action) => onAim(by, action)} />
    {:else if fighter.monsterSlug}<CreatureActions slug={fighter.monsterSlug} author={fighter.name} secret={hidden} onAim={(action) => onAim(by, action)} />{/if}
    <button type="button" class="btn-quiet" onclick={() => onAim(by, other())}><Icon name="swords" />{m.table.other}</button>
  {/if}
</section>

{#if sheet}
  {#if character}<CharacterPlayModal {character} fighter={fighter as PublicCombatant} currentId={fight.turnId} round={fight.round} onClose={() => (sheet = false)} />
  {:else if fight.isDM}<CombatantSheetModal combatant={fighter as Combatant} currentId={fight.turnId} round={fight.round} onClose={() => (sheet = false)} />
  {:else}<SummonModal fighter={fighter as PublicCombatant} onClose={() => (sheet = false)} />{/if}
{/if}

<style>
  section { display: grid; gap: 0.5rem; padding: 0.75rem; min-width: 0; color: var(--ink); }
  header { display: flex; align-items: flex-start; gap: 0.25rem; }
  header > div { flex: 1; min-width: 0; }
  h2 { font-family: inherit; font-size: 1.25rem; font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; }
</style>
