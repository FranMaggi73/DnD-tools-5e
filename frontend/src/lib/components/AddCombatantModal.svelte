<script lang="ts">
  import { untrack } from 'svelte';
  import debounce from 'lodash/debounce';
  import { open5eApi } from '$lib/api/api';
  import type { Monster, MonsterSummary, Character } from '$lib/types';
  import { formatModifier } from '$lib/types';
  import { randomDie } from '$lib/rules/dice';
  import { initiativeTotal } from '$lib/utils/sheetLabels';
  // ===== IMPORTAR VALIDACIONES =====
  import {
    validateHP,
    validateArmorClass,
    validateInitiative,
    validateCharacterName,
    type ValidationResult,
  } from '$lib/utils/validation';

  interface Props {
    isOpen?: boolean;
    /** Personajes que todavía no están en el combate. */
    players?: Character[];
    inCombat?: number;
    onAddCreatures?: (entry: any) => Promise<void>;
    onAddCharacters?: (entries: { character: Character; initiative: number }[]) => Promise<void>;
    onClose?: () => void;
  }

  let { isOpen = false, players = [], inCombat = 0, onAddCreatures, onAddCharacters, onClose }: Props = $props();

  let activeTab = $state<'player' | 'monster'>('player');
  let saving = $state(false);
  let submitError = $state('');

  // Campos generales
  let initiative = $state(0);

  // === MODO GRUPO ===
  let picks = $state<Record<string, { on: boolean; value: number | null }>>({});
  let wasOpen = false;
  $effect.pre(() => {
    const opened = isOpen;
    const available = players;
    untrack(() => {
      if (opened && !wasOpen) activeTab = available.length ? 'player' : 'monster';
      wasOpen = opened;
      if (opened) for (const { id } of available) picks[id] ??= { on: true, value: null };
    });
  });
  const validPick = (value: number | null) => Number.isInteger(value) && Math.abs(value!) <= 100;
  let chosen = $derived(players.filter((entry) => picks[entry.id]?.on));
  let missing = $derived(chosen.filter((entry) => !validPick(picks[entry.id].value)).length);
  function rollFor(character: Character) {
    picks[character.id].value = randomDie(20) + initiativeTotal(character);
  }

  // === MODO MONSTRUO ===
  let count = $state(1);
  let rollInitiative = $state(true);
  let hideStats = $state(false);
  let hidden = $state(false);
  let searchQuery = $state('');
  let suggestions = $state<MonsterSummary[]>([]);
  let selectedMonster: Monster | null = null;
  let loading = $state(false);
  let noResults = $state(false);
  let lookupError = $state('');

  // Campos autocompletables del monstruo
  let name = $state('');
  let maxHp = $state(0);
  let armorClass = $state(10);
  let cr = '';
  let type = '';
  let size = '';
  let alignment = '';

  // ===== ESTADOS DE VALIDACIÓN =====

  let touched = $state({
    name: false,
    initiative: false,
    maxHp: false,
    armorClass: false,
  });

  // ===== VALIDACIÓN REACTIVA =====
  const message = (result: ValidationResult) => (result.valid ? '' : result.error || '');
  let validationErrors = $derived({
    name: touched.name ? message(validateCharacterName(name)) : '',
    initiative: touched.initiative ? message(validateInitiative(initiative)) : '',
    maxHp: touched.maxHp ? message(validateHP(maxHp)) : '',
    armorClass: touched.armorClass ? message(validateArmorClass(armorClass)) : '',
  });

  // Validación del formulario según el tab activo
  let isPlayerValid = $derived(chosen.length > 0 && missing === 0);

  let isMonsterValid =
    $derived(!validationErrors.name &&
    !validationErrors.initiative &&
    !validationErrors.maxHp &&
    !validationErrors.armorClass &&
    name.trim() &&
    maxHp > 0 &&
    armorClass > 0 &&
    Number.isInteger(initiative));

  function handleBlur(field: keyof typeof touched) {
    touched[field] = true;
  }

  function validateCreatureForm(): boolean {
    Object.keys(touched).forEach((key) => {
      touched[key as keyof typeof touched] = true;
    });
    return !Object.values(validationErrors).some(Boolean);
  }

  // Si algo falla, el modal queda abierto con lo que ya se cargó.
  async function submit(action: () => Promise<void> | undefined, keepOpen = false) {
    if (saving) return;
    saving = true;
    submitError = '';
    try {
      await action();
      if (keepOpen) resetForm();
      else handleClose();
    } catch (cause) {
      submitError = cause instanceof Error ? cause.message : 'No se pudo agregar. Reintentá.';
    } finally {
      saving = false;
    }
  }

  function handleAddParty() {
    if (!isPlayerValid) return;
    const entries = chosen.map((character) => ({ character, initiative: picks[character.id].value! }));
    submit(() => onAddCharacters?.(entries));
  }

  const handleSearch = debounce(async () => {
    const query = searchQuery.trim();
    if (!query) {
      suggestions = [];
      noResults = false;
      return;
    }
    loading = true;
    noResults = false;
    lookupError = '';
    try {
      const result = await open5eApi.searchMonsters(query);
      if (searchQuery.trim() !== query || !isOpen) return;
      suggestions = result.results || [];
      noResults = suggestions.length === 0;
    } catch (err) {
      console.error('Error buscando monstruos:', err);
      suggestions = [];
      noResults = true;
      lookupError = 'No se pudo cargar el catálogo. Podés reintentar la búsqueda o crear la criatura manualmente.';
    } finally {
      loading = false;
    }
  }, 150);

  async function selectSuggestion(monster: MonsterSummary) {
    loading = true;
    lookupError = '';
    try {
      selectedMonster = await open5eApi.getMonster(monster.slug);

      name = selectedMonster.name;
      maxHp = selectedMonster.hit_points;
      armorClass = selectedMonster.armor_class;
      cr = selectedMonster.challenge_rating;
      type = selectedMonster.type;
      size = selectedMonster.size;
      alignment = selectedMonster.alignment;

      suggestions = [];
      searchQuery = '';

      // Marcar como tocados después de autocompletar
      touched.name = true;
      touched.maxHp = true;
      touched.armorClass = true;
    } catch {
      lookupError = 'No se pudo cargar la ficha completa. Volvé a seleccionarla.';
    } finally {
      loading = false;
    }
  }

  function handleAddMonster(keepOpen = false) {
    if (!validateCreatureForm()) return;

    const entry = {
      type: 'creature',
      count,
      rollInitiative,
      hideStats,
      hidden,
      initiativeBonus: selectedMonster ? Math.floor((selectedMonster.dexterity - 10) / 2) : 0,
      notes: '',
      name,
      initiative,
      maxHp,
      armorClass,
      cr,
      size,
      alignment,
      creatureSource: selectedMonster ? 'open5e' : '',
      monsterSlug: selectedMonster?.slug || '',
      isNpc: true,
    };
    submit(() => onAddCreatures?.(entry), keepOpen);
  }

  function resetForm() {
    count = 1;
    rollInitiative = true;
    hideStats = false;
    hidden = false;
    selectedMonster = null;
    searchQuery = '';
    suggestions = [];
    noResults = false;
    name = '';
    initiative = 0;
    maxHp = 0;
    armorClass = 10;
    cr = '';
    type = '';
    size = '';
    alignment = '';
    loading = false;

    // Reset validaciones
    Object.keys(touched).forEach((key) => {
      touched[key as keyof typeof touched] = false;
    });
  }

  function handleClose() {
    resetForm();
    picks = {};
    submitError = '';
    onClose?.();
  }
