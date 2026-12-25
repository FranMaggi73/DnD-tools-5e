<!-- frontend/src/lib/components/AddItemModal.svelte -->
<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte';
  import { m } from '$lib/i18n';
  import { catalogLine, catalogName } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
  import { compareText } from '$lib/i18n/format';
  import { statusLabel } from '$lib/utils/catalogLabels';
  import { catalogApi, type CatalogManifest } from '$lib/api/catalog';
  import { libraryFilters, type LibraryFilters, type LibrarySearch } from '$lib/rules/library';
  import LibrarySubfilters from './LibrarySubfilters.svelte';
  import debounce from 'lodash/debounce';
  import { open5eInventoryApi, type InventoryItem, type Open5eItem, type WeaponData, type ArmorData } from '$lib/api/inventory';
  import { validateCompleteItem, type CreateItemData } from '$lib/utils/validation';
  import { ITEM_TYPES, categoryLabel, rarityLabel } from '$lib/utils/itemLabels';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';
  import WeaponFields from './WeaponFields.svelte';
  import ArmorFields from './ArmorFields.svelte';
  import { armorFormFromData, armorDataFromForm, validateArmorForm } from '$lib/utils/armorForm';
  import { weaponFormFromData, weaponDataFromForm, validateWeaponForm } from '$lib/utils/weaponForm';

  interface Props {
    isOpen?: boolean;
    characterId?: string;
    busy?: boolean;
    error?: string;
    /** El DM puede entregarlo sin que el jugador sepa qué es. */
    canHide?: boolean;
    onAdd?: (item: Omit<InventoryItem, 'id' | 'characterId' | 'campaignId' | 'createdAt' | 'updatedAt'>, shown?: { name: string; description: string }) => void;
    onClose?: () => void;
  }

  let {
    isOpen = false,
    characterId = '',
    busy = false,
    error = '',
    canHide = false,
    onAdd,
    onClose
  }: Props = $props();

  let searchQuery = $state('');
  let suggestions = $state<Open5eItem[]>([]);
  let selectedItem = $state.raw<Open5eItem | null>(null);
  let loading = $state(false);
  let noResults = $state(false);
  let selectedTypeFilter = $state<string>('all');

  let filters = $state<LibraryFilters>({});
  let edition = $state('all');
  let scope = $state('all');
  let source = $state('');
  let manifest = $state<CatalogManifest | null>(null);
  let loadingManifest = $state(false);
  let resultsElement = $state<HTMLDivElement | undefined>();
  let contentElement = $state<HTMLDivElement | undefined>();
  let searchGeneration = 0;
  let searchError = $state('');
  let searched = $state(false);
  async function loadManifest() {
    loadingManifest = true;
    try {
      manifest = await catalogApi.manifest();
    } catch {
      searchError = m.inventory.add.booksFailed;
    }
  }

  // Modo manual
  let manualMode = $state(false);
  let weaponForm = $state(weaponFormFromData());
  let originalWeapon: WeaponData | undefined;
  let originalArmor: ArmorData | undefined;
  let armorForm = $state(armorFormFromData());
  let lastArmorType = '';
  let manualForm = $state({
    name: '',
    type: 'other',
    description: '',
    quantity: 1,
    value: 0,
  });

  /** El formulario guarda el original en inglés: si en la ficha se va a ver otro nombre, se avisa. */
  let shownAs = $derived(selectedItem ? catalogName('items', manualForm.name, selectedItem.slug) : manualForm.name);

  // ✅ NUEVO: Estados de validación
  let loadError = $state('');
  let touched = $state(false);
  let hidden = $state(false);
  let shown = $state({ name: '', description: '' });

  function criteria(): Omit<LibrarySearch, 'kind'> {
    return {
      query: searchQuery.trim(),
      type: selectedTypeFilter === 'all' ? '' : selectedTypeFilter,
      edition,
      scope,
      source,
      filters: libraryFilters(filters),
    };
  }
  function invalidateSearch() {
    searchGeneration++;
    loading = false;
    suggestions = [];
    noResults = false;
    searched = false;
    searchError = '';
  }
  const handleSearch = debounce(() => {
    if (searchQuery.trim()) runSearch();
  }, 150);
  onDestroy(() => {
    searchGeneration++;
    handleSearch.cancel();
  });
  async function runSearch(showResults = false) {
    handleSearch.cancel();
    const generation = ++searchGeneration;
    const requested = criteria();
    loading = true;
    noResults = false;
    searchError = '';
    searched = true;
    try {
      const result = await catalogApi.searchInventoryItems(requested);
      if (generation !== searchGeneration || JSON.stringify(requested) !== JSON.stringify(criteria()) || !isOpen || manualMode)
        return;
      suggestions = result.results;
      noResults = suggestions.length === 0;
      if (!manifest) manifest = await catalogApi.manifest();
      if (showResults) {
        await tick();
        if (generation === searchGeneration) resultsElement?.scrollIntoView({ block: 'start' });
      }
    } catch (cause) {
      if (generation === searchGeneration) {
        suggestions = [];
        searchError = errorText(cause, m.inventory.add.searchFailed);
      }
    } finally {
      if (generation === searchGeneration) loading = false;
    }
  }

  // ✅ MEJORADO: Selección de item con mejor manejo de errores
  async function selectItem(item: Open5eItem) {
    handleSearch.cancel();
    const generation = ++searchGeneration;
    loading = true;
    noResults = false;
    loadError = '';

    try {
      const category = (item as any).source || 'magicitems';
      let fullItem: Open5eItem | any = item;

      // ✅ CORREGIDO: Solo fetch si source está definido
      if ((item as any).source) {
        fullItem = await open5eInventoryApi.getItem(item.slug, category);
      }
      if (generation !== searchGeneration || !isOpen || manualMode) return;

      fullItem = { ...fullItem, source: category };
      selectedItem = fullItem;

      // Convertir a formato de inventario
      const converted = open5eInventoryApi.convertToInventoryItem(fullItem);
      originalWeapon = converted.weaponData;
      weaponForm = weaponFormFromData(originalWeapon);
      originalArmor = converted.armorData;
      armorForm = armorFormFromData(originalArmor, converted.type);
      lastArmorType = converted.type || '';

      manualForm = {
        name: converted.name || fullItem.name || '',
        type: converted.type || 'other',
        description: open5eInventoryApi.cleanDescription(converted.description || fullItem.desc || '', 500),
        quantity: 1,
        value: typeof converted.value === 'number' ? converted.value : parseFloat(String(converted.value || 0)) || 0,
      };

      suggestions = [];
      searchQuery = '';
      manualMode = true;
      await tick();
      contentElement?.scrollIntoView({ block: 'start' });
    } catch (err) {
      if (generation !== searchGeneration) return;
      console.error('Error selecting item:', err);
      loadError = m.inventory.add.loadFailed;
    } finally {
      if (generation === searchGeneration) loading = false;
    }
  }

  function manualItem(): CreateItemData {
    return {
      name: manualForm.name,
      type: manualForm.type,
      description: manualForm.description,
      quantity: manualForm.quantity,
      value: manualForm.value,
    };
  }

  function itemError(): string {
    const result = validateCompleteItem(manualItem());
    if (!result.valid) return result.error || '';
    if (hidden && canHide && !shown.name.trim()) return m.inventory.errors.shownName;
    if (manualForm.quantity < 1 || manualForm.quantity > 999) return m.inventory.add.quantityRange;
    if (manualForm.type === 'weapon') return validateWeaponForm(weaponForm);
    if (['armor', 'shield'].includes(manualForm.type)) return validateArmorForm(armorForm);
    return '';
  }

  function handleAddItem() {
    if (busy) return;
    touched = true;

    if (itemError()) return;
    const itemData = manualItem();

    const fullItemData = {
      ...itemData,
      weaponData: manualForm.type === 'weapon' ? weaponDataFromForm(weaponForm, originalWeapon) : undefined,
      armorData:
        manualForm.type === 'armor' || manualForm.type === 'shield'
          ? armorDataFromForm(armorForm, originalArmor, manualForm.type)
          : undefined,
      open5eSlug: selectedItem?.slug,
      rarity: selectedItem?.rarity,
      ...(!['weapon', 'armor', 'shield'].includes(manualForm.type) && selectedItem
        ? {
            isMagical: open5eInventoryApi.convertToInventoryItem(selectedItem).isMagical || false,
            requiresAttunement: open5eInventoryApi.convertToInventoryItem(selectedItem).requiresAttunement || false,
          }
        : {}),
    };

    onAdd?.(fullItemData, canHide && hidden ? { ...shown } : undefined);
  }

  function resetForm() {
    searchGeneration++;
    handleSearch.cancel();
    filters = {};
    edition = 'all';
    scope = 'all';
    source = '';
    selectedTypeFilter = 'all';
    searchError = '';
    searched = false;

    searchQuery = '';
    suggestions = [];
    selectedItem = null;
    originalWeapon = undefined;
    originalArmor = undefined;
    weaponForm = weaponFormFromData();
    armorForm = armorFormFromData();
    lastArmorType = '';
    manualMode = false;
    manualForm = {
      name: '',
      type: 'other',
      description: '',
      quantity: 1,
      value: 0,
    };
    noResults = false;
    loading = false;
    loadError = '';
    touched = false;
    hidden = false;
    shown = { name: '', description: '' };
  }
  function handleClose() {
    if (busy) return;
    resetForm();
    onClose?.();
  }

  function startManualMode() {
    searchGeneration++;
    handleSearch.cancel();
    loading = false;
    manualMode = true;
    suggestions = [];
    searchQuery = '';
  }

  let searchSignature = $derived(JSON.stringify([searchQuery.trim(), selectedTypeFilter, filters, edition, scope, source]));
  // Cambiar cualquier criterio descarta los resultados anteriores.
  $effect(() => {
    searchSignature;
    untrack(invalidateSearch);
  });
  $effect(() => {
    if (isOpen && !manifest && !loadingManifest) loadManifest();
  });
  $effect.pre(() => {
    if (['armor', 'shield'].includes(manualForm.type) && manualForm.type !== lastArmorType) {
      armorForm = armorFormFromData(originalArmor, manualForm.type);
      lastArmorType = manualForm.type;
    }
  });
  // ✅ NUEVO: Validación reactiva
  let validationError = $derived(touched && manualMode ? itemError() : '');
  $effect(() => {
    if (!isOpen) untrack(resetForm);
  });
