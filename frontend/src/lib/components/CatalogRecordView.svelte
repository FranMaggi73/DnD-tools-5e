<script lang="ts">
  import { m } from '$lib/i18n';
  import { translated } from '$lib/api/catalogText';
  import { catalogApi } from '$lib/api/catalog';
  import type { LibraryKind } from '$lib/rules/library';
  import { errorText } from '$lib/i18n/errors';
  import { rarityLabel, weaponDamage } from '$lib/utils/itemLabels';
  import CatalogText from './CatalogText.svelte';
  import EnglishOnly from './EnglishOnly.svelte';
  import MonsterSheet from './MonsterSheet.svelte';
  import OptionReference from './OptionReference.svelte';
  interface Props {
    kind: LibraryKind;
    entryKey: string;
    /** Solo se abren las fichas de bestias: el resto de los monstruos los reservó el DM. */
    beastsOnly?: boolean;
  }

  let { kind, entryKey, beastsOnly = false }: Props = $props();
  let record = $state<any>(null);
  let error = $state('');
  /** Lo que se lee: la ficha con los textos traducidos que haya. */
  let shown = $derived(record && translated(kind, record));
  let current = '';
  let level = $state(1);
  let spellLine = $derived.by(() => {
    const text = m.library.record;
    const { level, school, castingTime, range, duration, components, concentration, ritual } = shown ?? {};
    const schools: Record<string, string> = m.library.filters.schools;
    return [text.spell(level === 0 ? text.cantrip : text.spellLevel(level), schools[school?.toLowerCase()] || school, castingTime, range, duration, components), concentration && text.concentration, ritual && text.ritual].filter(Boolean).join(m.library.sentence);
  });
  async function load(k: LibraryKind, key: string) {
    const id = (current = `${k}:${key}`);
    record = null;
    error = '';
    try {
      const data =
        k === 'monsters'
          ? await catalogApi.getMonster(key)
          : k === 'items'
            ? await catalogApi.getItem(key)
            : k === 'spells'
              ? await catalogApi.getSpell(key)
              : await catalogApi.getOption(key);
      if (id === current) record = data;
    } catch (cause) {
      if (id === current) error = errorText(cause, m.library.record.failed);
    }
  }
  $effect(() => {
    load(kind, entryKey);
  });
</script>

<section class="space-y-3">
  {#if error}
    <p role="alert" class="notice">{error}<button type="button" class="btn-quiet" onclick={() => load(kind, entryKey)}>{m.common.retry}</button></p>
  {:else if !record}<p role="status">{m.library.record.loading}</p>
  {:else if kind === 'monsters' && beastsOnly && record.type !== 'Beast'}<p>{m.library.record.reserved}</p>
  {:else if kind === 'monsters'}<MonsterSheet monster={record} />
  {:else if kind === 'options'}
    {#if ['class', 'subclass'].includes(record.type)}
      <label class="field max-w-48">{m.library.record.upToLevel}<select class="select" bind:value={level}>{#each Array.from({ length: 20 }, (_, i) => i + 1) as n}<option value={n}>{n}</option>{/each}</select></label>
    {/if}
    <OptionReference optionKey={entryKey} {level} open />
  {:else}
    <div>
      <h3 class="text-xl">{shown.name}</h3>
      {#if kind === 'spells'}
        <p>{spellLine}</p>
      {:else}
        <p>{[record.rarity && rarityLabel(record.rarity), Number(record.cost) > 0 && m.rules.items.gold(String(record.cost)), Number(record.weight) > 0 && `${Number(record.weight)} ${record.weight_unit || ''}`, record.requires_attunement && m.rules.items.needsAttunement].filter(Boolean).join(m.rules.items.separator)}</p>
        {#if record.catalogData?.weaponData}<p><strong>{m.library.record.damage}</strong> {weaponDamage(record.catalogData.weaponData)}{record.catalogData.weaponData.properties.versatile ? `${m.rules.items.separator}${m.rules.items.twoHanded(record.catalogData.weaponData.properties.versatile)}` : ''}</p>{/if}
      {/if}
      <p class="text-ink-soft"><a class="link" href={`/sources#${record.catalogSource.key}`} target="_blank" rel="noreferrer">{record.catalogSource.name}, {record.catalogSource.edition}</a>{#if record.contentMode}{m.library.sentence}{m.library.record.dataOnly}{/if}</p>
      <EnglishOnly {kind} entryKey={record.slug} />
    </div>
    <CatalogText text={shown.desc} />
    {#if shown.higherLevel}<CatalogText text={shown.higherLevel} />{/if}
    {#each record.references || [] as ref}<a class="link block" href={ref.url} target="_blank" rel="noreferrer">{m.library.record.seeAt(ref.provider)}</a>{/each}
  {/if}
</section>
