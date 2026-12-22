<script lang="ts">
  import CharacterPlayModal from '$lib/components/CharacterPlayModal.svelte';
  import PublicCombatCard from '$lib/components/PublicCombatCard.svelte';
  import ActivityPanel from '$lib/components/ActivityPanel.svelte';
  import EncounterTemplates from '$lib/components/EncounterTemplates.svelte';
  import CombatVisibilityModal from '$lib/components/CombatVisibilityModal.svelte';
  import type { PublicCombatant } from '$lib/rules/tablePlay';
  import { onMount, onDestroy, tick } from 'svelte';
  import { page } from '$app/stores';
  import { userStore } from '$lib/stores/authStore';
  import { api } from '$lib/api/api';
  import type { HealthAction, ConditionName } from '$lib/rules/2024';
  import { fromDoc } from '$lib/api/firestore';
  import type { Campaign, Encounter, Combatant, Character } from '$lib/types';
  import CombatantCard from '$lib/components/CombatantCard.svelte';
  import TurnBar from '$lib/components/TurnBar.svelte';
  import Icon from '$lib/components/Icon.svelte';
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
  let encounterTouched = $state(false);

  function handleEncounterInput() {
    encounterTouched = true;
  }

  let campaign = $state<Campaign | null>(null);
  let encounter = $state<Encounter | null>(null);
  let combatants = $state<Combatant[]>([]);
  let characters = $state<Character[]>([]);
  let loading = $state(true);
  let error = $state('');
  let processing = $state(false);
  let publicCombatants = $state<PublicCombatant[]>([]);
  let charactersUnsubscribe: (() => void) | null = null;
  let visibilityCombatant = $state<Combatant | null>(null);
  let activityOpen = $state(false);
  let migrationAttempted = '';
  let showOwnSheet = $state(false);

  let showAddCombatantModal = $state(false);
  let showCreateEncounterModal = $state(false);
  let encounterName = $state('');

  // Modales de gestión
  let showHPModal = $state(false);
  let showConditionModal = $state(false);
  let selectedCombatant = $state<Combatant | null>(null);
  let sheetCombatant = $state<Combatant | null>(null);

  // ===== NUEVO: Variables para listeners =====
  let encounterUnsubscribe: (() => void) | null = null;
  let combatantsUnsubscribe: (() => void) | null = null;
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

    if (!validateEncounterName(encounterName).valid) return;

    try {
      await api.createEncounter(campaignId, encounterName);
      showCreateEncounterModal = false;
      encounterName = '';
      encounterTouched = false;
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

  // Los errores vuelven al modal, que sigue abierto con lo cargado.
  async function handleAddCreatures(entry: any) {
    if (!encounter) return;
    await api.addCreatureGroup(encounter.id, entry);
  }
  async function handleAddCharacters(entries: { character: Character; initiative: number }[]) {
    if (!encounter) return;
    for (const { character, initiative } of entries) {
      await api.addCombatant(encounter.id, {
        type: 'character',
        characterId: character.id,
        name: character.name,
        maxHp: character.maxHp,
        armorClass: character.armorClass,
        initiative,
        isNpc: false,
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
      error = cause.message;
      return false;
    } finally {
      processing = false;
    }
  }
  const quickHealth = (combatant: Combatant, action: HealthAction) => run(() => api.applyCombatantHealth(combatant.id, action));
  const changeInitiative = (combatant: Combatant, initiative: number) => run(() => api.updateCombatant(combatant.id, { initiative }));
  function restartTurns() {
    if (!encounter || !confirm('¿Volver a la ronda 1, desde la iniciativa más alta? La vida y las condiciones no cambian.')) return;
    const id = encounter.id;
    run(() => api.resetEncounter(id));
  }

  async function handleRemoveCombatant(combatant: Combatant) {
    if (!confirm(`¿Sacar a ${combatant.name} del combate?`)) return;
    try {
      await api.removeCombatant(combatant.id);
      // El listener actualizará automáticamente
    } catch (err: any) {
      error = err.message;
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
    encounterTouched = false;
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
  let combatantCount = $derived(isDM ? combatants.length : publicCombatants.length);
  let currentTurnCombatant = $derived(isDM
    ? encounter && combatants.length
      ? combatants[encounter.turnIndex % combatants.length]
      : null
    : publicCombatants.find((c) => c.id === encounter?.activeCombatantId) || null);
  let nextCombatant = $derived.by(() => {
    const order: { id: string; name: string; characterId?: string }[] = isDM ? combatants : publicCombatants;
    const index = order.findIndex((entry) => entry.id === currentTurnCombatant?.id);
    return index < 0 || order.length < 2 ? null : order[(index + 1) % order.length];
  });
  let turnId = $derived(currentTurnCombatant?.id || '');
  // El DM también puede tener personaje, pero el aviso de turno es para los jugadores.
  let myTurn = $derived(!isDM && !!myCharacter && !!currentTurnCombatant && currentTurnCombatant.characterId === myCharacter.id);
  $effect(() => {
    headerTitle.set(myTurn ? '¡Es tu turno!' : 'Combate');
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

<div class="ui-text min-h-screen flex flex-col">
  {#if error}
    <div class="fixed inset-x-3 top-16 lg:top-24 z-40 mx-auto max-w-xl" role="alert">
      <div class="alert alert-error flex justify-between items-center shadow-xl">
        <span>{error}</span>
        <button class="btn btn-sm" aria-label="Cerrar aviso" onclick={() => (error = '')}>✕</button>
      </div>
    </div>
  {/if}

  {#if !loading && isDM && !encounter}<div class="w-full max-w-6xl mx-auto px-3 sm:px-4 pt-3"><EncounterTemplates {campaignId} {encounter} {combatants} /></div>{/if}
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
            <h2 class="text-2xl sm:text-3xl font-medieval font-bold mb-3">No hay combate activo</h2>
            <p class="mb-6">
              {isDM ? 'Iniciá un encuentro y sumá al grupo y a las criaturas.' : 'Cuando el DM inicie un encuentro, va a aparecer acá.'}
            </p>
            <div class="flex flex-wrap justify-center gap-3">
              {#if isDM}<button onclick={() => (showCreateEncounterModal = true)} class="btn-ink">Iniciar encuentro</button>{/if}
              {#if myCharacter}<button class="btn-quiet" onclick={() => (showOwnSheet = true)}><Icon name="sheet" />Mi ficha</button>{/if}
            </div>
          </div>
        </div>
      {:else}
        <div class="p-3 sm:p-4 max-w-6xl mx-auto">
          <!-- HEADER DEL ENCUENTRO -->
          <div class="encounter-header">
            <div class="min-w-0 basis-60 grow">
              <h2>{encounter.name}</h2>
              <p>{combatantCount} {combatantCount === 1 ? 'combatiente' : 'combatientes'}</p>
            </div>
            <div class="flex flex-wrap gap-2">
              {#if myCharacter}<button class="btn-quiet" onclick={() => (showOwnSheet = true)}><Icon name="sheet" />Mi ficha</button>{/if}
              {#if isDM}
                <button class="btn-quiet" onclick={() => (showAddCombatantModal = true)}><Icon name="plus" />Agregar</button>
                {#if combatants.length}<button class="btn-icon" title="Volver a la ronda 1" aria-label="Volver a la ronda 1, desde la iniciativa más alta" disabled={processing} onclick={restartTurns}><Icon name="restart" /></button>{/if}
                <button class="btn-quiet" onclick={endEncounter}><Icon name="flag" />Finalizar</button>
              {/if}
            </div>
          </div>

          <!-- TURNO ACTUAL: queda fijo arriba mientras se recorren los combatientes. -->
          {#if combatantCount}
            <TurnBar
              round={encounter.round}
              current={currentTurnCombatant?.name || ''}
              next={nextCombatant?.name || ''}
              mine={myTurn}
              mineNext={!isDM && !!myCharacter && nextCombatant?.characterId === myCharacter.id}
              turnKey={`${encounter.round}-${turnId}`}
              canAdvance={!!isDM}
              busy={processing}
              onNext={nextTurn}
            />
          {/if}

          <!-- COMBATIENTES -->
          {#if !isDM}<ol class="parchment-sheet" aria-label="Combatientes por orden de iniciativa">
              {#each publicCombatants as fighter (fighter.id)}<PublicCombatCard
                  {fighter}
                  current={fighter.id === encounter.activeCombatantId}
                  canViewSheet={!!myCharacter && fighter.characterId === myCharacter.id}
                  onViewSheet={() => (showOwnSheet = true)}
                />{/each}{#if !publicCombatants.length}<li class="p-4">
                  No hay combatientes visibles. El DM puede abrir Combate para actualizar la vista compartida.
                </li>{/if}
            </ol>
          {:else if combatants.length === 0}
            <div class="parchment-sheet p-8 text-center">
              <p class="text-xl font-bold">Todavía no hay combatientes</p>
              <p class="mb-4">Sumá al grupo y a las criaturas.</p>
              <button class="btn-ink" onclick={() => (showAddCombatantModal = true)}><Icon name="plus" />Agregar</button>
            </div>
          {:else}
            <ol class="parchment-sheet" aria-label="Combatientes por orden de iniciativa">
              {#each combatants as combatant, index (combatant.id)}
                <CombatantCard
                  {combatant}
                  isCurrentTurn={index === encounter.turnIndex % combatants.length}
                  busy={processing}
                  onHealth={quickHealth}
                  onInitiative={changeInitiative}
                  onUpdateHP={openHPModal}
                  onAddCondition={openConditionModal}
                  onViewSheet={openSheet}
                  onVisibility={(combatant) => (visibilityCombatant = combatant)}
                  onRemove={handleRemoveCombatant}
                />
              {/each}
            </ol>
          {/if}
        </div>
      {/if}
    </div>
  </div>
  <!-- Con un combate en curso, las plantillas quedan abajo: arriba va lo que se usa en cada turno. -->
  {#if !loading && isDM && encounter}<div class="w-full max-w-6xl mx-auto px-3 sm:px-4 pt-3"><EncounterTemplates {campaignId} {encounter} {combatants} /></div>{/if}
  {#if !loading}<details class="w-full max-w-6xl mx-auto px-3 sm:px-4 py-3" ontoggle={(event) => (activityOpen = event.currentTarget.open)}>
      <summary class="cursor-pointer font-bold text-[#ecdcb6]">Bitácora de la campaña</summary
      >{#if activityOpen}<ActivityPanel {campaignId} isDM={!!isDM} />{/if}
    </details>{/if}
</div>
{#if visibilityCombatant}{#key visibilityCombatant.id}<CombatVisibilityModal
      fighter={visibilityCombatant}
      onClose={() => (visibilityCombatant = null)}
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
          oninput={handleEncounterInput}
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
          onclick={closeEncounterModal}
          class="btn btn-outline border-2 border-neutral text-neutral hover:bg-neutral hover:text-secondary font-medieval"
        >
          Cancelar
        </button>
        <button onclick={createEncounter} class="btn btn-dnd" disabled={!isEncounterValid}>
          <span class="text-xl">⚔️</span>
          Iniciar Combate
        </button>
      </div>
    </div>
  </div>
{/if}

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
    currentId={encounter?.activeCombatantId || currentTurnCombatant?.id || ''}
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
  onAddCreatures={handleAddCreatures}
  onAddCharacters={handleAddCharacters}
  onClose={() => (showAddCombatantModal = false)}
/>

{#if showOwnSheet && myCharacter}
  <CharacterPlayModal
    character={myCharacter}
    fighter={myFighter}
    currentId={encounter?.activeCombatantId || currentTurnCombatant?.id || ''}
    onClose={() => (showOwnSheet = false)}
  />
{/if}

<style>
  .encounter-header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; padding-inline: 0.25rem; color: var(--parchment); }
  .encounter-header h2 { font-size: clamp(1.375rem, 5vw, 2rem); font-weight: 600; line-height: 1.2; overflow-wrap: break-word; }
</style>
