<script lang="ts">
  import { onMount, onDestroy, untrack } from 'svelte';
  import { inventoryApi, type InventoryItem, type InventoryResponse } from '$lib/api/inventory';
  import { formatGold, isAttuned, itemSummary, itemType, ITEM_TYPES, needsAttunement } from '$lib/utils/itemLabels';
  import { api } from '$lib/api/api';
  import { fundId, itemsOf } from '$lib/api/holders';
  import { readSecret, type ItemSecret } from '$lib/api/sparkInventory';
  import { COINS } from '$lib/rules/coins';
  import { userStore } from '$lib/stores/authStore';
  import { attunementLimit, attunementTotal } from '$lib/rules/classes';
  import type { Character } from '$lib/types';
  import AddItemModal from './AddItemModal.svelte';
  import ArmorPanel from './ArmorPanel.svelte';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';
  import Menu from './Menu.svelte';
  import ItemDetailModal from './ItemDetailModal.svelte';
  import EditItemModal from './EditItemModal.svelte';
  import PassDialog from './PassDialog.svelte';
  import SplitFundDialog from './SplitFundDialog.svelte';
  import { validateCurrency } from '$lib/utils/validation';
  
  // ===== NUEVO: Importar Firestore =====
  import { 
    getFirestore, 
    collection, 
    query, 
    where, 
    onSnapshot,
    doc
  } from 'firebase/firestore';
  import { app } from '$lib/firebase';

  interface Props {
    /** De quién es. Sin personaje, es el fondo del grupo de esa campaña. */
    character?: Character | null;
    campaignId?: string;
    isOwner?: boolean;
    /** Hace falta solo en el fondo: en una ficha se sabe por quién la juega. */
    dm?: boolean;
  }

  let { character = null, campaignId = '', isOwner = false, dm = false }: Props = $props();
  const campaign = untrack(() => character?.campaignId ?? campaignId);
  const holderId = untrack(() => character?.id ?? fundId(campaignId));
  /** Lo que se está por pasar: un objeto, o las monedas. */
  let passing = $state.raw<{ item: InventoryItem | null } | null>(null);
  let splitting = $state(false);

  let inventory = $state<InventoryResponse | null>(null);
  let loading = $state(true);
  let error = $state('');
  let processingItem = $state<string | null>(null);
  let creatingItem = $state(false);
  let searchLocalQuery = $state('');

  let showAddItemModal = $state(false);
  let showCurrencyModal = $state(false);
  let showDetailModal = $state(false);
  let showEditModal = $state(false);
  let selectedItem = $state<InventoryItem | null>(null);

  let currencyForm = $state({
    copper: 0,
    silver: 0,
    gold: 0,
    platinum: 0,
  });

  let currencyTouched = $state({
    copper: false,
    silver: false,
    gold: false,
    platinum: false
  });

  // ===== NUEVO: Listeners =====
  let itemsUnsubscribe: (() => void) | null = null;
  let currencyUnsubscribe: (() => void) | null = null;
  // Qué son de verdad los objetos sin identificar. Las reglas solo se lo dejan leer al DM.
  let secrets = $state<Record<string, ItemSecret>>({});
  let isDM = $derived(character ? isOwner && !!$userStore && $userStore.uid !== character.userId : dm);
  $effect(() => {
    if (!isDM) return;
    return onSnapshot(query(collection(db, 'item_secrets'), where('campaignId', '==', campaign)),
      (snapshot) => (secrets = Object.fromEntries(snapshot.docs.flatMap((entry) => { const secret = readSecret(entry.data().itemJson); return secret ? [[entry.id, secret]] : []; }))),
      (cause) => (error = cause.message));
  });
  const db = getFirestore(app);

  // Paginación
  const ITEMS_PER_PAGE = 20;
  const typeOrder = Object.keys(ITEM_TYPES);
  let currentPage = $state<Record<string, number>>((() => {
    if (typeof window === 'undefined') return {};
    const saved = sessionStorage.getItem(`inventory-pages-${holderId}`);
    return saved ? JSON.parse(saved) : {};
  })());

  // Calculadora de conversión
  let showConverter = $state(false);
  let converterAmount = $state(0);
  let converterFrom = $state<'cp' | 'sp' | 'gp' | 'pp'>('gp');

  onMount(async () => {
    setupRealtimeListeners();
  });

  onDestroy(() => {
    if (itemsUnsubscribe) itemsUnsubscribe();
    if (currencyUnsubscribe) currencyUnsubscribe();
  });

  function setupRealtimeListeners() {
    try {
      loading = true;

      // ===== LISTENER: Items =====
      const itemsRef = collection(db, 'inventory_items');
      const itemsQuery = query(
        itemsRef,
        ...itemsOf(holderId)
      );

      itemsUnsubscribe = onSnapshot(
        itemsQuery,
        (snapshot) => {
          const items = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
            createdAt: doc.data().createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
            updatedAt: doc.data().updatedAt?.toDate?.()?.toISOString() || new Date().toISOString(),
          })) as InventoryItem[];

          // Calcular valor total
          const totalValue = items.reduce((sum, item) => 
            sum + (item.value * item.quantity), 0
          );

          // Actualizar inventory
          if (!inventory) {
            inventory = {
              items,
              currency: { copper: 0, silver: 0, gold: 0, platinum: 0 },
              totalValue
            };
          } else {
            inventory.items = items;
            inventory.totalValue = totalValue + (
              (inventory.currency.copper * 0.01) +
              (inventory.currency.silver * 0.1) +
              inventory.currency.gold +
              (inventory.currency.platinum * 10)
            );
          }

          loading = false;
        },
        (err) => {
          console.error('Error en listener de items:', err);
          inventory = null;
          error = err.message;
          loading = false;
        }
      );

      // ===== LISTENER: Currency =====
      const currencyRef = doc(db, 'currencies', holderId);

      currencyUnsubscribe = onSnapshot(
        currencyRef,
        (snapshot) => {
          if (snapshot.exists()) {
            const currency = snapshot.data() as typeof currencyForm;
            
            if (!inventory) {
              inventory = {
                items: [],
                currency,
                totalValue: (currency.copper * 0.01) +
                            (currency.silver * 0.1) +
                            currency.gold +
                            (currency.platinum * 10)
              };
            } else {
              inventory.currency = currency;
              inventory.totalValue = inventory.items.reduce((sum, item) => 
                sum + (item.value * item.quantity), 0
              ) + (
                (currency.copper * 0.01) +
                (currency.silver * 0.1) +
                currency.gold +
                (currency.platinum * 10)
              );
            }

            currencyForm = { ...currency };
          }
        },
        (err) => {
          console.error('Error en listener de currency:', err);
          inventory = null;
          error = err.message;
        }
      );

    } catch (err: any) {
      error = err.message;
      loading = false;
    }
  }

  async function handleAddItem(item: Parameters<typeof inventoryApi.createItem>[1], shown?: { name: string; description: string }) {
    if (creatingItem) return;
    try {
      creatingItem = true;
      error = '';
      if (shown) await inventoryApi.createUnidentified(holderId, item, shown);
      else await inventoryApi.createItem(holderId, item);
      showAddItemModal = false;
      // ✅ El listener actualizará automáticamente
    } catch (err: any) {
      error = err.message || 'Error agregando item';
      console.error('Error adding item:', err);
    } finally { creatingItem = false; }
  }

  async function handleUpdateItem(updates: Parameters<typeof inventoryApi.updateItem>[1]) {
    if (!selectedItem || processingItem) return;
    
    try {
      error = '';
      processingItem = selectedItem.id;
      
      await inventoryApi.updateItem(selectedItem.id, updates);
      // ✅ El listener actualizará automáticamente
      
      showEditModal = false;
      selectedItem = null;
    } catch (err: any) {
      error = err.message || 'Error actualizando item';
      console.error('Error updating item:', err);
    } finally {
      processingItem = null;
    }
  }

  async function identify(item: InventoryItem) {
    if (processingItem) return;
    try {
      processingItem = item.id;
      error = '';
      await inventoryApi.identifyItem(item.id);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo identificar.';
    } finally {
      processingItem = null;
    }
  }

  async function handleDeleteItem(item: InventoryItem) {
    if (!confirm(`¿Eliminar ${item.name}${item.quantity > 1 ? ` (×${item.quantity})` : ''}?`)) return;
    
    try {
      processingItem = item.id;
      error = '';
      await inventoryApi.deleteItem(item.id);
      // ✅ El listener actualizará automáticamente
    } catch (err: any) {
      error = err.message || 'Error eliminando item';
      console.error('Error deleting item:', err);
    } finally {
      processingItem = null;
    }
  }

  async function handleUpdateCurrency() {
    Object.keys(currencyTouched).forEach(key => {
      currencyTouched[key as keyof typeof currencyTouched] = true;
    });

    if (!isCurrencyValid) return;

    try {
      error = '';
      await inventoryApi.updateCurrency(holderId, currencyForm);
      showCurrencyModal = false;
      resetCurrencyValidation();
      // ✅ El listener actualizará automáticamente
    } catch (err: any) {
      error = err.message || 'Error actualizando monedas';
      console.error('Error updating currency:', err);
    }
  }

  function resetCurrencyValidation() {
    Object.keys(currencyTouched).forEach(key => {
      currencyTouched[key as keyof typeof currencyTouched] = false;
    });
  }

  function closeCurrency() {
    // Lo que no se guardó vuelve al valor real.
    if (inventory) currencyForm = { ...inventory.currency };
    showCurrencyModal = false;
    error = '';
    resetCurrencyValidation();
  }

  // ===== Sintonización =====
  let attunable = $derived((character ? inventory?.items ?? [] : []).filter(needsAttunement).sort((a, b) => Number(isAttuned(b)) - Number(isAttuned(a)) || a.name.localeCompare(b.name, 'es')));
  let attuned = $derived(attunable.filter(isAttuned));
  let attunementRule = $derived(character ? attunementLimit(character) : { limit: 0, reason: '' });
  let attunementMax = $derived(character ? attunementTotal(character) : 0);
  let editingLimit = $state(false);
  let limitDraft = $state(3);
  /** El objeto que espera lugar: hay que elegir cuál se suelta. */
  let waiting = $state<InventoryItem | null>(null);

  async function attune(item: InventoryItem, value: boolean, release = '') {
    if (processingItem) return;
    if (value && !release && attuned.length >= attunementMax) {
      error = '';
      waiting = item;
      return;
    }
    try {
      processingItem = item.id;
      error = '';
      await inventoryApi.attuneItem(item.id, value, release);
      waiting = null;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo guardar la sintonización.';
    } finally {
      processingItem = null;
    }
  }
  async function saveLimit() {
    try {
      error = '';
      await api.setAttunementExtra(holderId, limitDraft - attunementRule.limit);
      editingLimit = false;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo guardar el límite.';
    }
  }

  function openDetailModal(item: InventoryItem) {
    selectedItem = item;
    showDetailModal = true;
  }

  function openEditModal(item: InventoryItem) {
    selectedItem = item;
    showEditModal = true;
  }

  function getTotalPages(type: string): number {
    const items = itemsByTypeFiltered[type] || [];
    return Math.ceil(items.length / ITEMS_PER_PAGE);
  }

  function changePage(type: string, direction: number) {
    const totalPages = getTotalPages(type);
    const currentPageNum = currentPage[type] || 0;
    const newPage = currentPageNum + direction;
    
    if (newPage >= 0 && newPage < totalPages) {
      currentPage = { ...currentPage, [type]: newPage };
    }
  }

  function calculateConversion(amount: number, from: 'cp' | 'sp' | 'gp' | 'pp') {
    if (!amount || amount <= 0) {
      return { cp: 0, sp: 0, gp: 0, pp: 0 };
    }

    let copper = 0;
    switch (from) {
      case 'cp': copper = amount; break;
      case 'sp': copper = amount * 10; break;
      case 'gp': copper = amount * 100; break;
      case 'pp': copper = amount * 1000; break;
    }

    return {
      cp: copper,
      sp: copper / 10,
      gp: copper / 100,
      pp: copper / 1000
    };
  }

  function handleCurrencyBlur(field: keyof typeof currencyTouched) {
    currencyTouched[field] = true;
  }
  $effect(() => {
    sessionStorage.setItem(`inventory-pages-${holderId}`, JSON.stringify(currentPage));
  });
  // Validación reactiva de currency
  const currencyError = (coin: keyof typeof currencyForm) => {
    if (!currencyTouched[coin]) return '';
    const result = validateCurrency(currencyForm[coin]);
    return result.valid ? '' : result.error || '';
  };
  let currencyErrors = $derived({
    copper: currencyError('copper'),
    silver: currencyError('silver'),
    gold: currencyError('gold'),
    platinum: currencyError('platinum'),
  });

  let isCurrencyValid = $derived(!currencyErrors.copper && !currencyErrors.silver && 
                       !currencyErrors.gold && !currencyErrors.platinum);
  let convertedValues = $derived(calculateConversion(converterAmount, converterFrom));
  let itemsByType = $derived(inventory?.items.reduce((acc, item) => {
    if (!acc[item.type]) acc[item.type] = [];
    acc[item.type].push(item);
    return acc;
  }, {} as Record<string, InventoryItem[]>) || {});
  let itemsByTypeFiltered = $derived.by(() => {
    if (!searchLocalQuery.trim()) return itemsByType;
    
    const search = searchLocalQuery.toLowerCase();
    const filtered: Record<string, InventoryItem[]> = {};
    
    Object.keys(itemsByType).forEach(type => {
      const items = itemsByType[type].filter(item => 
        item.name.toLowerCase().includes(search) ||
        (item.description && item.description.toLowerCase().includes(search)) ||
        (item.weaponData?.weaponType.toLowerCase().includes(search)) ||
        (item.armorData?.armorType.toLowerCase().includes(search)) ||
        (item.rarity && item.rarity.toLowerCase().includes(search))
      );
      
      if (items.length > 0) {
        filtered[type] = items;
      }
    });
    
    return filtered;
  });
  let itemTypes = $derived(Object.keys(itemsByTypeFiltered).sort((a, b) => typeOrder.indexOf(a) - typeOrder.indexOf(b)));
  // Solo las monedas que tiene, de la más valiosa a la menos.
  let coins = $derived(COINS.map(([key, label]) => ({ key, label })).filter(({ key }) => (inventory?.currency[key] ?? 0) > 0));
  let totalItems = $derived(inventory?.items.reduce((sum, item) => sum + item.quantity, 0) || 0);
  // Cada búsqueda nueva vuelve a la primera página.
  $effect(() => {
    if (searchLocalQuery) untrack(() => (currentPage = {}));
  });
