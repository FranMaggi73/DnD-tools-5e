<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName } from '$lib/api/catalogText';
  import { untrack } from 'svelte';
  import { errorText } from '$lib/i18n/errors';
  import debounce from 'lodash/debounce';
  import { api, open5eApi } from '$lib/api/api';
  import { getCreature } from '$lib/api/creatures';
  import { CREATURE_TYPES, isOwn } from '$lib/rules/creatures';
  import { ownCreatures } from '$lib/stores/creatures.svelte';
  import type { Monster, MonsterSummary, Character } from '$lib/types';
  import { formatModifier } from '$lib/types';
  import { randomDie } from '$lib/rules/dice';
  import { initiativeTotal } from '$lib/utils/sheetLabels';
  import { challenge, CHALLENGES, monsterInitiative, monsterLegendary } from '$lib/rules/monsters';
  import EncounterDifficulty from './EncounterDifficulty.svelte';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';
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
    /** Las criaturas que ya pelean y los niveles del grupo, para calcular la dificultad. */
    creatures?: { name: string; cr?: string; monsterSlug?: string }[];
    levels?: number[];
    /** Los personajes que pueden tener una invocación y, si ya pelean, su iniciativa. */
    summoners?: { id: string; name: string; initiative: number | null }[];
    onAddCreatures?: (entry: any) => Promise<void>;
    onAddCharacters?: (entries: { character: Character; initiative: number }[]) => Promise<void>;
    onAskInitiative?: (chosen: Character[]) => Promise<void>;
    onClose?: () => void;
  }

  let { isOpen = false, players = [], inCombat = 0, creatures = [], levels = [], summoners = [], onAddCreatures, onAddCharacters, onAskInitiative, onClose }: Props = $props();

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
  let initiativeBonus = $state<number | null>(0);
  // Los jugadores no conocen estos números: mostrarlos es una decisión del DM.
  let hideStats = $state(true);
  let hidden = $state(false);
  /** El personaje que la invocó, si pelea del lado del grupo. */
  let allyId = $state('');
  let followAlly = $state(true);
  let ally = $derived(summoners.find((entry) => entry.id === allyId));
  let following = $derived(!!ally && ally.initiative !== null && followAlly);
  let searchQuery = $state('');
  let suggestions = $state<MonsterSummary[]>([]);
  let selectedMonster = $state.raw<Monster | null>(null);
  /** Una criatura escrita a mano se puede guardar para la próxima vez. */
  let keep = $state(false);
  let loading = $state(false);
  let noResults = $state(false);
  let lookupError = $state('');

  // Campos autocompletables del monstruo
  let name = $state('');
  let shownAs = $derived(selectedMonster ? catalogName('monsters', name, selectedMonster.slug) : name);
  let maxHp = $state(0);
  let armorClass = $state(10);
  let cr = $state('');
  let legendaryMax = $state<number | null>(0);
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
  let validBonus = $derived(!rollInitiative || (Number.isInteger(initiativeBonus) && Math.abs(initiativeBonus!) <= 30));
  let isPlayerValid = $derived(chosen.length > 0 && missing === 0);

  let isMonsterValid =
    $derived(!validationErrors.name &&
    !validationErrors.initiative &&
    !validationErrors.maxHp &&
    !validationErrors.armorClass &&
    name.trim() &&
    maxHp > 0 &&
    armorClass > 0 &&
    validBonus &&
    Number.isInteger(legendaryMax ?? 0) && (legendaryMax ?? 0) >= 0 && (legendaryMax ?? 0) <= 10 &&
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
      submitError = errorText(cause, m.encounter.add.failed);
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
    // Las propias van primero, y se pueden elegir aunque el catálogo no cargue.
    const own = ownCreatures.find(query);
    try {
      const result = await open5eApi.searchMonsters(query);
      if (searchQuery.trim() !== query || !isOpen) return;
      suggestions = [...own, ...(result.results || [])];
      noResults = suggestions.length === 0;
    } catch (err) {
      console.error('Error buscando monstruos:', err);
      suggestions = own;
      noResults = !own.length;
      lookupError = m.encounter.add.catalogFailed;
    } finally {
      loading = false;
    }
  }, 150);

  async function selectSuggestion(monster: MonsterSummary) {
    loading = true;
    lookupError = '';
    try {
      selectedMonster = await getCreature(monster.slug);

      name = selectedMonster.name;
      maxHp = selectedMonster.hit_points;
      armorClass = selectedMonster.armor_class;
      initiativeBonus = monsterInitiative(selectedMonster);
      cr = challenge(selectedMonster.challenge_rating);
      legendaryMax = monsterLegendary(selectedMonster);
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
      lookupError = m.encounter.add.sheetFailed;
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
      initiativeBonus: initiativeBonus ?? 0,
      notes: '',
      name,
      initiative,
      maxHp,
      armorClass,
      cr,
      legendaryMax: legendaryMax ?? 0,
      size,
      alignment,
      isNpc: true,
      ...(ally ? { allyId: ally.id, allyName: ally.name, followAlly: following } : {}),
    };
    submit(async () => {
      if (!selectedMonster && keep) {
        const sheet = { name, hit_points: maxHp, armor_class: armorClass, challenge_rating: cr, initiative_bonus: initiativeBonus };
        // Queda elegida: si después falla el agregado, reintentar no la guarda dos veces.
        selectedMonster = await getCreature(await api.saveCreature(sheet));
      }
      const slug = selectedMonster?.slug || '';
      await onAddCreatures?.({ ...entry, creatureSource: !slug ? '' : isOwn(slug) ? 'own' : 'open5e', monsterSlug: slug });
    }, keepOpen);
  }

  function resetForm() {
    count = 1;
    rollInitiative = true;
    initiativeBonus = 0;
    hideStats = true;
    hidden = false;
    allyId = '';
    followAlly = true;
    selectedMonster = null;
    keep = false;
    searchQuery = '';
    suggestions = [];
    noResults = false;
    name = '';
    initiative = 0;
    maxHp = 0;
    armorClass = 10;
    cr = '';
    legendaryMax = 0;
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
  <Dialog title={m.encounter.add.title} size="md" tall busy={saving} onClose={handleClose}>
    {#snippet top()}
      <div class="segmented" role="tablist" aria-label={m.encounter.add.tabs}>
        <button type="button" role="tab" aria-selected={activeTab === 'player'} aria-controls="player-panel" onclick={() => (activeTab = 'player')}><Icon name="users" />{m.encounter.add.party}</button>
        <button type="button" role="tab" aria-selected={activeTab === 'monster'} aria-controls="monster-panel" onclick={() => (activeTab = 'monster')}><Icon name="skull" />{m.encounter.add.monster}</button>
      </div>
    {/snippet}

    {#if activeTab === 'player'}
      <div id="player-panel" role="tabpanel">
        {#if players.length}
          <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
            <p class="flex-1 min-w-48">{m.encounter.add.partyIntro}</p>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn" disabled={!chosen.length || saving} onclick={() => submit(() => onAskInitiative?.(chosen))}><Icon name="users" />{m.encounter.add.askEach}</button>
              <button type="button" class="btn" disabled={!chosen.length || saving} onclick={() => chosen.forEach(rollFor)}><Icon name="d20" />{m.encounter.add.rollAll}</button>
            </div>
          </div>
          <ul>
            {#each players as player (player.id)}
              {#if picks[player.id]}
                <li class="flex items-center gap-2 border-t border-ink/20 py-2.5">
                  <label class="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                    <input type="checkbox" class="checkbox" bind:checked={picks[player.id].on} />
                    <span class="min-w-0">
                      <strong class="block break-words leading-tight">{player.name}</strong>
                      <span class="text-ink-soft">{m.encounter.add.playerLine(formatModifier(initiativeTotal(player)), player.currentHp, player.maxHp)}</span>
                    </span>
                  </label>
                  <input
                    type="number"
                    inputmode="numeric"
                    min="-100"
                    max="100"
                    placeholder="—"
                    class="input w-16 shrink-0 px-1 text-center text-lg font-bold"
                    aria-label={m.encounter.add.initiativeOf(player.name)}
                    disabled={!picks[player.id].on}
                    bind:value={picks[player.id].value}
                  />
                  <button type="button" class="btn-icon shrink-0" title={m.encounter.add.rollInitiative} aria-label={m.encounter.add.rollInitiativeOf(player.name)} disabled={!picks[player.id].on} onclick={() => rollFor(player)}><Icon name="d20" class="text-2xl" /></button>
                </li>
              {/if}
            {/each}
          </ul>
          {#if missing}<p class="border-t border-ink/20 pt-2.5 text-ink-soft" role="status">{m.encounter.add.missing(missing)}</p>{/if}
        {:else}
          <p class="py-8 text-center">{inCombat ? m.encounter.add.allFighting : m.encounter.add.noCharacters}</p>
        {/if}
      </div>
    {:else}
      <div class="space-y-4" id="monster-panel" role="tabpanel">
        <label class="field">{m.encounter.add.search}
          <input type="search" bind:value={searchQuery} placeholder={m.catalog.examples.monsters} class="input" oninput={handleSearch} />
          <small>{m.encounter.add.searchHint}</small>
        </label>
        {#if ownCreatures.all.length && !searchQuery.trim() && !name.trim()}
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-ink-soft">{m.encounter.add.yours}</span>
            {#each ownCreatures.all.slice(0, 6) as own (own.slug)}<button type="button" class="btn max-w-full" onclick={() => selectSuggestion(own)}><span class="truncate">{own.name}</span></button>{/each}
            {#if ownCreatures.all.length > 6}<span class="text-ink-soft">{m.encounter.add.moreOwn(ownCreatures.all.length - 6)}</span>{/if}
          </div>
        {/if}
        {#if lookupError}<p class="notice" role="alert">{lookupError}</p>{/if}
        {#if loading}<p class="flex items-center gap-2" role="status"><span class="loading loading-spinner loading-sm"></span> {m.encounter.add.searching}</p>{/if}
        {#if noResults && !loading && !lookupError}<p>{m.encounter.add.noneFound}</p>{/if}
        {#if suggestions.length > 0 && !loading}
          <ul class="max-h-64 overflow-y-auto rounded-lg border border-ink/20">
            {#each suggestions as s}
              <li class="border-b border-ink/20 last:border-0">
                <button type="button" class="row-button flex items-center justify-between gap-3" onclick={() => selectSuggestion(s)}>
                  <span class="min-w-0"><strong class="block">{catalogName('monsters', s.name, s.slug)}</strong><span class="text-ink-soft">{isOwn(s.slug) ? m.encounter.add.ownType(CREATURE_TYPES[s.type] || s.type) : CREATURE_TYPES[s.type] || s.type}{s.catalogSource ? `${m.rules.items.separator}${s.catalogSource.name} ${s.catalogSource.edition}` : ''}</span></span>
                  {#if s.challenge_rating}<span class="shrink-0 text-ink-soft">{m.encounter.add.challengeOf(s.challenge_rating)}</span>{/if}
                </button>
              </li>
            {/each}
          </ul>
        {/if}

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-ink/20 pt-4">
          <div class="col-span-2"><label class="field">{m.encounter.add.name}
            <input type="text" bind:value={name} onblur={() => handleBlur('name')} class="input" aria-invalid={!!validationErrors.name} />
            {#if validationErrors.name}<span class="field-error">{validationErrors.name}</span>{:else}<small>{shownAs !== name ? m.catalog.shownAs(shownAs) : m.encounter.add.nameHint}</small>{/if}
          </label></div>
          <label class="field">{m.encounter.add.maxHp}
            <input type="number" inputmode="numeric" min="1" max="999" bind:value={maxHp} onblur={() => handleBlur('maxHp')} class="input" aria-invalid={!!validationErrors.maxHp} />
            {#if validationErrors.maxHp}<span class="field-error">{validationErrors.maxHp}</span>{/if}
          </label>
          <label class="field">{m.encounter.add.ac}
            <input type="number" inputmode="numeric" min="1" max="30" bind:value={armorClass} onblur={() => handleBlur('armorClass')} class="input" aria-invalid={!!validationErrors.armorClass} />
            {#if validationErrors.armorClass}<span class="field-error">{validationErrors.armorClass}</span>{/if}
          </label>
          <label class="field">{m.encounter.add.count}<input aria-label={m.encounter.add.countLabel} class="input" type="number" inputmode="numeric" min="1" max="20" bind:value={count} /></label>
          {#if following}<!-- Actúa con quien la trajo. -->{:else if rollInitiative}<label class="field">{m.encounter.add.initiativeBonus}
            <input type="number" min="-30" max="30" bind:value={initiativeBonus} class="input" aria-invalid={!validBonus} />
            {#if !validBonus}<span class="field-error">{m.encounter.add.bonusRange}</span>{/if}
          </label>{:else}<label class="field">{m.encounter.add.initiative}
            <input type="number" min="-100" max="100" bind:value={initiative} onblur={() => handleBlur('initiative')} class="input" aria-invalid={!!validationErrors.initiative} />
            {#if validationErrors.initiative}<span class="field-error">{validationErrors.initiative}</span>{/if}
          </label>{/if}
          <label class="field">{m.encounter.challenge}<select class="select" bind:value={cr}><option value="">{m.encounter.noData}</option>{#each CHALLENGES as value}<option {value}>{value}</option>{/each}</select></label>
          <label class="field">{m.encounter.add.legendary}<input aria-label={m.encounter.add.legendaryLabel} class="input" type="number" inputmode="numeric" min="0" max="10" bind:value={legendaryMax} /></label>
        </div>
        {#if name.trim() && cr && !ally}<EncounterDifficulty {levels} creatures={[...creatures, ...Array.from({ length: Math.min(20, Math.max(1, count || 1)) }, () => ({ name, cr }))]} />{/if}
        {#if summoners.length}
          <label class="field">{m.encounter.add.side}<select class="select" bind:value={allyId} onchange={() => (hideStats = !allyId)}><option value="">{m.encounter.add.dmSide}</option>{#each summoners as entry (entry.id)}<option value={entry.id}>{m.encounter.add.summonOf(entry.name)}</option>{/each}</select>
            {#if ally}<small>{m.encounter.add.summonHint(ally.name)}</small>{/if}
          </label>
        {/if}
        <div class="space-y-3">
          {#if ally && ally.initiative !== null}<label class="flex items-center gap-2.5"><input class="checkbox" type="checkbox" bind:checked={followAlly} />{m.encounter.add.follow(ally.name)}</label>{/if}
          {#if !selectedMonster && name.trim()}<label class="flex items-start gap-2.5"><input class="checkbox" type="checkbox" bind:checked={keep} /><span>{m.encounter.add.keep}<span class="block text-ink-soft">{m.encounter.add.keepHint}</span></span></label>{/if}
          {#if !following}<label class="flex items-center gap-2.5"><input class="checkbox" type="checkbox" bind:checked={rollInitiative} />{count > 1 ? m.encounter.add.rollTheirsGroup : m.encounter.add.rollTheirs}</label>{/if}
          <label class="flex items-center gap-2.5"><input class="checkbox" type="checkbox" bind:checked={hidden} />{m.encounter.add.hide}</label>
          <label class="flex items-start gap-2.5"><input class="checkbox" type="checkbox" bind:checked={hideStats} /><span>{m.encounter.hideStats}<span class="block text-ink-soft">{hideStats ? m.encounter.add.statsHidden : m.encounter.add.statsShown}</span></span></label>
        </div>
      </div>
    {/if}
    {#if submitError}<p class="notice mt-3" role="alert">{submitError}</p>{/if}

    {#snippet footer()}
      {#if activeTab === 'monster'}
        <button type="button" class="btn" onclick={() => handleAddMonster(true)} disabled={!isMonsterValid || saving}>{m.encounter.add.addMore}</button>
      {:else}<button type="button" class="btn" onclick={handleClose} disabled={saving}>{m.common.cancel}</button>{/if}
      <button type="button" class="btn btn-primary" onclick={() => (activeTab === 'player' ? handleAddParty() : handleAddMonster())} disabled={saving || (activeTab === 'player' ? !isPlayerValid : !isMonsterValid)}>
        {saving ? m.encounter.add.adding : activeTab === 'player' && chosen.length > 1 ? m.encounter.add.addAll(chosen.length) : m.encounter.add.add}
      </button>
    {/snippet}
  </Dialog>
{/if}
