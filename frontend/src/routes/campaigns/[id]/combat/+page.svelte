<script lang="ts">
  import CharacterPlayModal from '$lib/components/CharacterPlayModal.svelte';
  import PublicCombatCard from '$lib/components/PublicCombatCard.svelte';
  import ActivityPanel from '$lib/components/ActivityPanel.svelte';
  import EncounterTemplates from '$lib/components/EncounterTemplates.svelte';
  import CombatVisibilityModal from '$lib/components/CombatVisibilityModal.svelte';
  import type { PublicCombatant } from '$lib/rules/tablePlay';
  import { onMount, onDestroy } from 'svelte';
  import { page } from '$app/stores';
  import { userStore } from '$lib/stores/authStore';
  import { api } from '$lib/api/api';
  import type { HealthAction, ConditionName } from '$lib/rules/2024';
  import { fromDoc } from '$lib/api/firestore';
  import type { Campaign, Encounter, Combatant, Character } from '$lib/types';
  import CombatantCard from '$lib/components/CombatantCard.svelte';
  import AddCombatantModal from '$lib/components/AddCombatantModal.svelte';
  import HPModal from '$lib/components/HPModal.svelte';
  import ConditionModal from '$lib/components/ConditionModal.svelte';
  import CombatantSheetModal from '$lib/components/CombatantSheetModal.svelte';
  import { headerTitle } from '$lib/stores/uiStore';

  // ===== NUEVO: Importar Firestore =====
  import { getFirestore, collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
  import { app } from '$lib/firebase';

  headerTitle.set('Combate');

  import { validateEncounterName } from '$lib/utils/validation';

  // Estado de validación para encuentro
  let encounterValidationError = '';
  let encounterTouched = false;

  // Validación reactiva
  $: if (encounterTouched && encounterName) {
    const result = validateEncounterName(encounterName);
    encounterValidationError = result.valid ? '' : result.error || '';
  }

  $: isEncounterValid = !encounterValidationError && encounterName.trim();

  function handleEncounterInput() {
    encounterTouched = true;
  }

  $: campaignId = $page.params.id || '';

  let campaign: Campaign | null = null;
  let encounter: Encounter | null = null;
  let combatants: Combatant[] = [];
  let characters: Character[] = [];
  let loading = true;
  let error = '';
  let processing = false;
  let publicCombatants: PublicCombatant[] = [];
  let charactersUnsubscribe: (() => void) | null = null;
  let visibilityCombatant: Combatant | null = null;
  let activityOpen = false;
  let migrationAttempted = '';
  let showOwnSheet = false;
  $: myCharacter = characters.find((c) => c.userId === $userStore?.uid);
  $: myFighter =
    publicCombatants.find((c) => c.characterId === myCharacter?.id) ||
    (combatants.find((c) => c.characterId === myCharacter?.id) as unknown as PublicCombatant) ||
    (myCharacter && encounter?.characterIds?.includes(myCharacter.id)
      ? ({ id: `${encounter.id}_${myCharacter.id}`, characterId: myCharacter.id } as PublicCombatant)
      : null);
  $: combatantCount = isDM ? combatants.length : publicCombatants.length;

  let showAddCombatantModal = false;
  let showCreateEncounterModal = false;
  let encounterName = '';

  // Modales de gestión
  let showHPModal = false;
  let showConditionModal = false;
  let selectedCombatant: Combatant | null = null;
  let sheetCombatant: Combatant | null = null;

  // ===== NUEVO: Variables para listeners =====
  let encounterUnsubscribe: (() => void) | null = null;
  let combatantsUnsubscribe: (() => void) | null = null;
  let listeningEncounterId = '';
  const db = getFirestore(app);

  $: isDM = campaign && $userStore && campaign.dmId === $userStore.uid;
  $: currentTurnCombatant = isDM
    ? encounter && combatants.length
      ? combatants[encounter.turnIndex % combatants.length]
      : null
    : publicCombatants.find((c) => c.id === encounter?.activeCombatantId) || null;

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
            listeningEncounterId = '';
            combatants = [];
            publicCombatants = [];
            if (combatantsUnsubscribe) {
              combatantsUnsubscribe();
              combatantsUnsubscribe = null;
            }
          } else {
            const doc = snapshot.docs[0];
            encounter = fromDoc<Encounter>(doc);
            if (isDM && encounter.publicVersion !== 1 && migrationAttempted !== encounter.id) {
              migrationAttempted = encounter.id;
              api.syncPublicCombat(encounter.id).catch((cause) => (error = cause.message));
            }

            // Setup listener para combatientes cuando hay encuentro activo
            if (encounter && encounter.id !== listeningEncounterId) {
              combatantsUnsubscribe?.();
              listeningEncounterId = encounter.id;
              setupCombatantsListener(encounter.id);
            }
          }
          loading = false;
        },
        (err) => {
          console.error('Error en listener de encuentro:', err);
          encounter = null;
          sheetCombatant = null;
          combatants = [];
          error = err.message;
          loading = false;
        },
      );
    } catch (err: any) {
      error = err.message;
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
            .sort((a, b) => b.initiative - a.initiative || a.id.localeCompare(b.id));
          return;
        }
        combatants = snapshot.docs
          .map((entry) => fromDoc<Combatant>(entry))
          .sort((a, b) => b.initiative - a.initiative || a.id.localeCompare(b.id));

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
        error = err.message;
        selectedCombatant = null;
        sheetCombatant = null;
      },
    );
  }
  async function loadCampaign() {
    try {
      campaign = await api.getCampaign(campaignId);
    } catch (err: any) {
      error = err.message;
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
      (cause) => (error = cause.message),
    );
  }

  async function createEncounter() {
    encounterTouched = true;

    const validation = validateEncounterName(encounterName);
    if (!validation.valid) {
      encounterValidationError = validation.error || '';
      return;
    }

    try {
      await api.createEncounter(campaignId, encounterName);
      showCreateEncounterModal = false;
      encounterName = '';
      encounterTouched = false;
      encounterValidationError = '';
    } catch (err: any) {
      error = err.message;
    }
  }

  async function endEncounter() {
    if (!encounter || !confirm('¿Finalizar este encuentro? Los HP actuales se guardarán en los personajes.')) return;
    try {
      await api.endEncounter(encounter.id);
      // No necesitamos resetear manualmente, el listener lo hará
    } catch (err: any) {
      error = err.message;
    }
  }

  async function handleAddCombatant(event: CustomEvent) {
    if (!encounter) return;
    try {
      if (event.detail.type === 'creature') await api.addCreatureGroup(encounter.id, event.detail);
      else await api.addCombatant(encounter.id, event.detail);
      showAddCombatantModal = false;
      // El listener actualizará automáticamente
    } catch (err: any) {
      error = err.message;
    }
  }

  async function handleRemoveCombatant(event: CustomEvent) {
    const combatant = event.detail as Combatant;
    if (!confirm(`¿Eliminar a ${combatant.name} del combate?`)) return;
    try {
      await api.removeCombatant(combatant.id);
      // El listener actualizará automáticamente
    } catch (err: any) {
      error = err.message;
    }
  }

  function openHPModal(event: CustomEvent) {
    selectedCombatant = event.detail;
    showHPModal = true;
    showConditionModal = false;
  }

  function openConditionModal(event: CustomEvent) {
    selectedCombatant = event.detail;
    showConditionModal = true;
    showHPModal = false;
  }
  function openSheet(event: CustomEvent<Combatant>) {
    showHPModal = false;
    showConditionModal = false;
    selectedCombatant = null;
    sheetCombatant = event.detail;
  }

  function closeEncounterModal() {
    showCreateEncounterModal = false;
    encounterName = '';
    encounterTouched = false;
    encounterValidationError = '';
  }

  async function mutateSelected(action: (id: string) => Promise<Combatant>) {
    if (!selectedCombatant || processing) return;
    processing = true;
    error = '';
    try {
      selectedCombatant = await action(selectedCombatant.id);
    } catch (cause: any) {
      error = cause.message;
    } finally {
      processing = false;
    }
  }
  function handleHealth(event: CustomEvent<HealthAction>) {
    return mutateSelected((id) => api.applyCombatantHealth(id, event.detail));
  }
  function handleAddCondition(
    event: CustomEvent<{ condition: ConditionName; source: string; rounds: number | null; expires: 'start' | 'end' }>,
  ) {
    const e = event.detail;
    return mutateSelected((id) => api.addCondition(id, e.condition, e.source, e.rounds, e.expires));
  }
  function handleRemoveCondition(event: CustomEvent<string>) {
    return mutateSelected((id) => api.removeCondition(id, event.detail));
  }

  async function nextTurn() {
    if (!encounter || processing) return;
    processing = true;
    try {
      await api.nextTurn(encounter.id);
      // El listener actualizará automáticamente
    } catch (err: any) {
      error = err.message;
    } finally {
      processing = false;
    }
  }
