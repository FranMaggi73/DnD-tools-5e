<script lang="ts">
  import { m } from '$lib/i18n';
  import { fighterName } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import { PUBLIC_TITLE } from '$lib/api/combat';
  import type { ConditionName, HealthAction } from '$lib/rules/2024';
  import { stepText } from '$lib/rules/activity';
  import { savesOf } from '$lib/rules/rollRequest';
  import { combatActions } from '$lib/stores/combatActions.svelte';
  import { rollRequests } from '$lib/stores/rollRequests.svelte';
  import type { Character, Combatant } from '$lib/types';
  import { characterInCombat, isLinkedCharacter } from '$lib/utils/combatSheet';
  import AddCombatantModal from '$lib/components/AddCombatantModal.svelte';
  import CombatantCard from '$lib/components/CombatantCard.svelte';
  import CombatantSheetModal from '$lib/components/CombatantSheetModal.svelte';
  import CombatVisibilityModal from '$lib/components/CombatVisibilityModal.svelte';
  import ConditionModal from '$lib/components/ConditionModal.svelte';
  import Dialog from '$lib/components/Dialog.svelte';
  import EncounterDifficulty from '$lib/components/EncounterDifficulty.svelte';
  import GroupHealthModal from '$lib/components/GroupHealthModal.svelte';
  import HPModal from '$lib/components/HPModal.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import OwnSaves from '$lib/components/OwnSaves.svelte';
  import PartySummary from '$lib/components/PartySummary.svelte';
  import PublicCombatCard from '$lib/components/PublicCombatCard.svelte';
  import SummonModal from '$lib/components/SummonModal.svelte';
  import FightTurn from './FightTurn.svelte';
  import type { Fight } from './fight.svelte';
  import type { Snippet } from 'svelte';
  interface Props {
    fight: Fight;
    /** Al costado del mapa: una columna angosta, y el turno ya está arriba de todo. */
    narrow?: boolean;
    onSheet: () => void;
    /** Botones de más en el encabezado. */
    more?: Snippet;
  }

  let { fight, narrow = false, onSheet, more }: Props = $props();
  let { isDM, campaignId } = $derived(fight);
  let encounter = $derived(fight.encounter!);
  let combatants = $derived(fight.combatants);
  let characters = $derived(fight.characters);

  let summonId = $state('');
  let summon = $derived(fight.shown.find(({ id }) => id === summonId));
  let showGroupHealth = $state(false);
  let showParty = $state(false);
  let adding = $state(false);
  // Se guarda cuál, y no el dato: lo que se muestra es siempre lo último que llegó.
  let open = $state<{ kind: 'health' | 'conditions' | 'sheet' | 'settings'; id: string } | null>(null);
  let opened = $derived(open && combatants.find(({ id }) => id === open!.id) || null);
  $effect(() => { if (open && !opened) open = null; });
  const show = (kind: NonNullable<typeof open>['kind']) => ({ id }: Combatant) => { fight.error = ''; open = { kind, id }; };
  const close = () => { open = null; };

  /** Sin nombre a la vista se guarda siempre `PUBLIC_TITLE`: cada uno lo lee en su idioma. */
  const shownName = (name: string) => (name === PUBLIC_TITLE ? m.combat.hiddenTitle : name);
  let title = $derived((isDM && fight.turn?.title) || shownName(encounter.name));

  const change = (action: () => Promise<unknown>) => { fight.run(action); };
  const quickHealth = (combatant: Combatant, action: HealthAction) => fight.run(() => api.applyCombatantHealth(combatant.id, action));

  async function endEncounter() {
    if (confirm(m.combat.confirmEnd)) change(() => api.endEncounter(encounter.id));
  }
  function restartTurns() {
    if (confirm(m.combat.confirmRestart)) change(() => api.resetEncounter(encounter.id));
  }
  function remove(combatant: Combatant) {
    if (confirm(m.combat.confirmRemove(fighterName(combatant)))) change(() => api.removeCombatant(combatant.id));
  }

  // Los errores vuelven al modal, que sigue abierto con lo cargado.
  async function addCreatures(entry: any) { fight.fresh = await api.addCreatureGroup(encounter.id, entry); }
  async function addCharacters(entries: { character: Character; initiative: number }[]) {
    const undo = { id: api.newUndoId(), count: entries.length };
    for (const { character, initiative } of entries) {
      await api.addCombatant(encounter.id, { type: 'character', characterId: character.id, name: character.name, maxHp: character.maxHp, armorClass: character.armorClass, initiative, isNpc: false, undo });
    }
  }

  async function applyGroup(...[action, targets]: [Parameters<typeof api.applyGroupHealth>[1], Parameters<typeof api.applyGroupHealth>[2]]) {
    if (!(await fight.run(() => api.applyGroupHealth(encounter.id, action, targets)))) return;
    // Repartido el daño, la salvación que lo pedía ya está resuelta.
    if (rollRequests.sharing && rollRequests.request) api.closeRequest(campaignId, rollRequests.request.requestId).catch((cause) => (fight.error = errorText(cause)));
    closeGroup();
  }
  function closeGroup() {
    showGroupHealth = false;
    rollRequests.sharing = false;
    combatActions.spread = null;
    fight.error = '';
  }
  /** El daño que ya se tiró, si es el de este pedido. */
  let preset = $derived(combatActions.spread && (combatActions.spread.saves || combatActions.spread.requestId === rollRequests.request?.requestId) ? combatActions.spread : null);
  let saves = $derived(combatActions.spread?.saves ?? (rollRequests.sharing && rollRequests.request && rollRequests.secret
    ? savesOf(combatants, rollRequests.request, rollRequests.secret, rollRequests.answers, rollRequests.asked.map(({ id }) => id)) : null));
  $effect(() => { if (saves && isDM && combatants.length) showGroupHealth = true; });

  // La dificultad se mide con el grupo que está peleando; mientras no haya nadie, con todos los de la campaña.
  let fighting = $derived(characters.filter(({ id }) => combatants.some(({ characterId }) => characterId === id)));
  let partyLevels = $derived((fighting.length ? fighting : characters).map(({ level }) => level));
  // En el combate, la CA puede no ser la de la ficha.
  let party = $derived(characters.map((character) => {
    const fighter = combatants.find((entry) => isLinkedCharacter(entry, character));
    return fighter ? characterInCombat(character, fighter) : character;
  }));
  let creatures = $derived(combatants.filter(({ type, allyId }) => type === 'creature' && !allyId));
  let summoners = $derived(characters.map(({ id, name }) => ({ id, name, initiative: combatants.find(({ characterId }) => characterId === id)?.initiative ?? null })));
