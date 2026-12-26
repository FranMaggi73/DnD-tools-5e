<script lang="ts">
  import { m } from '$lib/i18n';
  import { creatureName, fighterName } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
  import CharacterPlayModal from '$lib/components/CharacterPlayModal.svelte';
  import PublicCombatCard from '$lib/components/PublicCombatCard.svelte';
  import ActivityPanel from '$lib/components/ActivityPanel.svelte';
  import EncounterTemplates from '$lib/components/EncounterTemplates.svelte';
  import OwnCreatures from '$lib/components/OwnCreatures.svelte';
  import { ownCreatures } from '$lib/stores/creatures.svelte';
  import CombatVisibilityModal from '$lib/components/CombatVisibilityModal.svelte';
  import { byInitiative, stepTurn, type PublicCombatant } from '$lib/rules/tablePlay';
  import { PUBLIC_TITLE } from '$lib/api/combat';
  import OwnSaves from '$lib/components/OwnSaves.svelte';
  import { onMount, onDestroy, tick } from 'svelte';
  import { page } from '$app/stores';
  import { userStore } from '$lib/stores/authStore';
  import { api } from '$lib/api/api';
  import type { HealthAction, ConditionName } from '$lib/rules/2024';
  import { fromDoc } from '$lib/api/firestore';
  import type { Campaign, Encounter, EncounterTurn, Combatant, Character } from '$lib/types';
  import CombatantCard from '$lib/components/CombatantCard.svelte';
  import SummonModal from '$lib/components/SummonModal.svelte';
  import TurnBar from '$lib/components/TurnBar.svelte';
  import Dialog from '$lib/components/Dialog.svelte';
  import EncounterDifficulty from '$lib/components/EncounterDifficulty.svelte';
  import GroupHealthModal from '$lib/components/GroupHealthModal.svelte';
  import { stepText } from '$lib/rules/activity';
  import { readUndo } from '$lib/rules/undo';
  import Icon from '$lib/components/Icon.svelte';
  import PartySummary from '$lib/components/PartySummary.svelte';
  import { characterInCombat, isLinkedCharacter } from '$lib/utils/combatSheet';
  import AddCombatantModal from '$lib/components/AddCombatantModal.svelte';
  import HPModal from '$lib/components/HPModal.svelte';
  import ConditionModal from '$lib/components/ConditionModal.svelte';
  import CombatantSheetModal from '$lib/components/CombatantSheetModal.svelte';
  import { headerTitle } from '$lib/stores/uiStore';
  import { rollRequests } from '$lib/stores/rollRequests.svelte';
  import { savesOf } from '$lib/rules/rollRequest';

  // ===== NUEVO: Importar Firestore =====
  import { getFirestore, collection, doc, query, where, onSnapshot, orderBy } from 'firebase/firestore';
  import { app } from '$lib/firebase';

  headerTitle.set(() => m.navigation.combat);

  import { validateEncounterName } from '$lib/utils/validation';

  // Estado de validación para encuentro
  let encounterTouched = $state(false);

  function handleEncounterInput() {
    encounterTouched = true;
  }

  let campaign = $state<Campaign | null>(null);
  let encounter = $state<Encounter | null>(null);
  /** Turno real, con las criaturas ocultas: solo lo recibe el DM. */
  let turn = $state<EncounterTurn | null>(null);
  let combatants = $state<Combatant[]>([]);
  let characters = $state<Character[]>([]);
  let loading = $state(true);
  let error = $state('');
  let processing = $state(false);
  let publicCombatants = $state<PublicCombatant[]>([]);
  let summonId = $state('');
  let summon = $derived(publicCombatants.find((fighter) => fighter.id === summonId));
  let charactersUnsubscribe: (() => void) | null = null;
  let visibilityCombatant = $state<Combatant | null>(null);
  let activityOpen = $state(false);
  let migrationAttempted = '';
  let showOwnSheet = $state(false);
  let showGroupHealth = $state(false);
  let showParty = $state(false);

  let showAddCombatantModal = $state(false);
  let showCreateEncounterModal = $state(false);
  let encounterName = $state('');
  let showName = $state(false);
  let playersRoll = $state(true);

  // Modales de gestión
  let showHPModal = $state(false);
  let showConditionModal = $state(false);
  let selectedCombatant = $state<Combatant | null>(null);
  let sheetCombatant = $state<Combatant | null>(null);

  // ===== NUEVO: Variables para listeners =====
  let encounterUnsubscribe: (() => void) | null = null;
  let combatantsUnsubscribe: (() => void) | null = null;
  let turnUnsubscribe: (() => void) | null = null;
  let listeningEncounterId = '';
  const db = getFirestore(app);

  onMount(async () => {
    await loadCampaign();
    await loadCharacters();
    await setupRealtimeListeners();
  });

  onDestroy(() => {
    // Limpiar listeners
    charactersUnsubscribe?.();
    if (encounterUnsubscribe) encounterUnsubscribe();
    if (combatantsUnsubscribe) combatantsUnsubscribe();
    turnUnsubscribe?.();
  });

  // ===== NUEVO: Setup de listeners en tiempo real =====
  async function setupRealtimeListeners() {
    try {
      loading = true;

      // Listener para el encuentro activo
      const encountersRef = collection(db, 'encounters');
      const encounterQuery = query(encountersRef, where('campaignId', '==', campaignId), where('isActive', '==', true));

      encounterUnsubscribe = onSnapshot(
        encounterQuery,
        (snapshot) => {
          if (snapshot.empty) {
            sheetCombatant = null;
            encounter = null;
            turn = null;
            turnUnsubscribe?.();
            turnUnsubscribe = null;
            listeningEncounterId = '';
            combatants = [];
            publicCombatants = [];
            if (combatantsUnsubscribe) {
              combatantsUnsubscribe();
              combatantsUnsubscribe = null;
            }
          } else {
            encounter = fromDoc<Encounter>(snapshot.docs[0]);
            if (isDM && encounter.publicVersion !== 2 && migrationAttempted !== encounter.id) {
              migrationAttempted = encounter.id;
              api.syncPublicCombat(encounter.id).catch((cause) => (error = errorText(cause)));
            }

            // Setup listener para combatientes cuando hay encuentro activo
            if (encounter && encounter.id !== listeningEncounterId) {
              combatantsUnsubscribe?.();
              listeningEncounterId = encounter.id;
              setupCombatantsListener(encounter.id);
              turnUnsubscribe?.();
              turn = null;
              if (isDM) turnUnsubscribe = onSnapshot(
                doc(db, 'encounter_turns', encounter.id),
                (entry) => (turn = entry.exists() ? fromDoc<EncounterTurn>(entry) : null),
                (cause) => (error = errorText(cause)),
              );
            }
          }
          loading = false;
        },
        (err) => {
          console.error('Error en listener de encuentro:', err);
          encounter = null;
          sheetCombatant = null;
          combatants = [];
          error = errorText(err);
          loading = false;
        },
      );
    } catch (err: any) {
      error = errorText(err);
      loading = false;
    }
  }

  function setupCombatantsListener(encounterId: string) {
    const combatantsRef = collection(db, isDM ? 'combatants' : 'combat_public');
    const combatantsQuery = query(combatantsRef, where('encounterId', '==', encounterId), orderBy('initiative', 'desc'));

    combatantsUnsubscribe = onSnapshot(
      combatantsQuery,
      (snapshot) => {
        if (!isDM) {
          publicCombatants = snapshot.docs
            .map((entry) => fromDoc<PublicCombatant>(entry))
            .sort(byInitiative);
          return;
        }
        combatants = snapshot.docs
          .map((entry) => fromDoc<Combatant>(entry))
          .sort(byInitiative);

        if (selectedCombatant) {
          selectedCombatant = combatants.find((entry) => entry.id === selectedCombatant!.id) || null;
          if (!selectedCombatant) {
            showHPModal = false;
            showConditionModal = false;
          }
        }
        if (sheetCombatant) sheetCombatant = combatants.find((entry) => entry.id === sheetCombatant!.id) || null;
      },
      (err) => {
        console.error('Error en listener de combatientes:', err);
        combatants = [];
        publicCombatants = [];
        error = errorText(err);
        selectedCombatant = null;
        sheetCombatant = null;
      },
    );
  }
  async function loadCampaign() {
    try {
      campaign = await api.getCampaign(campaignId);
    } catch (err: any) {
      error = errorText(err);
    }
  }

  async function loadCharacters() {
    charactersUnsubscribe?.();
    charactersUnsubscribe = onSnapshot(
      query(
        collection(db, 'characters'),
        where('campaignId', '==', campaignId),
        ...(!isDM ? [where('userId', '==', $userStore?.uid || '')] : []),
      ),
      (snapshot) => (characters = snapshot.docs.map((d) => fromDoc<Character>(d))),
      (cause) => (error = errorText(cause)),
    );
  }

  async function createEncounter() {
    encounterTouched = true;

    if (!validateEncounterName(encounterName).valid) return;

    try {
      const { id } = await api.createEncounter(campaignId, encounterName, showName);
      if (playersRoll) await askInitiative(id);
      showCreateEncounterModal = false;
      encounterName = '';
      showName = false;
      encounterTouched = false;
    } catch (err: any) {
      error = errorText(err);
    }
  }

  let awake = $derived(characters.filter((character) => character.rules.lifeState !== 'dead'));
  /** A cada jugador le aparece el botón, y a medida que tiran entran solos al combate. */
  async function askInitiative(encounterId: string, chosen = awake) {
    if (chosen.length) await api.askRoll(campaignId, { kind: 'initiative', key: '', characters: chosen, encounterId });
  }

  async function endEncounter() {
    if (!encounter || !confirm(m.combat.confirmEnd)) return;
    try {
      await api.endEncounter(encounter.id);
      // No necesitamos resetear manualmente, el listener lo hará
    } catch (err: any) {
      error = errorText(err);
    }
  }

  // Los errores vuelven al modal, que sigue abierto con lo cargado.
  async function handleAddCreatures(entry: any) {
    if (!encounter) return;
    await api.addCreatureGroup(encounter.id, entry);
  }
  async function handleAddCharacters(entries: { character: Character; initiative: number }[]) {
    if (!encounter) return;
    const undo = { id: api.newUndoId(), count: entries.length };
    for (const { character, initiative } of entries) {
      await api.addCombatant(encounter.id, {
        type: 'character',
        characterId: character.id,
        name: character.name,
        maxHp: character.maxHp,
        armorClass: character.armorClass,
        initiative,
        isNpc: false,
        undo,
      });
    }
  }

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    if (processing) return false;
    processing = true;
    error = '';
    try {
      await action();
      return true;
    } catch (cause: any) {
      error = errorText(cause);
      return false;
    } finally {
      processing = false;
    }
  }
  const quickHealth = (combatant: Combatant, action: HealthAction) => run(() => api.applyCombatantHealth(combatant.id, action));
  const spend = (combatant: Combatant, change: Parameters<typeof api.spendAction>[1]) => run(() => api.spendAction(combatant.id, change));
  function undo() {
    if (!encounter || !undoStep) return;
    const { id } = encounter;
    const step = undoStep.id;
    run(async () => {
      const skipped = await api.undoCombat(id, step);
      if (skipped.length) throw new Error(m.combat.undoSkipped(skipped.join(m.combat.separator)));
    });
  }
  async function applyGroup(...[action, targets]: [Parameters<typeof api.applyGroupHealth>[1], Parameters<typeof api.applyGroupHealth>[2]]) {
    if (!encounter) return;
    const { id } = encounter;
    if (!(await run(() => api.applyGroupHealth(id, action, targets)))) return;
    // Repartido el daño, la salvación que lo pedía ya está resuelta.
    if (rollRequests.sharing && rollRequests.request) api.closeRequest(campaignId, rollRequests.request.requestId).catch((cause) => (error = errorText(cause)));
    closeGroup();
  }
  function closeGroup() {
    showGroupHealth = false;
    rollRequests.sharing = false;
    error = '';
  }
  let saves = $derived(rollRequests.sharing && rollRequests.request && rollRequests.secret
    ? savesOf(combatants, rollRequests.request, rollRequests.secret, rollRequests.answers, rollRequests.asked.map((character) => character.id)) : null);
  $effect(() => {
    if (saves && isDM && combatants.length) showGroupHealth = true;
  });
  // La dificultad se mide con el grupo que está peleando; mientras no haya nadie, con todos los de la campaña.
  let fighting = $derived(characters.filter((character) => combatants.some((fighter) => fighter.characterId === character.id)));
  let partyLevels = $derived((fighting.length ? fighting : characters).map((character) => character.level));
  // En el combate, la CA puede no ser la de la ficha.
  let party = $derived(characters.map((character) => {
    const fighter = combatants.find((entry) => isLinkedCharacter(entry, character));
    return fighter ? characterInCombat(character, fighter) : character;
  }));
  let creatures = $derived(combatants.filter((fighter) => fighter.type === 'creature' && !fighter.allyId));
  let summoners = $derived(characters.map(({ id, name }) => ({ id, name, initiative: combatants.find((fighter) => fighter.characterId === id)?.initiative ?? null })));
  const changeInitiative = (combatant: Combatant, initiative: number) => run(() => api.updateCombatant(combatant.id, { initiative }));
  function restartTurns() {
    if (!encounter || !confirm(m.combat.confirmRestart)) return;
    const id = encounter.id;
    run(() => api.resetEncounter(id));
  }

  async function handleRemoveCombatant(combatant: Combatant) {
    if (!confirm(m.combat.confirmRemove(fighterName(combatant)))) return;
    try {
      await api.removeCombatant(combatant.id);
      // El listener actualizará automáticamente
    } catch (err: any) {
      error = errorText(err);
    }
  }

  function openHPModal(combatant: Combatant) {
    selectedCombatant = combatant;
    showHPModal = true;
    showConditionModal = false;
  }

  function openConditionModal(combatant: Combatant) {
    selectedCombatant = combatant;
    showConditionModal = true;
    showHPModal = false;
  }
  function openSheet(combatant: Combatant) {
    showHPModal = false;
    showConditionModal = false;
    selectedCombatant = null;
    sheetCombatant = combatant;
  }

  function closeEncounterModal() {
    showCreateEncounterModal = false;
    encounterName = '';
    showName = false;
    encounterTouched = false;
  }

  async function mutateSelected(action: (id: string) => Promise<Combatant>) {
    if (!selectedCombatant || processing) return;
    processing = true;
    error = '';
    try {
      selectedCombatant = await action(selectedCombatant.id);
    } catch (cause: any) {
      error = errorText(cause);
    } finally {
      processing = false;
    }
  }
  function handleHealth(action: HealthAction) {
    return mutateSelected((id) => api.applyCombatantHealth(id, action));
  }
  function handleAddCondition(e: { condition: ConditionName; source: string; rounds: number | null; expires: 'start' | 'end' }) {
    return mutateSelected((id) => api.addCondition(id, e.condition, e.source, e.rounds, e.expires));
  }
  function handleRemoveCondition(condition: string) {
    return mutateSelected((id) => api.removeCondition(id, condition));
  }

  function nextTurn() {
    if (!encounter) return;
    const id = encounter.id;
    run(() => api.nextTurn(id));
  }
  // Validación reactiva
  let encounterValidationError = $derived.by(() => {
    if (!encounterTouched) return '';
    const result = validateEncounterName(encounterName);
    return result.valid ? '' : result.error || '';
  });
  let isEncounterValid = $derived(!encounterValidationError && encounterName.trim());
  let campaignId = $derived($page.params.id || '');
  let myCharacter = $derived(characters.find((c) => c.userId === $userStore?.uid));
  let myFighter =
    $derived(publicCombatants.find((c) => c.characterId === myCharacter?.id) ||
    (combatants.find((c) => c.characterId === myCharacter?.id) as unknown as PublicCombatant) ||
    (myCharacter && encounter?.characterIds?.includes(myCharacter.id)
      ? ({ id: `${encounter.id}_${myCharacter.id}`, characterId: myCharacter.id } as PublicCombatant)
      : null));
  let isDM = $derived(campaign && $userStore && campaign.dmId === $userStore.uid);
  $effect(() => {
    const uid = isDM ? $userStore?.uid : '';
    if (uid) return ownCreatures.watch(uid);
  });
  let undoStep = $derived(isDM ? readUndo(turn?.undoJson).at(-1) : undefined);
  let combatantCount = $derived(isDM ? combatants.length : publicCombatants.length);
  let currentTurnCombatant = $derived(isDM
    ? combatants.find((c) => c.id === (turn?.activeCombatantId || encounter?.activeCombatantId)) ||
      (turn ? combatants[turn.turnIndex % combatants.length] : null) || null
    : publicCombatants.find((c) => c.id === encounter?.activeCombatantId) || null);
  let nextCombatant = $derived.by(() => {
    // A los muertos no les toca; de un enemigo caído, los jugadores no saben si puede levantarse.
    const order = isDM ? combatants : publicCombatants.map((entry) => ({ ...entry, rules: { lifeState: ['dead', 'down'].includes(entry.state || '') ? 'dead' : 'alive' } }));
    const index = order.findIndex((entry) => entry.id === currentTurnCombatant?.id);
    if (index < 0 || order.length < 2) return null;
    const next = order[stepTurn(order, index, 1).index];
    return next.id === currentTurnCombatant?.id ? null : next;
  });
  let turnId = $derived(currentTurnCombatant?.id || '');
  let round = $derived((isDM && turn?.round) || encounter?.round || 1);
  /** Sin nombre a la vista se guarda siempre `PUBLIC_TITLE`: cada uno lo lee en su idioma. */
  const formName = ({ characterId }: Combatant) => {
    const form = characters.find((entry) => entry.id === characterId)?.build?.form;
    return form && creatureName(form.name, form.slug);
  };
  const shownName = (name: string) => (name === PUBLIC_TITLE ? m.combat.hiddenTitle : name);
  let title = $derived((isDM && turn?.title) || shownName(encounter?.name || ''));
  // El DM también puede tener personaje, pero el aviso de turno es para los jugadores.
  let ownTurn = $derived(!isDM && !!myCharacter && currentTurnCombatant?.characterId === myCharacter.id);
  let summonTurn = $derived(!isDM && !!myCharacter && currentTurnCombatant?.allyId === myCharacter.id);
  let myTurn = $derived(ownTurn || summonTurn);
  $effect(() => {
    const mine = myTurn;
    headerTitle.set(() => (mine ? m.combat.yourTurn : m.navigation.combat));
  });

  // Al cambiar el turno, la tarjeta activa queda a la vista. No se mueve al abrir la pantalla.
  let shownTurn = '';
  $effect(() => {
    const id = turnId;
    if (!id) return;
    const moved = shownTurn && shownTurn !== id;
    shownTurn = id;
    if (!moved) return;
    tick().then(() => {
      const card = document.getElementById(`combatant-${id}`);
      if (!card) return;
      const { top, bottom } = card.getBoundingClientRect();
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (top < 150 || bottom > innerHeight - 80) card.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    });
  });