</script>

{#if error && !showAddItemModal && !showEditModal && !showCurrencyModal && !waiting}
  <p class="notice" role="alert">{error}<button type="button" class="btn-icon -my-1.5 -mr-2 shrink-0" aria-label="Cerrar aviso" onclick={() => (error = '')}><Icon name="close" /></button></p>
{/if}

{#if loading}
  <p class="flex items-center gap-2 py-6" role="status"><span class="loading loading-spinner loading-sm"></span>Cargando el inventario…</p>
{:else if !inventory}
  <p class="flex flex-wrap items-center gap-3">No se pudo cargar el inventario. <button type="button" class="btn" onclick={() => { error = ''; setupRealtimeListeners(); }}>Reintentar</button></p>
{:else}
  <div class="purse">
    <div class="min-w-0 grow basis-72">
      <div class="flex items-start justify-between gap-2 sm:justify-start">
      <p class="coins">
        {#each coins as coin}<span><strong>{inventory.currency[coin.key]}</strong> {coin.label}</span>{:else}<span class="text-ink-soft">Sin monedas</span>{/each}
      </p>
      {#if isOwner}<button type="button" class="btn-icon -my-2 shrink-0" aria-label="Cambiar monedas" title="Cambiar monedas" onclick={() => { error = ''; showCurrencyModal = true; }}><Icon name="edit" /></button>{/if}
      </div>
      <p class="text-ink-soft">{totalItems} {totalItems === 1 ? 'objeto' : 'objetos'}. En total vale {formatGold(inventory.totalValue)} {inventory.totalValue === 1 ? 'pieza' : 'piezas'} de oro.</p>
    </div>
    {#if isOwner}
      <div class="flex grow flex-wrap gap-2 sm:grow-0">
        {#if coins.length}
          {#if !character}<button type="button" class="btn grow" onclick={() => (splitting = true)}><Icon name="users" />Repartir</button>{/if}
          <button type="button" class="btn grow" onclick={() => (passing = { item: null })}><Icon name="coins" />Pasar monedas</button>
        {/if}
        <button type="button" onclick={() => { error = ''; showAddItemModal = true; }} class="btn btn-primary grow"><Icon name="plus" />Agregar</button>
      </div>
    {/if}
  </div>

  {#if character}<ArmorPanel {character} items={inventory.items} editable={isOwner} />{/if}

  {#if attunable.length}
    <section class="panel" aria-label="Sintonización">
      <div class="flex items-center gap-2">
        <h3 class="group-title mb-0 grow">Sintonización: {attuned.length} de {attunementMax}</h3>
        {#if isOwner}<button type="button" class="btn-icon -my-2 -mr-1" aria-label="Cambiar el límite de sintonización" title="Cambiar el límite" aria-expanded={editingLimit} onclick={() => { limitDraft = attunementMax; editingLimit = !editingLimit; }}><Icon name="edit" /></button>{/if}
      </div>
      <p class="text-ink-soft">{attunementRule.reason ? `${attunementRule.limit} por ${attunementRule.reason}` : 'Tres para todos los personajes'}{attunementMax !== attunementRule.limit ? `, y ${Math.abs(attunementMax - attunementRule.limit)} ${attunementMax > attunementRule.limit ? 'más' : 'menos'} por acuerdo de la mesa` : ''}. Sintonizar lleva un descanso corto.</p>
      {#if attuned.length > attunementMax}<p class="notice my-2">Pasa el límite por {attuned.length - attunementMax}: hay que soltar.</p>{/if}
      {#if editingLimit}
        <form class="my-2 flex flex-wrap items-end gap-2" onsubmit={(event) => { event.preventDefault(); saveLimit(); }}>
          <label class="field w-40">Límite de esta mesa<input type="number" inputmode="numeric" min="0" max="20" class="input" bind:value={limitDraft} /></label>
          <button type="submit" class="btn btn-primary" disabled={!Number.isInteger(limitDraft) || limitDraft < 0 || limitDraft > 20}>Guardar</button>
          {#if attunementMax !== attunementRule.limit}<button type="button" class="btn" onclick={() => { limitDraft = attunementRule.limit; saveLimit(); }}>Volver a {attunementRule.limit}</button>{/if}
        </form>
      {/if}
      <ul class="mt-1">
        {#each attunable as item (item.id)}
          <li class={['flex items-center justify-between gap-2 border-t border-ink/20 py-1', processingItem === item.id && 'opacity-50']}>
            <span class={['min-w-0 break-words', isAttuned(item) && 'font-bold']}>{item.name}</span>
            {#if isOwner}<button type="button" class="btn btn-xs shrink-0" aria-pressed={isAttuned(item)} aria-label={`${isAttuned(item) ? 'Soltar' : 'Sintonizar'} ${item.name}`} disabled={!!processingItem} onclick={() => attune(item, !isAttuned(item))}>{isAttuned(item) ? 'Soltar' : 'Sintonizar'}</button>
            {:else}<span class="shrink-0 text-ink-soft">{isAttuned(item) ? 'Sintonizado' : 'Sin sintonizar'}</span>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if inventory.items.length > 5 || searchLocalQuery}
    <input type="search" bind:value={searchLocalQuery} aria-label="Buscar en el inventario" placeholder="Buscar en el inventario…" class="input w-full" />
  {/if}

  <div class="grid grid-cols-1 items-start gap-x-10 gap-y-5 lg:grid-cols-2">
  {#each itemTypes as type (type)}
    {const items = $derived(itemsByTypeFiltered[type])}
    {const totalPages = $derived(getTotalPages(type))}
    {const page = $derived(currentPage[type] || 0)}
    <section class="min-w-0">
      <div class="flex items-center justify-between gap-2">
        <h3 class="group-title mb-0 flex items-center gap-2"><Icon name={itemType(type).icon} />{itemType(type).many}</h3>
        {#if totalPages > 1}
          <div class="flex items-center gap-1">
            <button type="button" class="btn-icon" aria-label={`Página anterior de ${itemType(type).many}`} onclick={() => changePage(type, -1)} disabled={page === 0}><Icon name="left" /></button>
            <span>{page + 1} de {totalPages}</span>
            <button type="button" class="btn-icon" aria-label={`Página siguiente de ${itemType(type).many}`} onclick={() => changePage(type, 1)} disabled={page >= totalPages - 1}><Icon name="right" /></button>
          </div>
        {/if}
      </div>
      <ul class="mt-1">
        {#each items.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE) as item (item.id)}
          <li class="flex items-center gap-1 border-t border-ink/20" class:opacity-50={processingItem === item.id}>
            <button type="button" class="row-button flex-1 min-w-0" onclick={() => openDetailModal(item)}>
              <strong class="break-words">{item.quantity > 1 ? `${item.name} × ${item.quantity}` : item.name}</strong>
              <span class="block text-ink-soft">{itemSummary(item)}</span>
              {#if secrets[item.id]}<span class="block">Solo lo ves vos: es {secrets[item.id].name}</span>{/if}
            </button>
            {#if isOwner}
              <Menu label={`Opciones de ${item.name}`}>
                {#if isDM && item.unidentified}<button type="button" disabled={!!processingItem} onclick={() => identify(item)}><Icon name="eye" />Identificar</button>{/if}
                <button type="button" disabled={!!processingItem} onclick={() => (passing = { item })}><Icon name="users" />Pasar a alguien…</button>
                <button type="button" disabled={!!processingItem} onclick={() => { error = ''; openEditModal(item); }}><Icon name="edit" />Modificar</button>
                <button type="button" class="danger" disabled={!!processingItem} onclick={() => handleDeleteItem(item)}><Icon name="trash" />Eliminar</button>
              </Menu>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {:else}
    <p class="border-t border-ink/20 py-6 text-center lg:col-span-2">{searchLocalQuery ? `Nada coincide con «${searchLocalQuery}».` : !character ? 'El fondo está vacío. Acá va el botín que todavía no se repartió.' : isOwner ? 'La mochila está vacía. Agregá el primer objeto.' : 'Este personaje todavía no tiene objetos.'}</p>
  {/each}
  </div>
{/if}

{#if passing && inventory}<PassDialog from={holderId} campaignId={campaign} item={passing.item} purse={inventory.currency} onClose={() => (passing = null)} />{/if}
{#if splitting && inventory}<SplitFundDialog campaignId={campaign} purse={inventory.currency} onClose={() => (splitting = false)} />{/if}
<AddItemModal isOpen={showAddItemModal} characterId={holderId} canHide={isDM} busy={creatingItem} {error} onAdd={handleAddItem} onClose={() => (showAddItemModal = false)} />
<ItemDetailModal isOpen={showDetailModal} item={selectedItem} onClose={() => { showDetailModal = false; selectedItem = null; }} />
<EditItemModal isOpen={showEditModal} item={selectedItem} {isOwner} busy={processingItem !== null} {error} onUpdate={handleUpdateItem} onClose={() => { showEditModal = false; selectedItem = null; }} />

{#if waiting}
  <Dialog title="No queda lugar" size="sm" closeOnBackdrop onClose={() => { waiting = null; error = ''; }}>
    <div class="space-y-3">
      {#if error}<p class="notice" role="alert">{error}</p>{/if}
      <p>{character?.name} ya tiene {attuned.length} de {attunementMax}. ¿Cuál suelta para sintonizar <strong>{waiting.name}</strong>?</p>
      <ul>
        {#each attuned as item (item.id)}
          <li class="border-t border-ink/20"><button type="button" class="row-button" disabled={!!processingItem} onclick={() => { if (waiting) attune(waiting, true, item.id); }}><strong>{item.name}</strong></button></li>
        {:else}<li>No hay ninguno para soltar: el límite de la mesa es {attunementMax}.</li>{/each}
      </ul>
    </div>
    {#snippet footer()}<button type="button" class="btn" onclick={() => { waiting = null; error = ''; }}>Cancelar</button>{/snippet}
  </Dialog>
{/if}

{#if showCurrencyModal && inventory}
  <Dialog title="Monedas" size="sm" onClose={closeCurrency}>
    <div class="space-y-4">
      {#if error}<p class="notice" role="alert">{error}</p>{/if}
      <div class="grid grid-cols-2 gap-3">
        <label class="field">Oro
          <input type="number" inputmode="numeric" min="0" bind:value={currencyForm.gold} onblur={() => handleCurrencyBlur('gold')} class="input" aria-invalid={!!currencyErrors.gold} />
          {#if currencyErrors.gold}<span class="field-error">{currencyErrors.gold}</span>{:else}<small>Pieza de referencia</small>{/if}
        </label>
        <label class="field">Plata
          <input type="number" inputmode="numeric" min="0" bind:value={currencyForm.silver} onblur={() => handleCurrencyBlur('silver')} class="input" aria-invalid={!!currencyErrors.silver} />
          {#if currencyErrors.silver}<span class="field-error">{currencyErrors.silver}</span>{:else}<small>10 hacen 1 de oro</small>{/if}
        </label>
        <label class="field">Cobre
          <input type="number" inputmode="numeric" min="0" bind:value={currencyForm.copper} onblur={() => handleCurrencyBlur('copper')} class="input" aria-invalid={!!currencyErrors.copper} />
          {#if currencyErrors.copper}<span class="field-error">{currencyErrors.copper}</span>{:else}<small>100 hacen 1 de oro</small>{/if}
        </label>
        <label class="field">Platino
          <input type="number" inputmode="numeric" min="0" bind:value={currencyForm.platinum} onblur={() => handleCurrencyBlur('platinum')} class="input" aria-invalid={!!currencyErrors.platinum} />
          {#if currencyErrors.platinum}<span class="field-error">{currencyErrors.platinum}</span>{:else}<small>1 vale 10 de oro</small>{/if}
        </label>
      </div>
      <p>En total, <strong>{formatGold(currencyForm.platinum * 10 + currencyForm.gold + currencyForm.silver * 0.1 + currencyForm.copper * 0.01)}</strong> piezas de oro.</p>
      <details class="fold" bind:open={showConverter}>
        <summary>Convertir monedas</summary>
        <div class="space-y-2">
          <div class="grid grid-cols-2 gap-3">
            <label class="field">Cantidad<input type="number" inputmode="numeric" min="0" bind:value={converterAmount} class="input" /></label>
            <label class="field">Moneda<select bind:value={converterFrom} class="select"><option value="cp">Cobre</option><option value="sp">Plata</option><option value="gp">Oro</option><option value="pp">Platino</option></select></label>
          </div>
          {#if converterAmount > 0}<p role="status">Son {formatGold(convertedValues.pp)} de platino, {formatGold(convertedValues.gp)} de oro, {formatGold(convertedValues.sp)} de plata o {formatGold(convertedValues.cp)} de cobre.</p>{/if}
        </div>
      </details>
    </div>
    {#snippet footer()}
      <button type="button" class="btn" onclick={closeCurrency}>Cancelar</button>
      <button type="button" class="btn btn-primary" onclick={handleUpdateCurrency} disabled={!isCurrencyValid}>Guardar</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .purse { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1rem; }
  .coins { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 1rem; }
  .coins strong { font-size: 1.5rem; line-height: 1.2; }
</style>
