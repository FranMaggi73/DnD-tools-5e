<script lang="ts">
  import { locale, m } from '$lib/i18n';
  import { translated } from '$lib/api/catalogText';
  import { catalogApi } from '$lib/api/catalog';
  import { featuresAtLevel, tableAtLevel, type CharacterOption } from '$lib/rules/characterBuilder';
  import EnglishOnly from './EnglishOnly.svelte';
  import CatalogText from './CatalogText.svelte';
  import { mechanicalLines, statusLabel } from '$lib/utils/catalogLabels';
  const columnLabel = (name: string) => (/^[1-9](st|nd|rd|th)?$/.test(name) ? m.library.option.slots(parseInt(name)) : name);
  /** «5th» es el nivel de los espacios: fuera del inglés se lee el número. */
  const ordinal = (value: string) => (locale() === 'en' ? value : value.replace(/^(\d+)(?:st|nd|rd|th)$/, '$1'));
  interface Props {
    optionKey?: string;
    level?: number;
    /** En la biblioteca la ficha es lo que se fue a ver: arranca abierta. */
    open?: boolean;
  }

  let { optionKey = '', level = 1, open = false }: Props = $props();
  let option = $state<CharacterOption | null>(null);
  /** La que se lee. Lo que se calcula sale de `option`. */
  let shown = $derived(option && translated('options', option));
  let error = $state('');
  let current = '';
  async function load(key: string) {
    current = key;
    option = null;
    error = '';
    if (!key) return;
    try {
      const result = await catalogApi.getOption(key);
      if (current === key) option = result;
    } catch {
      if (current === key) error = m.library.option.failed;
    }
  }
  $effect(() => {
    load(optionKey);
  });
</script>

{#if error}<p class="notice">{error} <button type="button" class="btn-quiet" onclick={() => load(optionKey)}>{m.common.retry}</button></p>{/if}
{#if option && shown}
  <details class="fold" {open}>
    <summary>{m.library.option.title(shown.name)}</summary>
    <div class="space-y-2">
      <p class="text-ink-soft">
        <a class="link" href={`/sources#${option.catalogSource.key}`} target="_blank" rel="noreferrer">{option.catalogSource.name}, {option.catalogSource.edition}</a>{m.library.sentence}{statusLabel(option.catalogSource.status)}{#if option.contentMode}{m.library.sentence}{m.library.option.dataOnly}{/if}
      </p>
      <EnglishOnly kind="options" entryKey={option.slug} />
      {#each option.references || [] as ref}<a class="link block" href={ref.url} target="_blank" rel="noreferrer">{ref.page ? m.library.option.seeAtPage(ref.provider, String(ref.page)) : m.library.record.seeAt(ref.provider)}</a>{/each}
      {#each mechanicalLines(option) as line}<p>{line}</p>{/each}
      {#if shown.desc}<CatalogText text={shown.desc} />{/if}
      {#if shown.prerequisite}<p>{m.library.option.prerequisite(shown.prerequisite)}</p>{/if}
      {#if tableAtLevel(shown, level).length}
        <dl class="grid grid-cols-[1fr_auto] gap-x-4 sm:grid-cols-[1fr_auto_1fr_auto]">
          {#each tableAtLevel(shown, level) as cell}<dt>{columnLabel(cell.name)}</dt><dd class="font-bold text-right">{ordinal(cell.value)}</dd>{/each}
        </dl>
      {/if}
      <div>
        {#each featuresAtLevel(shown, level) as feature}
          {const levels = feature.levels.filter((n) => n <= level).join(', ')}
          {#if feature.desc}
            <details class="fold">
              <summary><span>{feature.name}{#if levels}<span class="font-normal text-ink-soft">{' '}{m.library.option.levels(levels)}</span>{/if}</span></summary>
              <CatalogText text={feature.desc} />
            </details>
          {:else}<p class="border-t border-ink/20 py-2">{feature.name}{#if levels}<span class="text-ink-soft">{' '}{m.library.option.levels(levels)}</span>{/if}</p>{/if}
        {/each}
      </div>
    </div>
  </details>
{/if}
