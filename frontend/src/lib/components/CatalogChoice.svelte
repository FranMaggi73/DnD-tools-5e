<script lang="ts">
  import Icon from './Icon.svelte';
  import LibraryOverlay from './LibraryOverlay.svelte';
  let libraryOpen = $state(false);
  import { onDestroy } from 'svelte';
  import { catalogApi } from '$lib/api/catalog';
  import type { BuildRef, CharacterOption } from '$lib/rules/characterBuilder';
  interface Props {
    label?: string;
    type?: string;
    edition?: string;
    scope?: string;
    parentKey?: string;
    value?: BuildRef;
    onChoose?: (option: CharacterOption) => void;
  }

  let {
    label = '',
    type = 'class',
    edition = '2024',
    scope = 'official',
    parentKey = '',
    value = $bindable({ key: '', name: '' }),
    onChoose
  }: Props = $props();
  const fieldId = $props.id();
  function statusLabel(value = '') {
    return (
      ({ official: 'Oficial', playtest: 'Pruebas', homebrew: 'Homebrew', 'third-party': 'Terceros' } as Record<string, string>)[
        value
      ] || 'Sin clasificar'
    );
  }
  let query = $state('');
  let rows: Array<{
    key: string;
    name: string;
    sourceKey: string;
    sourceLabel?: string;
    edition?: string;
    status?: string;
    contentMode?: string;
    published?: string;
  }> = $state([]);
  let error = $state('');
  let loading = $state(false);
  let open = $state(false);
  let generation = 0;
  let timer: ReturnType<typeof setTimeout>;
  function schedule(q: string, t: string, e: string, p: string, s: string, visible: boolean) {
    clearTimeout(timer);
    const id = ++generation;
    if (!visible) return;
    timer = setTimeout(async () => {
      loading = true;
      error = '';
      try {
        const results = await catalogApi.searchOptions(q, t, e, p, s);
        if (id === generation) rows = results;
      } catch {
        if (id === generation) error = 'No se pudo cargar. Volvé a abrir el buscador para reintentar.';
      } finally {
        if (id === generation) loading = false;
      }
    }, 150);
  }
  async function choose(key: string) {
    loading = true;
    error = '';
    try {
      const option = await catalogApi.getOption(key);
      value = { key: option.slug, name: option.name };
      open = false;
      query = '';
      onChoose?.(option);
    } catch {
      error = 'No se pudo cargar la opción completa. Reintentá.';
    } finally {
      loading = false;
    }
  }
  onDestroy(() => {
    clearTimeout(timer);
    generation++;
  });
  $effect(() => {
    schedule(query, type, edition, parentKey, scope, open);
  });
</script>

<div class="space-y-2">
  <p class="font-medium" id={fieldId}>{label}</p>
  <div class="flex gap-2">
    {#if value.key}
      <p class="flex flex-1 min-w-0 items-center rounded-lg bg-ink/10 px-3 font-bold break-words">{value.name}</p>
      <button type="button" class="btn-icon" aria-label={`Quitar ${label}`} title="Quitar" onclick={() => (value = { key: '', name: '' })}><Icon name="close" /></button>
    {:else}
      <input aria-label={`${label} personalizada`} class="input flex-1 min-w-0" bind:value={value.name} maxlength={type === 'class' ? 50 : 100} placeholder={open ? 'O escribí un nombre propio' : 'Buscá o escribí el nombre'} />
    {/if}
    <button type="button" class="btn" aria-expanded={open} aria-describedby={fieldId} onclick={() => (open = !open)}>{open ? 'Cerrar' : value.key ? 'Cambiar' : 'Buscar'}</button>
  </div>
  {#if open}
    <div class="panel space-y-2">
      <input type="search" aria-label={`Buscar ${label}`} class="input w-full" bind:value={query} placeholder="Buscar por nombre…" />
      {#if loading}<p role="status">Cargando…</p>{/if}
      {#if !loading && !rows.length && !error}<p>No hay opciones con esos filtros. Podés escribir el nombre arriba.</p>{/if}
      <ul class="max-h-64 overflow-y-auto">
        {#each rows as row}
          <li class="border-t border-ink/20 first:border-0">
            <button type="button" disabled={loading} class="row-button" onclick={() => choose(row.key)}>
              <strong class="block">{row.name}</strong>
              <span class="text-ink-soft">{row.sourceLabel || row.sourceKey}, {row.edition}. {statusLabel(row.status)}{row.contentMode === 'open-text' ? '' : row.contentMode === 'reference' ? ', solo referencia' : ', solo datos'}</span>
            </button>
          </li>
        {/each}
      </ul>
      <button type="button" class="link" onclick={() => (libraryOpen = true)}>Consultar la biblioteca</button>
    </div>
  {/if}
  {#if error}<p role="alert" class="field-error">{error}</p>{/if}
</div>

{#if libraryOpen}<LibraryOverlay onClose={() => (libraryOpen = false)} />{/if}