</script>

{#if isOpen}
  <Dialog title={manualMode ? m.inventory.add.title : m.inventory.add.searchTitle} tall {busy} onClose={handleClose}>
    <div bind:this={contentElement} class="space-y-4">
      {#if !manualMode}
        {#if loadError}<p class="notice" role="alert">{loadError}</p>{/if}
        <div class="flex flex-wrap gap-2">
          <input type="search" data-autofocus bind:value={searchQuery} oninput={handleSearch} onkeydown={(event) => { if (event.key === 'Enter') { event.preventDefault(); runSearch(true); } }} aria-label={m.inventory.add.nameLabel} placeholder={m.inventory.add.searchPlaceholder} class="input flex-[2] min-w-48" />
          <select bind:value={selectedTypeFilter} onchange={() => { filters = {}; if (searchQuery.trim()) handleSearch(); }} aria-label={m.inventory.add.filterType} class="select flex-1 min-w-40">
            <option value="all">{m.inventory.add.allTypes}</option>{#each ['weapon', 'armor', 'consumable', 'tool', 'treasure', 'other'] as type}<option value={type}>{type === 'armor' ? m.inventory.add.armorAndShields : ITEM_TYPES[type].many}</option>{/each}
          </select>
        </div>
        <div>
          <details class="fold">
            <summary>{m.inventory.add.edition}</summary>
            <div class="grid grid-cols-2 gap-3">
              <label class="field">{m.inventory.add.rules}<select class="select" bind:value={edition}><option value="2024">D&D 2024</option><option value="2014">D&D 2014</option><option value="all">{m.inventory.add.allRules}</option></select></label>
              <label class="field">{m.inventory.add.content}<select class="select" bind:value={scope}><option value="all">{m.inventory.add.all}</option><option value="official">{statusLabel('official')}</option><option value="third-party">{statusLabel('third-party')}</option><option value="homebrew">{statusLabel('homebrew')}</option><option value="playtest">{statusLabel('playtest')}</option></select></label>
              <label class="field col-span-2">{m.inventory.add.publication}<select class="select" bind:value={source}><option value="">{m.inventory.add.allBooks}</option>{#each Object.values(manifest?.sourceLabels || {}).sort((a, b) => compareText(a.name, b.name)) as book}<option value={book.key}>{book.name}</option>{/each}</select></label>
            </div>
          </details>
          <LibrarySubfilters kind="items" type={selectedTypeFilter === 'all' ? '' : selectedTypeFilter} bind:filters />
        </div>
        {#if searchError}<p class="notice" role="alert">{searchError}</p>{/if}
        <div bind:this={resultsElement}>
          {#if loading && !suggestions.length}<p class="flex items-center gap-2" role="status"><span class="loading loading-spinner loading-sm"></span>{m.inventory.add.searching}</p>{/if}
          {#if noResults && !loading}<p>{m.inventory.add.noResults}</p>{/if}
          <ul>
            {#each suggestions as item}
              <li class="border-t border-ink/20">
                <button type="button" onclick={() => selectItem(item)} class="row-button" disabled={loading}>
                  <span class="flex justify-between gap-3"><strong class="break-words">{catalogName('items', item.name, item.slug)}</strong>{#if typeof item.cost === 'string' || typeof item.cost === 'number'}<span class="shrink-0">{item.cost}</span>{/if}</span>
                  <span class="block text-ink-soft">{[item.category && categoryLabel(item.category), item.rarity && rarityLabel(item.rarity), item.catalogSource && `${item.catalogSource.name} ${item.catalogSource.edition}`].filter(Boolean).join(m.rules.items.separator)}</span>
                  {#if item.desc}<span class="line-clamp-2">{open5eInventoryApi.cleanDescription(catalogLine(item.slug, item.desc), 120)}</span>{/if}
                </button>
              </li>
            {/each}
          </ul>
          {#if suggestions.length >= 60}<p class="text-ink-soft">{m.inventory.add.first60}</p>{/if}
          {#if !searched && !loading && !suggestions.length}<p class="text-ink-soft">{m.inventory.add.start}</p>{/if}
        </div>
      {:else}
        {#if validationError || error}<p class="notice" role="alert">{validationError || error}</p>{/if}
        <label class="field">{m.inventory.add.name}<input type="text" data-autofocus bind:value={manualForm.name} oninput={() => (touched = true)} placeholder={m.inventory.add.namePlaceholder} class="input" />{#if shownAs !== manualForm.name}<small>{m.catalog.shownAs(shownAs)}</small>{/if}</label>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label class="field col-span-2 sm:col-span-1">{m.inventory.add.type}<select bind:value={manualForm.type} class="select">{#each Object.entries(ITEM_TYPES) as [value, type]}<option {value}>{type.one}</option>{/each}</select></label>
          <label class="field">{m.inventory.add.quantity}<input type="number" inputmode="numeric" bind:value={manualForm.quantity} oninput={() => (touched = true)} min="1" class="input" /></label>
          <label class="field">{m.inventory.add.value}<input type="number" inputmode="decimal" bind:value={manualForm.value} oninput={() => (touched = true)} min="0" step="0.01" class="input" /></label>
        </div>
        {#if manualForm.type === 'weapon'}<WeaponFields bind:form={weaponForm} disabled={busy} />{/if}
        {#if manualForm.type === 'armor' || manualForm.type === 'shield'}<ArmorFields bind:form={armorForm} disabled={busy} isShield={manualForm.type === 'shield'} />{/if}
        <label class="field">{m.inventory.add.description}<textarea bind:value={manualForm.description} oninput={() => (touched = true)} rows="5" class="textarea"></textarea></label>
        {#if canHide}
          <label class="flex items-start gap-2.5"><input type="checkbox" bind:checked={hidden} class="checkbox mt-0.5" /><span>{m.inventory.add.hidden}<span class="block text-ink-soft">{m.inventory.add.hiddenHint}</span></span></label>
          {#if hidden}
            <label class="field">{m.inventory.add.shownName}<input type="text" class="input" maxlength="100" placeholder={m.inventory.add.shownPlaceholder} bind:value={shown.name} /></label>
            <label class="field">{m.inventory.add.shownDescription}<textarea rows="3" class="textarea" maxlength="1000" bind:value={shown.description}></textarea></label>
          {/if}
        {/if}
      {/if}
    </div>
    {#snippet footer()}
      {#if manualMode}
        <button type="button" onclick={resetForm} class="btn" disabled={busy}><Icon name="left" />{m.inventory.add.back}</button>
        <button type="button" onclick={handleAddItem} class="btn btn-primary" disabled={busy || !manualForm.name.trim() || !!validationError || (manualForm.type === 'weapon' && !!validateWeaponForm(weaponForm)) || (['armor', 'shield'].includes(manualForm.type) && !!validateArmorForm(armorForm))}>{busy ? m.inventory.add.adding : m.inventory.add.submit}</button>
      {:else}
        <button type="button" onclick={startManualMode} class="btn"><Icon name="edit" />{m.inventory.add.byHand}</button>
        <button type="button" class="btn btn-primary" disabled={loading || busy} onclick={() => runSearch(true)}>{loading ? m.inventory.add.searchingShort : m.inventory.add.search}</button>
      {/if}
    {/snippet}
  </Dialog>
{/if}