</script>

<div class="min-h-screen flex flex-col">
  {#if error}
    <div class="container mx-auto p-4">
      <div class="alert alert-error flex justify-between items-center">
        <span>{error}</span>
        <button class="btn btn-sm" on:click={() => (error = '')}>✕</button>
      </div>
    </div>
  {/if}

  {#if !loading}<div class="p-3 space-y-3">
      {#if myCharacter}<button class="btn btn-sm btn-dnd" on:click={() => (showOwnSheet = true)}
          >📋 Ver mi ficha · {myCharacter.name}</button
        >{/if}
      {#if isDM}<EncounterTemplates {campaignId} {encounter} {combatants} />{/if}
    </div>{/if}
  <div class="flex flex-1">
    <div class="flex-1">
      {#if loading}
        <div class="flex items-center justify-center h-full">
          <span class="loading loading-spinner loading-lg text-secondary"></span>
        </div>
      {:else if !encounter}
        <div class="flex items-center justify-center h-full p-4">
          <div class="card-parchment max-w-2xl w-full p-5 sm:p-12 corner-ornament text-center">
            <div class="text-6xl mb-4">⚔️</div>
            <h2 class="text-3xl font-medieval text-neutral mb-4">No hay combate activo</h2>
            <p class="text-neutral/70 font-body mb-6">El DM debe iniciar un encuentro para comenzar la batalla</p>

            {#if isDM}
              <button on:click={() => (showCreateEncounterModal = true)} class="btn btn-dnd btn-lg">
                <span class="text-2xl">⚔️</span>
                Iniciar Encuentro
              </button>
            {:else}
              <p class="text-sm text-neutral/50 italic">Esperando que el DM inicie el combate...</p>
            {/if}
          </div>
        </div>
      {:else}
        <div class="p-3 sm:p-4 max-w-5xl mx-auto">
          <!-- HEADER DEL ENCUENTRO -->
          <div class="card-parchment mb-3 sm:mb-6 corner-ornament">
            <div class="card-body p-3 sm:p-5 flex flex-col lg:flex-row justify-between gap-3">
              <!-- Nombre y badges -->
              <div class="flex-1 flex flex-col sm:flex-row sm:items-center sm:gap-4 flex-wrap">
                <h2 class="text-2xl md:text-3xl font-medieval text-neutral mb-2 sm:mb-0">{encounter.name}</h2>
                <div class="flex flex-wrap gap-2 mt-2 sm:mt-0">
                  <div class="badge badge-ornate badge-md">🔄 Ronda {encounter.round}</div>
                  <div class="badge bg-info/30 border-info/50 text-neutral badge-md">👥 {combatantCount} Combatientes</div>
                </div>
              </div>

              <!-- BOTONES DM -->
              {#if isDM}
                <div class="flex flex-wrap gap-2 mt-1 lg:mt-0 w-full sm:w-auto">
                  <button
                    class="btn btn-success btn-sm gap-2 flex-1 sm:flex-none"
                    on:click={() => (showAddCombatantModal = true)}
                  >
                    <span class="text-lg">➕</span> Agregar
                  </button>
                  <button
                    class="btn btn-dnd btn-sm gap-2 flex-1 sm:flex-none"
                    on:click={nextTurn}
                    disabled={combatants.length === 0 || processing}
                  >
                    <span class="text-lg">▶️</span> Siguiente Turno
                  </button>
                  <button class="btn btn-error btn-sm flex-1 sm:flex-none" on:click={endEncounter}> 🏁 Finalizar </button>
                </div>
              {/if}
            </div>

            <!-- TURNO ACTUAL -->
            {#if currentTurnCombatant}
              <div class="bg-gradient-to-r from-secondary/20 to-accent/20 p-4 rounded-lg border-2 border-secondary mt-4">
                <p class="text-sm font-medieval text-neutral/70 mb-1">TURNO ACTUAL</p>
                <p class="text-2xl font-bold font-medieval text-neutral">{currentTurnCombatant.name}</p>
              </div>
            {/if}
          </div>

          <!-- COMBATIENTES -->
          {#if !isDM}<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {#each publicCombatants as fighter}<PublicCombatCard
                  {fighter}
                  current={fighter.id === encounter.activeCombatantId}
                  canViewSheet={!!myCharacter && fighter.characterId === myCharacter.id}
                  on:viewSheet={() => (showOwnSheet = true)}
                />{/each}{#if !publicCombatants.length}<div class="card-parchment p-4 text-neutral">
                  No hay combatientes visibles. El DM puede abrir Combate para actualizar la vista compartida.
                </div>{/if}
            </div>
          {:else if combatants.length === 0}
            <div class="card-parchment p-12 text-center">
              <div class="text-4xl mb-3">🎲</div>
              <p class="text-xl font-medieval text-neutral mb-2">Sin combatientes</p>
              <p class="text-neutral/70 font-body">
                {isDM ? 'Agrega personajes y criaturas para comenzar' : 'Esperando que el DM agregue combatientes'}
              </p>
            </div>
          {:else}
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-4">
              {#each combatants as combatant, index}
                <CombatantCard
                  {combatant}
                  isCurrentTurn={index === encounter.turnIndex % combatants.length}
                  isDM={!!isDM}
                  on:updateHP={openHPModal}
                  on:addCondition={openConditionModal}
                  on:viewSheet={openSheet}
                  on:visibility={(event) => (visibilityCombatant = event.detail)}
                  on:remove={handleRemoveCombatant}
                />
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </div>
  {#if !loading}<details class="p-3" on:toggle={(event) => (activityOpen = event.currentTarget.open)}>
      <summary class="cursor-pointer font-medieval text-secondary">Bitácora de la campaña</summary
      >{#if activityOpen}<ActivityPanel {campaignId} isDM={!!isDM} />{/if}
    </details>{/if}
</div>
{#if visibilityCombatant}{#key visibilityCombatant.id}<CombatVisibilityModal
      fighter={visibilityCombatant}
      on:close={() => (visibilityCombatant = null)}
    />{/key}{/if}

{#if showCreateEncounterModal}
  <div class="modal modal-open z-50">
    <div class="modal-box card-parchment border-4 border-secondary">
      <h3 class="font-bold text-2xl font-medieval text-neutral mb-4 text-center">⚔️ Iniciar Encuentro</h3>

      <div class="form-control">
        <label class="label">
          <span class="label-text font-medieval text-neutral text-lg">
            Nombre del Encuentro <span class="text-error">*</span>
          </span>
        </label>
        <input
          type="text"
          bind:value={encounterName}
          on:input={handleEncounterInput}
          placeholder="Ej: Emboscada de Orcos"
          class="input input-bordered bg-[#2d241c] text-base-content
                 {encounterValidationError && encounterTouched ? 'border-error border-2' : 'border-primary/50'} 
                 text-lg focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/50"
        />

        <!-- Mostrar mensaje de error o ayuda -->
        {#if encounterValidationError && encounterTouched}
          <label class="label">
            <span class="label-text-alt text-error">
              <span class="text-lg">⚠️</span>
              {encounterValidationError}
            </span>
          </label>
        {:else}
          <label class="label">
            <span class="label-text-alt text-neutral/60 italic"> Nombre del encuentro (3-100 caracteres) </span>
          </label>
        {/if}
      </div>

      <div class="modal-action justify-center gap-4">
        <button
          on:click={closeEncounterModal}
          class="btn btn-outline border-2 border-neutral text-neutral hover:bg-neutral hover:text-secondary font-medieval"
        >
          Cancelar
        </button>
        <button on:click={createEncounter} class="btn btn-dnd" disabled={!isEncounterValid}>
          <span class="text-xl">⚔️</span>
          Iniciar Combate
        </button>
      </div>
    </div>
  </div>
{/if}

<HPModal
  bind:isOpen={showHPModal}
  combatant={selectedCombatant}
  isDM={!!isDM}
  busy={processing}
  {error}
  on:health={handleHealth}
  on:close={() => {
    showHPModal = false;
    selectedCombatant = null;
  }}
/>

{#if sheetCombatant && isDM}
  <CombatantSheetModal
    combatant={sheetCombatant}
    currentId={encounter?.activeCombatantId || currentTurnCombatant?.id || ''}
    on:close={() => (sheetCombatant = null)}
  />
{/if}

<ConditionModal
  bind:isOpen={showConditionModal}
  combatant={selectedCombatant}
  isDM={!!isDM}
  busy={processing}
  {error}
  on:add={handleAddCondition}
  on:remove={handleRemoveCondition}
  on:close={() => {
    showConditionModal = false;
    selectedCombatant = null;
  }}
/>
<AddCombatantModal
  bind:isOpen={showAddCombatantModal}
  players={characters}
  on:add={handleAddCombatant}
  on:close={() => (showAddCombatantModal = false)}
/>

{#if showOwnSheet && myCharacter}
  <CharacterPlayModal
    character={myCharacter}
    fighter={myFighter}
    currentId={encounter?.activeCombatantId || currentTurnCombatant?.id || ''}
    on:close={() => (showOwnSheet = false)}
  />
{/if}