</script>

<section class:narrow aria-label={title}>
  <div class="encounter-header">
    <div class="min-w-0 basis-60 grow">
      <h1>{title}</h1>
      <p>{isDM && title !== shownName(encounter.name) ? m.combat.fightersSeenAs(fight.count, shownName(encounter.name)) : m.combat.fighters(fight.count)}</p>
      {#if isDM}<EncounterDifficulty {creatures} levels={partyLevels} />{/if}
    </div>
    <div class="flex flex-wrap gap-2">
      {@render more?.()}
      {#if fight.mine}<button type="button" class="btn-quiet" onclick={onSheet}><Icon name="sheet" />{m.combat.mySheet}</button>{/if}
      {#if isDM}
        <button type="button" class="btn-quiet" onclick={() => (adding = true)}><Icon name="plus" />{m.combat.add}</button>
        {#if combatants.length}<button type="button" class="btn-icon" title={m.combat.restart} aria-label={m.combat.restartLabel} disabled={fight.busy} onclick={restartTurns}><Icon name="restart" /></button>{/if}
        <button type="button" class="btn-quiet" onclick={endEncounter}><Icon name="flag" />{m.combat.end}</button>
      {/if}
    </div>
  </div>

  {#if !narrow}<FightTurn {fight} />{/if}

  {#if isDM && (combatants.length || fight.undoStep)}
    <div class="tools">
      {#if combatants.length}<button type="button" class="btn-quiet" onclick={() => { fight.error = ''; showGroupHealth = true; }}><Icon name="heart" />{m.combat.damageMany}</button>
      <button type="button" class="btn-quiet" onclick={() => (rollRequests.asking = {})}><Icon name="d20" />{m.combat.askRoll}</button>{/if}
      {#if characters.length}<button type="button" class="btn-quiet" onclick={() => (showParty = true)}><Icon name="users" />{m.combat.seeParty}</button>{/if}
      {#if fight.undoStep}<button type="button" class="btn-quiet min-w-0" disabled={fight.busy} onclick={fight.undo}><Icon name="undo" /><span class="min-w-0 break-words text-left">{m.combat.undo(stepText(fight.undoStep))}</span></button>{/if}
    </div>
  {/if}

  {#if !isDM && fight.mine && fight.myFighter}
    <OwnSaves character={fight.mine} fighterId={fight.myFighter.id} round={fight.round} canRollDeath={fight.ownTurn || !fight.myFighter.name} />
  {/if}

  {#if !isDM}
    <ol class="parchment-sheet" aria-label={m.combat.order}>
      {#each fight.shown as fighter (fighter.id)}
        <PublicCombatCard {fighter} {narrow} current={fighter.id === encounter.activeCombatantId}
          canViewSheet={!!fight.mine && fighter.characterId === fight.mine.id} summoned={!!fight.mine && fighter.allyId === fight.mine.id}
          onViewSheet={() => (fighter.allyId ? (summonId = fighter.id) : onSheet())} />
      {:else}<li class="p-4">{m.combat.noVisible}</li>{/each}
    </ol>
  {:else if !combatants.length}
    <div class="parchment-sheet p-8 text-center">
      <p class="text-xl font-bold">{m.combat.emptyTitle}</p>
      <p class="mb-4">{m.combat.empty}</p>
      <button type="button" class="btn-ink" onclick={() => (adding = true)}><Icon name="plus" />{m.combat.add}</button>
    </div>
  {:else}
    <ol class="parchment-sheet" aria-label={m.combat.order}>
      {#each combatants as combatant (combatant.id)}
        <CombatantCard {combatant} {narrow} form={fight.formOf(combatant)} isCurrentTurn={combatant.id === fight.turnId} busy={fight.busy}
          onHealth={quickHealth} onInitiative={({ id }, initiative) => change(() => api.updateCombatant(id, { initiative }))}
          onUpdateHP={show('health')} onAddCondition={show('conditions')} onViewSheet={show('sheet')} onVisibility={show('settings')}
          onRemove={remove} onSpend={({ id }, spent) => change(() => api.spendAction(id, spent))} />
      {/each}
    </ol>
  {/if}
</section>

{#if opened && open?.kind === 'settings'}{#key opened.id}<CombatVisibilityModal fighter={opened} onClose={close} />{/key}{/if}
{#if opened && open?.kind === 'sheet'}<CombatantSheetModal combatant={opened} currentId={fight.turnId} round={fight.round} onClose={close} />{/if}
<HPModal isOpen={open?.kind === 'health'} combatant={opened} {isDM} busy={fight.busy} error={fight.error} onHealth={(action) => change(() => api.applyCombatantHealth(opened!.id, action))} onClose={close} />
<ConditionModal isOpen={open?.kind === 'conditions'} combatant={opened} {isDM} busy={fight.busy} error={fight.error}
  onAdd={({ condition, source, rounds, expires }: { condition: ConditionName; source: string; rounds: number | null; expires: 'start' | 'end' }) => change(() => api.addCondition(opened!.id, condition, source, rounds, expires))}
  onRemove={(condition) => change(() => api.removeCondition(opened!.id, condition))} onClose={close} />

{#if showParty}<Dialog title={m.combat.party} size="xl" closeOnBackdrop onClose={() => (showParty = false)}><PartySummary characters={party} onAsk={() => (showParty = false)} /></Dialog>{/if}
{#if showGroupHealth && isDM}{#key !!saves}<GroupHealthModal {combatants} {saves} preset={saves ? preset : null} busy={fight.busy} error={fight.error} onApply={applyGroup} onClose={closeGroup} />{/key}{/if}
<AddCombatantModal isOpen={adding} players={characters.filter(({ id }) => !combatants.some(({ characterId }) => characterId === id))} inCombat={combatants.filter(({ characterId }) => characterId).length}
  {creatures} levels={partyLevels} {summoners} onAddCreatures={addCreatures} onAddCharacters={addCharacters} onAskInitiative={(chosen) => fight.askInitiative(encounter.id, chosen)} onClose={() => (adding = false)} />
{#if summon?.monsterSlug}<SummonModal fighter={summon} onClose={() => (summonId = '')} />{/if}

<style>
  .encounter-header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; padding-inline: 0.25rem; color: var(--parchment); }
  .tools { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; color: var(--parchment); }
  h1 { font-size: clamp(1.375rem, 5vw, 2rem); font-weight: 600; line-height: 1.2; overflow-wrap: break-word; }
  .narrow h1 { font-size: 1.25rem; }
  .narrow :is(.encounter-header, .tools) { gap: 0.375rem; margin-bottom: 0.5rem; }
</style>
