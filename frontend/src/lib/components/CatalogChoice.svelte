<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName } from '$lib/api/catalogText';
  import { statusLabel } from '$lib/utils/catalogLabels';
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
        if (id === generation) error = m.builder.choice.searchFailed;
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
      error = m.builder.choice.loadFailed;
    } finally {
      loading = false;
    }
  }
  function sourceText(row: (typeof rows)[number]) {
    const text = m.builder.choice;
    const phrase = row.contentMode === 'open-text' ? text.source : row.contentMode === 'reference' ? text.sourceReference : text.sourceData;
    return phrase(row.sourceLabel || row.sourceKey, row.edition || '', statusLabel(row.status));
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
      <p class="flex flex-1 min-w-0 items-center rounded-lg bg-ink/10 px-3 font-bold break-words">{catalogName('options', value.name, value.key)}</p>
      <button type="button" class="btn-icon" aria-label={m.builder.choice.removeOf(label)} title={m.builder.choice.remove} onclick={() => (value = { key: '', name: '' })}><Icon name="close" /></button>
    {:else}
      <input aria-label={m.builder.choice.customOf(label)} class="input flex-1 min-w-0" bind:value={value.name} maxlength={type === 'class' ? 50 : 100} placeholder={open ? m.builder.choice.customOpen : m.builder.choice.customPlaceholder} />
    {/if}
    <button type="button" class="btn" aria-expanded={open} aria-describedby={fieldId} onclick={() => (open = !open)}>{open ? m.common.close : value.key ? m.builder.choice.change : m.builder.choice.search}</button>
  </div>
  {#if open}
    <div class="panel space-y-2">
      <input type="search" aria-label={m.builder.choice.searchOf(label)} class="input w-full" bind:value={query} placeholder={m.builder.choice.searchPlaceholder} />
      {#if loading}<p role="status">{m.builder.loading}</p>{/if}
      {#if !loading && !rows.length && !error}<p>{m.builder.choice.none}</p>{/if}
      <ul class="max-h-64 overflow-y-auto">
        {#each rows as row}
          <li class="border-t border-ink/20 first:border-0">
            <button type="button" disabled={loading} class="row-button" onclick={() => choose(row.key)}>
              <strong class="block">{catalogName('options', row.name, row.key)}</strong>
              <span class="text-ink-soft">{sourceText(row)}</span>
            </button>
          </li>
        {/each}
      </ul>
      <button type="button" class="link" onclick={() => (libraryOpen = true)}>{m.builder.choice.library}</button>
    </div>
  {/if}
  {#if error}<p role="alert" class="field-error">{error}</p>{/if}
</div>

{#if libraryOpen}<LibraryOverlay onClose={() => (libraryOpen = false)} />{/if}
