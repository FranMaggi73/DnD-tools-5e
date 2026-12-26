<script lang="ts">
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import Dialog from '$lib/components/Dialog.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import Menu from '$lib/components/Menu.svelte';
  import { mapsApi, type StoredMap } from '$lib/api/maps';
  import { compress, PictureError } from '$lib/mesa/image';
  import { LIMITS } from '$lib/mesa/stored';
  import type { LiveMap } from './live.svelte';
  let { live, onClose }: { live: LiveMap; onClose: () => void } = $props();

  let busy = $state('');
  let error = $state('');
  let renaming = $state('');
  let name = $state('');
  let removing = $state.raw<StoredMap | null>(null);
  let full = $derived(live.maps.length >= LIMITS.maps);

  async function add(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || busy) return;
    busy = m.mesa.maps.preparing;
    error = '';
    try {
      const picture = await compress(file);
      busy = m.mesa.maps.saving;
      // Sin conexión quedaría esperando sin decir nada.
      if (!navigator.onLine) throw new Error(m.errors.network);
      const id = await mapsApi.createMap(live.campaignId, live.maps, { name: file.name.replace(/\.[^.]*$/, ''), picture });
      live.open(id);
      onClose();
    } catch (cause) {
      error = cause instanceof PictureError ? m.mesa.maps.problems[cause.reason] : errorText(cause, m.mesa.saveFailed);
    } finally { busy = ''; }
  }
  function rename(event: Event) {
    event.preventDefault();
    if (name.trim()) live.setMap(renaming, { name: name.trim() });
    renaming = '';
  }
  function shift(index: number, by: number) {
    const maps = [...live.maps];
    maps.splice(index + by, 0, ...maps.splice(index, 1));
    live.keep(mapsApi.sortMaps(maps));
  }
  async function remove() {
    if (!removing || busy) return;
    busy = m.mesa.maps.deleting;
    error = '';
    try {
      if (live.table.mapId === removing.id) await mapsApi.setTable(live.campaignId, { ...live.table, mapId: '' });
      await mapsApi.deleteMap(live.campaignId, removing.id);
      removing = null;
    } catch (cause) { error = errorText(cause, m.mesa.saveFailed); } finally { busy = ''; }
  }
</script>

<Dialog title={removing ? m.mesa.maps.deleteTitle : m.mesa.maps.title} subtitle={removing ? undefined : m.mesa.maps.count(live.maps.length, LIMITS.maps)} busy={!!busy} {onClose}>
  {#if error}<p class="notice mb-3" role="alert">{error}</p>{/if}
  {#if removing}
    <p>{m.mesa.maps.confirmDelete(removing.name)}</p>
  {:else}
    <ul>
      {#each live.maps as map, index (map.id)}
        <li>
          {#if renaming === map.id}
            <form class="flex w-full gap-2" onsubmit={rename}>
              <input class="field-ink min-w-0 flex-1" maxlength="80" aria-label={m.mesa.maps.name} bind:value={name} {@attach (field: HTMLInputElement) => field.select()} />
              <button class="btn-ink">{m.mesa.maps.rename}</button>
            </form>
          {:else}
            <button type="button" class="row-button min-w-0 flex-1" aria-current={map.id === live.mapId} onclick={() => { live.open(map.id); onClose(); }}>
              <strong class="block break-words">{map.name}</strong>
              {#if map.id === live.table.mapId}<span class="seen"><Icon name="eye" />{m.mesa.maps.shown}</span>{/if}
            </button>
            <Menu label={m.mesa.maps.optionsOf(map.name)}>
              <button type="button" onclick={() => live.setTable({ mapId: map.id === live.table.mapId ? '' : map.id })}><Icon name={map.id === live.table.mapId ? 'hidden' : 'eye'} />{map.id === live.table.mapId ? m.mesa.maps.hide : m.mesa.maps.show}</button>
              <button type="button" onclick={() => { renaming = map.id; name = map.name; }}><Icon name="edit" />{m.mesa.maps.rename}</button>
              {#if index}<button type="button" onclick={() => shift(index, -1)}><Icon name="up" />{m.mesa.maps.up}</button>{/if}
              {#if index < live.maps.length - 1}<button type="button" onclick={() => shift(index, 1)}><Icon name="down" />{m.mesa.maps.down}</button>{/if}
              <button type="button" class="danger" onclick={() => (removing = map)}><Icon name="trash" />{m.mesa.maps.delete}</button>
            </Menu>
          {/if}
        </li>
      {/each}
    </ul>
    <p class="mt-3 text-ink-soft">{full ? m.mesa.tooMany(LIMITS.maps) : m.mesa.maps.imageHint}</p>
  {/if}
  {#snippet footer()}
    {#if removing}
      <button type="button" class="btn-quiet" disabled={!!busy} onclick={() => (removing = null)}>{m.common.cancel}</button>
      <button type="button" class="btn-ink" disabled={!!busy} onclick={remove}>{busy || m.mesa.maps.delete}</button>
    {:else}
      <label class={['btn-ink', { off: full || busy }]}>
        <Icon name="plus" />{busy || m.mesa.maps.add}
        <input type="file" accept="image/*" class="sr-only" disabled={full || !!busy} onchange={add} />
      </label>
    {/if}
  {/snippet}
</Dialog>

<style>
  li { display: flex; align-items: center; gap: 0.25rem; padding-block: 0.25rem; border-top: 1px solid var(--rule); }
  li:first-child { border-top: 0; }
  [aria-current='true'] { background: rgba(44, 24, 16, 0.08); }
  .seen { display: inline-flex; align-items: center; gap: 0.375rem; color: var(--heal); font-weight: 700; }
  label.btn-ink { cursor: pointer; }
  label.btn-ink:focus-within { outline: 2px solid var(--ink); outline-offset: 2px; }
  .off { opacity: 0.6; }
</style>
