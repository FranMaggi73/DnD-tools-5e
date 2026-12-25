<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName } from '$lib/api/catalogText';
  import Icon from './Icon.svelte';
  import LibrarySubfilters from './LibrarySubfilters.svelte';
  import { onMount } from 'svelte';
  import { errorText } from '$lib/i18n/errors';
  import { compareText } from '$lib/i18n/format';
  import { page } from '$app/stores';
  import { doc, onSnapshot } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { api } from '$lib/api/api';
  import { userStore } from '$lib/stores/authStore';
  import { catalogApi, type CatalogManifest } from '$lib/api/catalog';
  import { libraryPreferencesApi } from '$lib/api/libraryPreferences';
  import {
    libraryPreferences,
    libraryFilters,
    type LibraryFilters,
    type LibraryKind,
    type LibrarySearch,
    type Favorite,
  } from '$lib/rules/library';
  import CatalogRecordView from './CatalogRecordView.svelte';
  let kind = $state<LibraryKind>('options');
  let query = $state('');
  let edition = $state('2024');
  let scope = $state('official');
  let source = $state('');
  let type = $state('');
  let rows = $state<any[]>([]);
  let manifest = $state<CatalogManifest | null>(null);
  let prefs = $state(libraryPreferences(null));
  let error = $state('');
  let busy = $state(false);
  let saving = $state(false);
  let selected = $state<Favorite | null>(null);
  let tab = $state('search');
  let filters = $state<LibraryFilters>({});
  // Dentro de una campaña, los jugadores consultan las bestias (formas salvajes, familiares, monturas) y el DM
  // decide si abre el resto. El catálogo es público: esto evita el vistazo, no a quien lo busque por afuera.
  let campaignId = $derived($page.params.id || '');
  let campaign = $state<{ dmId: string; openBestiary?: boolean } | null>(null);
  let isDM = $derived(!!campaign && campaign.dmId === $userStore?.uid);
  let beastsOnly = $derived(!!campaignId && !isDM && !campaign?.openBestiary);
  let monstersLabel = $derived(beastsOnly ? m.library.panel.beasts : m.library.panel.monsters);
  $effect(() => {
    campaign = null;
    if (campaignId) return onSnapshot(doc(db, 'events', campaignId), (snapshot) => (campaign = snapshot.data() as typeof campaign), () => {});
  });
  // Si el DM cambia el permiso con la lista abierta, los resultados viejos ya no valen.
  let shownOnlyBeasts: boolean | null = null;
  $effect(() => {
    const changed = shownOnlyBeasts !== null && shownOnlyBeasts !== beastsOnly;
    shownOnlyBeasts = beastsOnly;
    if (changed && kind === 'monsters') rows = [];
  });
  async function openBestiary(value: boolean) {
    error = '';
    try {
      await api.setOpenBestiary(campaignId, value);
    } catch (cause) {
      error = errorText(cause, m.library.panel.changeFailed);
    }
  }
  onMount(async () => {
    try {
      [manifest, prefs] = await Promise.all([catalogApi.manifest(), libraryPreferencesApi.get()]);
      await search(false);
    } catch (cause) {
      error = errorText(cause, m.library.panel.openFailed);
    }
  });
  let kindLabels = $derived({ monsters: monstersLabel, items: m.library.panel.items, options: m.library.panel.options, spells: m.library.panel.spells });
  function criteria(): LibrarySearch {
    return { kind, query, edition, scope, source, type: kind === 'monsters' ? (beastsOnly ? 'Beast' : '') : type, filters: libraryFilters(filters) };
  }
  async function search(remember = true) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      const requested = criteria();
      const found = await catalogApi.librarySearch(requested);
      if (JSON.stringify(requested) !== JSON.stringify(criteria())) return;
      rows = found;
      if (remember) prefs = await libraryPreferencesApi.change({ recent: requested });
    } catch (cause) {
      error = errorText(cause, m.library.panel.searchFailed);
    } finally {
      busy = false;
    }
  }
  async function favorite(row: Favorite) {
    if (saving) return;
    saving = true;
    error = '';
    try {
      prefs = await libraryPreferencesApi.change({ favorite: row });
    } catch (cause) {
      error = errorText(cause, m.library.panel.favoriteFailed);
    } finally {
      saving = false;
    }
  }
  function repeat(row: LibrarySearch) {
    ({ kind, query, edition, scope, source, type } = row);
    filters = libraryFilters(row.filters);
    tab = 'search';
    search(false);
  }
</script>