</script>

{#if isOpen}
  <div
    class="modal modal-open z-50"
    role="dialog"
    aria-modal="true"
    aria-labelledby="modal-title"
    onkeydown={(e) => e.key === 'Escape' && handleClose()}
  >
    <div class="modal-box card-parchment w-11/12 max-w-3xl h-11/12 relative flex flex-col">
      <div class="flex flex-col md:flex-row justify-between items-center p-4 border-b-2 border-secondary gap-2 md:gap-4">
        <h3 id="modal-title" class="font-bold text-2xl md:text-3xl font-medieval text-neutral flex-1 text-center md:text-left">
          ⚔️ Agregar Combatiente
        </h3>

        <div class="flex gap-2" role="tablist" aria-label="Tipo de combatiente">
          <button
            role="tab"
            aria-selected={activeTab === 'player'}
            aria-controls="player-panel"
            class="btn btn-sm font-medieval {activeTab === 'player' ? 'btn-primary' : 'btn-outline'}"
            onclick={() => (activeTab = 'player')}>🧝 Grupo</button
          >
          <button
            role="tab"
            aria-selected={activeTab === 'monster'}
            aria-controls="monster-panel"
            class="btn btn-sm font-medieval {activeTab === 'monster' ? 'btn-primary' : 'btn-outline'}"
            onclick={() => (activeTab = 'monster')}>🐉 Monstruo</button
          >
        </div>

        <button
          class="btn btn-sm btn-circle btn-ghost absolute right-2 top-2 md:static"
          onclick={handleClose}
          aria-label="Cerrar modal">✕</button
        >
      </div>

      <!-- CONTENIDO SCROLLEABLE -->
      <div class="flex-1 overflow-y-auto p-4 space-y-4">
        {#if activeTab === 'player'}
          <!-- TAB GRUPO -->
          {#if players.length}
            <div class="space-y-3 text-neutral" id="player-panel" role="tabpanel">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-sm flex-1 min-w-48">Escribí la iniciativa que sacó cada uno, o tirá por ellos.</p>
                <button type="button" class="btn btn-sm btn-outline" disabled={!chosen.length} onclick={() => chosen.forEach(rollFor)}>🎲 Tirar por todos</button>
              </div>
              <ul class="space-y-2">
                {#each players as player (player.id)}
                  {#if picks[player.id]}
                    <li class="flex flex-wrap items-center gap-2 rounded-lg border border-primary/40 bg-neutral/5 p-2">
                      <label class="flex items-center gap-3 flex-1 min-w-40 cursor-pointer">
                        <input type="checkbox" class="checkbox checkbox-sm border-neutral/70 bg-white/30 shrink-0" bind:checked={picks[player.id].on} />
                        <span class="min-w-0">
                          <strong class="block break-words">{player.name}</strong>
                          <span class="text-xs">Vida {player.currentHp}/{player.maxHp} · CA {player.armorClass} · Iniciativa {formatModifier(initiativeTotal(player))}</span>
                        </span>
                      </label>
                      <input
                        type="number"
                        inputmode="numeric"
                        min="-100"
                        max="100"
                        placeholder="—"
                        class="input input-bordered input-sm text-center bg-[#2d241c] text-base-content initiative-input"
                        aria-label={`Iniciativa de ${player.name}`}
                        disabled={!picks[player.id].on}
                        bind:value={picks[player.id].value}
                      />
                      <button type="button" class="btn btn-sm btn-outline" aria-label={`Tirar iniciativa de ${player.name}`} disabled={!picks[player.id].on} onclick={() => rollFor(player)}>🎲</button>
                    </li>
                  {/if}
                {/each}
              </ul>
              {#if missing}<p class="text-sm" role="status">Falta la iniciativa de {missing} {missing === 1 ? 'personaje' : 'personajes'}.</p>{/if}
            </div>
          {:else}
            <p class="text-neutral py-6 text-center" id="player-panel" role="tabpanel">
              {inCombat ? 'Todo el grupo ya está en el combate.' : 'Todavía no hay personajes creados en esta campaña.'}
            </p>
          {/if}
        {:else}
          <!-- TAB MONSTRUO -->
          <div class="space-y-4" id="monster-panel" role="tabpanel">
            <div class="form-control mb-4">
              <label class="label">
                <span class="label-text font-medieval text-neutral">Buscar monstruo en el catálogo</span>
              </label>
              <input
                type="text"
                bind:value={searchQuery}
                placeholder="Ej: kobold, goblin, dragon..."
                class="input input-bordered bg-[#2d241c] text-base-content border-primary/50 w-full"
                oninput={handleSearch}
              />
              <label class="label">
                <span class="label-text-alt text-neutral/80">El catálogo está en inglés: probá con kobold, goblin u orc.</span>
              </label>
            </div>

            <!-- Loading indicator -->
            <div class="grid grid-cols-2 gap-2 my-3">
              <label class="text-sm"
                >Cantidad<input
                  aria-label="Cantidad de criaturas"
                  class="input input-bordered w-full bg-[#2d241c] text-base-content"
                  type="number"
                  min="1"
                  max="20"
                  bind:value={count}
                /></label
              ><label class="flex items-center gap-2 text-sm"
                ><input
                  class="checkbox checkbox-sm border-neutral/70 text-primary bg-white/30 shrink-0"
                  type="checkbox"
                  bind:checked={rollInitiative}
                />Tirar iniciativas</label
              >
            </div>
            <div class="flex flex-wrap gap-3 text-sm mb-3">
              <label class="flex items-center gap-2"
                ><input
                  class="checkbox checkbox-sm border-neutral/70 text-primary bg-white/30 shrink-0"
                  type="checkbox"
                  bind:checked={hidden}
                />Ocultos al grupo</label
              ><label class="flex items-center gap-2"
                ><input
                  class="checkbox checkbox-sm border-neutral/70 text-primary bg-white/30 shrink-0"
                  type="checkbox"
                  bind:checked={hideStats}
                />Reservar vida y CA</label
              >
            </div>
            {#if lookupError}<p class="text-error text-sm" role="alert">{lookupError}</p>{/if}
            {#if loading}
              <div class="flex justify-center items-center py-4">
                <span class="loading loading-spinner loading-md text-secondary"></span>
                <span class="ml-3 text-neutral/70">Buscando criaturas...</span>
              </div>
            {/if}

            <!-- No results message -->
            {#if noResults && !loading}
              <div class="alert bg-warning/20 border-warning/40">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-warning" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fill-rule="evenodd"
                    d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                    clip-rule="evenodd"
                  />
                </svg>
                <div>
                  <p class="font-bold">No se encontraron resultados</p>
                  <p class="text-xs">Intenta con otro nombre o crea el monstruo manualmente</p>
                </div>
              </div>
            {/if}

            <!-- Suggestions -->
            {#if suggestions.length > 0 && !loading}
              <div class="bg-neutral/10 rounded-lg border border-primary/30 p-3">
                <p class="text-xs font-medieval text-neutral/70 mb-2">
                  📖 {suggestions.length} criatura{suggestions.length !== 1 ? 's' : ''} encontrada{suggestions.length !== 1
                    ? 's'
                    : ''}
                </p>
                <div class="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto">
                  {#each suggestions as s}
                    <button
                      onclick={() => selectSuggestion(s)}
                      class="btn btn-ghost text-left border border-primary/30 hover:bg-primary/20
                           flex justify-between w-full p-3 h-auto min-h-[3rem]"
                    >
                      <div class="flex-1">
                        <span class="font-bold text-neutral block">{s.name}</span>
                        <span class="text-xs text-neutral/60">
                          {s.type} | CR {s.challenge_rating}
                        </span>
                        {#if s.catalogSource}<span class="block text-xs text-neutral/60"
                            >{s.catalogSource.name} · {s.catalogSource.edition}</span
                          >{/if}
                      </div>
                      <span class="text-xs badge badge-sm badge-primary"> Seleccionar </span>
                    </button>
                  {/each}
                </div>
              </div>
            {/if}

            <!-- Formulario monstruo (siempre visible) -->
            <div class="space-y-4">
              <div class="form-control">
                <label class="label">
                  <span class="label-text font-medieval text-neutral">
                    Nombre <span class="text-error">*</span>
                  </span>
                </label>
                <input
                  type="text"
                  bind:value={name}
                  onblur={() => handleBlur('name')}
                  placeholder="Nombre de la criatura"
                  class="input input-bordered bg-[#2d241c] text-base-content
                       {validationErrors.name && touched.name ? 'border-error border-2' : 'border-primary/50'} 
                       w-full focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/50"
                />
                {#if validationErrors.name && touched.name}
                  <label class="label">
                    <span class="label-text-alt text-error text-xs">
                      ⚠️ {validationErrors.name}
                    </span>
                  </label>
                {/if}
              </div>

              <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
                {#if !rollInitiative}<div class="form-control">
                  <label class="label">
                    <span class="label-text font-medieval text-neutral">
                      Iniciativa <span class="text-error">*</span>
                    </span>
                  </label>
                  <input
                    type="number"
                    bind:value={initiative}
                    onblur={() => handleBlur('initiative')}
                    min="-100"
                    max="100"
                    class="input input-bordered bg-[#2d241c] text-base-content
                         {validationErrors.initiative && touched.initiative ? 'border-error border-2' : 'border-primary/50'} 
                         w-full focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/50"
                  />
                  {#if validationErrors.initiative && touched.initiative}
                    <label class="label">
                      <span class="label-text-alt text-error text-xs">
                        {validationErrors.initiative}
                      </span>
                    </label>
                  {/if}
                </div>{/if}

                <div class="form-control">
                  <label class="label">
                    <span class="label-text font-medieval text-neutral">
                      Vida máxima <span class="text-error">*</span>
                    </span>
                  </label>
                  <input
                    type="number"
                    bind:value={maxHp}
                    onblur={() => handleBlur('maxHp')}
                    min="1"
                    max="999"
                    class="input input-bordered bg-[#2d241c] text-base-content
                         {validationErrors.maxHp && touched.maxHp ? 'border-error border-2' : 'border-primary/50'} 
                         w-full focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/50"
                  />
                  {#if validationErrors.maxHp && touched.maxHp}
                    <label class="label">
                      <span class="label-text-alt text-error text-xs">
                        {validationErrors.maxHp}
                      </span>
                    </label>
                  {/if}
                </div>

                <div class="form-control">
                  <label class="label">
                    <span class="label-text font-medieval text-neutral">
                      CA <span class="text-error">*</span>
                    </span>
                  </label>
                  <input
                    type="number"
                    bind:value={armorClass}
                    onblur={() => handleBlur('armorClass')}
                    min="1"
                    max="30"
                    class="input input-bordered bg-[#2d241c] text-base-content
                         {validationErrors.armorClass && touched.armorClass ? 'border-error border-2' : 'border-primary/50'} 
                         w-full focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/50"
                  />
                  {#if validationErrors.armorClass && touched.armorClass}
                    <label class="label">
                      <span class="label-text-alt text-error text-xs">
                        {validationErrors.armorClass}
                      </span>
                    </label>
                  {/if}
                </div>
              </div>
            </div>
          </div>
        {/if}
      </div>

      <!-- FOOTER FIJO -->
      {#if submitError}<p class="text-error font-semibold text-sm px-4 pb-2" role="alert">{submitError}</p>{/if}
      <div class="flex justify-center gap-2 sm:gap-4 pt-4 border-t-2 border-secondary flex-wrap">
        <button type="button" onclick={handleClose} disabled={saving} class="btn btn-outline font-medieval flex-1 md:flex-none">Cancelar</button>
        {#if activeTab === 'monster'}
          <button type="button" onclick={() => handleAddMonster(true)} disabled={!isMonsterValid || saving} class="btn btn-outline font-medieval flex-1 md:flex-none">Agregar y seguir</button>
        {/if}
        <button
          type="button"
          onclick={() => (activeTab === 'player' ? handleAddParty() : handleAddMonster())}
          class="btn btn-dnd flex-1 md:flex-none"
          disabled={saving || (activeTab === 'player' ? !isPlayerValid : !isMonsterValid)}
        >
          {saving ? 'Agregando…' : activeTab === 'player' && chosen.length > 1 ? `Agregar a los ${chosen.length}` : 'Agregar'}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .initiative-input { flex: 0 0 4.5rem; width: 4.5rem; }
</style>