</script>

<!-- Provisorio: hasta que el mapa y el combate sean una sola pantalla. No se descarga antes de tocarlo. -->
{#snippet mapLink()}<a class="btn-quiet" href="/campaigns/{campaignId}/mesa" data-sveltekit-preload-data="tap"><Icon name="map" />{m.mesa.link}</a>{/snippet}

<div class="ui-text min-h-screen flex flex-col">
  {#if error}
    <div class="fixed inset-x-3 top-16 lg:top-24 z-40 mx-auto max-w-xl" role="alert">
      <div class="notice shadow-xl">
        <span>{error}</span>
        <button class="btn-icon -my-1.5 -mr-2 shrink-0" aria-label={m.combat.dismiss} onclick={() => (error = '')}><Icon name="close" /></button>
      </div>
    </div>
  {/if}

  {#if !loading && isDM && !encounter}<div class="w-full max-w-6xl mx-auto px-3 sm:px-4 pt-3"><EncounterTemplates {campaignId} {encounter} {combatants} onStart={askInitiative} /><OwnCreatures /></div>{/if}
  <div class="flex flex-1">
    <div class="flex-1 min-w-0">
      {#if loading}
        <div class="flex items-center justify-center h-full">
          <span class="loading loading-spinner loading-lg text-secondary"></span>
        </div>
      {:else if !encounter}
        <div class="flex items-center justify-center h-full p-4">
          <div class="parchment-sheet max-w-xl w-full p-6 sm:p-10 text-center">
            <Icon name="swords" class="mx-auto mb-3 text-5xl" />
            <h1 class="text-2xl sm:text-3xl mb-3">{m.combat.noneTitle}</h1>
            <p class="mb-6">
              {isDM ? m.combat.noneDm : m.combat.nonePlayer}
            </p>
            <div class="flex flex-wrap justify-center gap-3">
              {#if isDM}<button onclick={() => (showCreateEncounterModal = true)} class="btn-ink">{m.combat.start}</button>{/if}
              {#if myCharacter}<button class="btn-quiet" onclick={() => (showOwnSheet = true)}><Icon name="sheet" />{m.combat.mySheet}</button>{/if}
              {@render mapLink()}
            </div>
          </div>
        </div>
      {:else}
        <div class="p-3 sm:p-4 max-w-6xl mx-auto">
          <!-- HEADER DEL ENCUENTRO -->
          <div class="encounter-header">
            <div class="min-w-0 basis-60 grow">
              <h1>{title}</h1>
              <p>{isDM && title !== shownName(encounter.name) ? m.combat.fightersSeenAs(combatantCount, shownName(encounter.name)) : m.combat.fighters(combatantCount)}</p>
              {#if isDM}<EncounterDifficulty {creatures} levels={partyLevels} />{/if}
            </div>
            <div class="flex flex-wrap gap-2">
              {@render mapLink()}
              {#if myCharacter}<button class="btn-quiet" onclick={() => (showOwnSheet = true)}><Icon name="sheet" />{m.combat.mySheet}</button>{/if}
              {#if isDM}
                <button class="btn-quiet" onclick={() => (showAddCombatantModal = true)}><Icon name="plus" />{m.combat.add}</button>
                {#if combatants.length}<button class="btn-icon" title={m.combat.restart} aria-label={m.combat.restartLabel} disabled={processing} onclick={restartTurns}><Icon name="restart" /></button>{/if}
                <button class="btn-quiet" onclick={endEncounter}><Icon name="flag" />{m.combat.end}</button>
              {/if}
            </div>
          </div>

          <!-- TURNO ACTUAL: queda fijo arriba mientras se recorren los combatientes. -->
          {#if combatantCount}
            <TurnBar
              {round}
              current={currentTurnCombatant ? fighterName(currentTurnCombatant) : ''}
              next={nextCombatant ? fighterName(nextCombatant) : ''}
              mine={myTurn}
              summoned={summonTurn}
              mineNext={!isDM && !!myCharacter && nextCombatant?.characterId === myCharacter.id}
              turnKey={`${round}-${turnId}`}
              note={isDM && (currentTurnCombatant as Combatant | null)?.hidden ? m.combat.hiddenTurn : ''}
              canAdvance={!!isDM}
              busy={processing}
              onNext={nextTurn}
            />
          {/if}

          {#if isDM && (combatants.length || undoStep)}
            <div class="tools">
              {#if combatants.length}<button type="button" class="btn-quiet" onclick={() => { error = ''; showGroupHealth = true; }}><Icon name="heart" />{m.combat.damageMany}</button>
              <button type="button" class="btn-quiet" onclick={() => (rollRequests.asking = {})}><Icon name="d20" />{m.combat.askRoll}</button>{/if}
              {#if characters.length}<button type="button" class="btn-quiet" onclick={() => (showParty = true)}><Icon name="users" />{m.combat.seeParty}</button>{/if}
              {#if undoStep}<button type="button" class="btn-quiet min-w-0" disabled={processing} onclick={undo}><Icon name="undo" /><span class="min-w-0 break-words text-left">{m.combat.undo(stepText(undoStep))}</span></button>{/if}
            </div>
          {/if}

          {#if !isDM && myCharacter && myFighter}
            <OwnSaves character={myCharacter} fighterId={myFighter.id} {round} canRollDeath={ownTurn || !myFighter.name} />
          {/if}

          <!-- COMBATIENTES -->
          {#if !isDM}<ol class="parchment-sheet" aria-label={m.combat.order}>
              {#each publicCombatants as fighter (fighter.id)}<PublicCombatCard
                  {fighter}
                  current={fighter.id === encounter.activeCombatantId}
                  canViewSheet={!!myCharacter && fighter.characterId === myCharacter.id}
                  summoned={!!myCharacter && fighter.allyId === myCharacter.id}
                  onViewSheet={() => (fighter.allyId ? (summonId = fighter.id) : (showOwnSheet = true))}
                />{/each}{#if !publicCombatants.length}<li class="p-4">
                  {m.combat.noVisible}
                </li>{/if}
            </ol>
          {:else if combatants.length === 0}
            <div class="parchment-sheet p-8 text-center">
              <p class="text-xl font-bold">{m.combat.emptyTitle}</p>
              <p class="mb-4">{m.combat.empty}</p>
              <button class="btn-ink" onclick={() => (showAddCombatantModal = true)}><Icon name="plus" />{m.combat.add}</button>
            </div>
          {:else}
            <ol class="parchment-sheet" aria-label={m.combat.order}>
              {#each combatants as combatant (combatant.id)}
                <CombatantCard
                  {combatant}
                  form={formName(combatant)}
                  isCurrentTurn={combatant.id === turnId}
                  busy={processing}
                  onHealth={quickHealth}
                  onInitiative={changeInitiative}
                  onUpdateHP={openHPModal}
                  onAddCondition={openConditionModal}
                  onViewSheet={openSheet}
                  onVisibility={(combatant) => (visibilityCombatant = combatant)}
                  onRemove={handleRemoveCombatant}
                  onSpend={spend}
                />
              {/each}
            </ol>
          {/if}
        </div>
      {/if}
    </div>
  </div>
  <!-- Con un combate en curso, las plantillas quedan abajo: arriba va lo que se usa en cada turno. -->
  {#if !loading && isDM && encounter}<div class="w-full max-w-6xl mx-auto px-3 sm:px-4 pt-3"><EncounterTemplates {campaignId} {encounter} {combatants} /><OwnCreatures /></div>{/if}
  {#if !loading}<details class="w-full max-w-6xl mx-auto px-3 sm:px-4 py-3" ontoggle={(event) => (activityOpen = event.currentTarget.open)}>
      <summary class="cursor-pointer py-2.5 font-bold text-[#ecdcb6]">{m.combat.log}</summary
>{#if activityOpen}<ActivityPanel {campaignId} isDM={!!isDM} />{/if}
    </details>{/if}
</div>
{#if visibilityCombatant}{#key visibilityCombatant.id}<CombatVisibilityModal
      fighter={visibilityCombatant}
      onClose={() => (visibilityCombatant = null)}
    />{/key}{/if}

{#if showCreateEncounterModal}
  <Dialog title={m.combat.start} size="sm" onClose={closeEncounterModal}>
    <label class="field">{m.combat.create.name}
      <input type="text" data-autofocus bind:value={encounterName} oninput={handleEncounterInput} placeholder={m.combat.create.placeholder} class="input" aria-invalid={!!encounterValidationError && encounterTouched} onkeydown={(event) => { if (event.key === 'Enter' && isEncounterValid) createEncounter(); }} />
      {#if encounterValidationError && encounterTouched}<span class="field-error">{encounterValidationError}</span>{:else}<small>{m.combat.create.hint}</small>{/if}
    </label>
    <label class="mt-4 flex items-start gap-2.5"><input type="checkbox" class="checkbox" bind:checked={showName} /><span>{m.combat.create.show}<span class="block text-ink-soft">{showName ? m.combat.create.shown : m.combat.create.hidden(m.combat.hiddenTitle)}</span></span></label>
    {#if awake.length}<label class="mt-4 flex items-start gap-2.5"><input type="checkbox" class="checkbox" bind:checked={playersRoll} /><span>{m.combat.create.playersRoll}<span class="block text-ink-soft">{playersRoll ? m.combat.create.playersRollOn : m.combat.create.playersRollOff}</span></span></label>{/if}
    {#snippet footer()}
      <button type="button" class="btn" onclick={closeEncounterModal}>{m.common.cancel}</button>
      <button type="button" class="btn btn-primary" onclick={createEncounter} disabled={!isEncounterValid}>{m.combat.create.submit}</button>
    {/snippet}
  </Dialog>
{/if}

{#if showParty && isDM}<Dialog title={m.combat.party} size="xl" closeOnBackdrop onClose={() => (showParty = false)}><PartySummary characters={party} onAsk={() => (showParty = false)} /></Dialog>{/if}
{#if showGroupHealth && isDM}{#key !!saves}<GroupHealthModal {combatants} {saves} busy={processing} {error} onApply={applyGroup} onClose={closeGroup} />{/key}{/if}

<HPModal
  isOpen={showHPModal}
  combatant={selectedCombatant}
  isDM={!!isDM}
  busy={processing}
  {error}
  onHealth={handleHealth}
  onClose={() => {
    showHPModal = false;
    selectedCombatant = null;
  }}
/>

{#if sheetCombatant && isDM}
  <CombatantSheetModal
    combatant={sheetCombatant}
    currentId={turnId}
    {round}
    onClose={() => (sheetCombatant = null)}
  />
{/if}

<ConditionModal
  isOpen={showConditionModal}
  combatant={selectedCombatant}
  isDM={!!isDM}
  busy={processing}
  {error}
  onAdd={handleAddCondition}
  onRemove={handleRemoveCondition}
  onClose={() => {
    showConditionModal = false;
    selectedCombatant = null;
  }}
/>
<AddCombatantModal
  isOpen={showAddCombatantModal}
  players={characters.filter((entry) => !combatants.some((combatant) => combatant.characterId === entry.id))}
  inCombat={combatants.filter((combatant) => combatant.characterId).length}
  {creatures}
  levels={partyLevels}
  {summoners}
  onAddCreatures={handleAddCreatures}
  onAddCharacters={handleAddCharacters}
  onAskInitiative={(chosen) => askInitiative(encounter!.id, chosen)}
  onClose={() => (showAddCombatantModal = false)}
/>

{#if summon?.monsterSlug}<SummonModal fighter={summon} onClose={() => (summonId = '')} />{/if}
{#if showOwnSheet && myCharacter}
  <CharacterPlayModal
    character={myCharacter}
    fighter={myFighter}
    currentId={turnId}
    {round}
    onClose={() => (showOwnSheet = false)}
  />
{/if}

<style>
  .encounter-header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; padding-inline: 0.25rem; color: var(--parchment); }
  .tools { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; color: var(--parchment); }
  .encounter-header h1 { font-size: clamp(1.375rem, 5vw, 2rem); font-weight: 600; line-height: 1.2; overflow-wrap: break-word; }
</style>