{#snippet star(row: Favorite)}
  {const saved = prefs.favorites.some((f) => f.kind === row.kind && f.key === row.key)}
  <button type="button" class="btn-icon" disabled={saving} aria-label={saved ? m.library.panel.removeFavorite(catalogName(row.kind, row.name, row.key)) : m.library.panel.addFavorite(catalogName(row.kind, row.name, row.key))} aria-pressed={saved} onclick={() => favorite(row)}><Icon name="star" class={saved ? 'text-xl fill-current' : 'text-xl'} /></button>
{/snippet}

<div class="space-y-4">
  <div class="segmented" role="tablist" aria-label={m.library.panel.tabs}>
    {#each [['search', m.library.panel.tabSearch], ['favorites', m.library.panel.tabFavorites], ['recent', m.library.panel.tabRecent]] as [id, label]}<button type="button" role="tab" aria-selected={tab === id} onclick={() => { tab = id; selected = null; }}>{label}</button>{/each}
  </div>
  {#if error}<p role="alert" class="notice">{error}</p>{/if}
  {#if selected}
    <div class="flex items-center justify-between gap-2">
      <button type="button" class="btn" onclick={() => (selected = null)}><Icon name="left" />{m.library.panel.back}</button>
      {@render star(selected)}
    </div>
    <CatalogRecordView kind={selected.kind} entryKey={selected.key} {beastsOnly} />
  {:else if tab === 'search'}
    <form class="space-y-3" onsubmit={(event) => { event.preventDefault(); search(); }}>
      <div class="flex flex-wrap gap-2">
        <select aria-label={m.library.panel.category} class="select flex-1 min-w-40" bind:value={kind} onchange={() => { type = ''; filters = {}; rows = []; }}><option value="options">{m.library.panel.optionsLong}</option><option value="spells">{m.library.panel.spells}</option><option value="items">{m.library.panel.items}</option><option value="monsters">{monstersLabel}</option></select>
        <input type="search" aria-label={m.library.panel.searchLabel} class="input flex-[2] min-w-40" bind:value={query} maxlength="100" placeholder={m.library.panel.placeholder} />
        <button class="btn btn-primary" disabled={busy}><Icon name="search" />{busy ? m.library.panel.searching : m.library.panel.search}</button>
      </div>
      <details class="fold">
        <summary>{m.library.panel.editionTitle}</summary>
        <div class="grid gap-3 grid-cols-2 sm:grid-cols-4">
          <label class="field">{m.library.panel.rules}<select class="select" bind:value={edition}><option value="2024">D&D 2024</option><option value="2014">D&D 2014</option><option value="all">{m.library.panel.allEditions}</option></select></label>
          <label class="field">{m.library.panel.content}<select class="select" bind:value={scope}><option value="official">{m.catalog.official}</option><option value="third-party">{m.catalog.thirdParty}</option><option value="playtest">{m.catalog.playtest}</option><option value="homebrew">{m.catalog.homebrew}</option><option value="all">{m.library.panel.everything}</option></select></label>
          <label class="field col-span-2">{m.library.panel.publication}<select class="select" bind:value={source}><option value="">{m.library.panel.allBooks}</option>{#each Object.values(manifest?.sourceLabels || {}).sort((a, b) => compareText(a.name, b.name)) as book}<option value={book.key}>{book.name}</option>{/each}</select></label>
          {#if kind === 'options'}<label class="field col-span-2">{m.library.panel.type}<select aria-label={m.library.panel.optionType} class="select" bind:value={type}><option value="">{m.library.panel.allTypes}</option>{#each Object.entries(m.library.panel.optionTypes) as [id, label]}<option value={id}>{label}</option>{/each}</select></label>{/if}
          {#if kind === 'items'}<label class="field col-span-2">{m.library.panel.type}<select aria-label={m.library.panel.itemType} class="select" bind:value={type} onchange={() => (filters = {})}><option value="">{m.library.panel.allItems}</option>{#each Object.entries(m.library.panel.itemTypes) as [id, label]}<option value={id}>{label}</option>{/each}</select></label>{/if}
        </div>
      </details>
      <LibrarySubfilters {kind} {type} bind:filters />
    </form>
    {#if kind === 'monsters' && beastsOnly}<p class="text-ink-soft">{m.library.panel.beastsOnly}</p>
    {:else if kind === 'monsters' && isDM}<label class="flex items-start gap-2.5"><input type="checkbox" class="checkbox" checked={!!campaign?.openBestiary} onchange={(event) => openBestiary(event.currentTarget.checked)} /><span>{m.library.panel.openBestiary}<span class="block text-ink-soft">{campaign?.openBestiary ? m.library.panel.bestiaryOpen : m.library.panel.bestiaryClosed}</span></span></label>{/if}
    <ul>
      {#each rows as row}
        <li class="flex items-center gap-1 border-t border-ink/20">
          <button type="button" class="row-button flex-1 min-w-0" onclick={() => (selected = { kind, key: row.key, name: row.name })}><strong class="block">{catalogName(kind, row.name, row.key)}</strong><span class="text-ink-soft">{row.sourceLabel}, {row.edition}</span></button>
          {@render star({ kind, key: row.key, name: row.name })}
        </li>
      {/each}
    </ul>
    {#if !busy && !rows.length}<p>{m.library.panel.noMatches}</p>{:else if rows.length >= 60}<p class="text-ink-soft">{m.library.panel.firstOnly(60)}</p>{/if}
  {:else if tab === 'favorites'}
    <ul>
      {#each prefs.favorites as row}
        <li class="flex items-center gap-1 border-t border-ink/20 first:border-0">
          <button type="button" class="row-button flex-1 min-w-0" onclick={() => (selected = row)}><strong class="block">{catalogName(row.kind, row.name, row.key)}</strong><span class="text-ink-soft">{kindLabels[row.kind]}</span></button>
          {@render star(row)}
        </li>
      {/each}
    </ul>
    {#if !prefs.favorites.length}<p>{m.library.panel.noFavorites}</p>{/if}
  {:else}
    <ul>
      {#each prefs.recent as row}<li class="border-t border-ink/20 first:border-0"><button type="button" class="row-button" onclick={() => repeat(row)}><strong class="block">{row.query || m.library.panel.wholeCatalog}</strong><span class="text-ink-soft">{kindLabels[row.kind]}{m.rules.items.separator}{row.edition === 'all' ? m.library.panel.everyEdition : m.library.panel.editionRules(row.edition)}</span></button></li>{/each}
    </ul>
    {#if !prefs.recent.length}<p>{m.library.panel.noRecent}</p>{/if}
  {/if}
</div>
