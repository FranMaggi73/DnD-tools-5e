<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogApi } from '$lib/api/catalog';
  import { damageLabel, rarityLabel } from '$lib/utils/itemLabels';
  import { DAMAGE_TYPES } from '$lib/rules/2024';
  import type { LibraryFilters, LibraryKind } from '$lib/rules/library';
  interface Props {
    kind: LibraryKind;
    type?: string;
    filters?: LibraryFilters;
  }

  let { kind, type = '', filters = $bindable({}) }: Props = $props();
  let facets = $state({ schools: [] as string[], classes: [] as string[], rarities: [] as string[] });
  let error = $state('');
  async function loadFacets(category: 'items' | 'spells') {
    error = '';
    try {
      const result = await catalogApi.libraryFacets(category);
      if (kind === category) facets = result;
    } catch {
      if (kind === category) error = m.library.filters.failed;
    }
  }
  function retry() {
    if (kind === 'items' || kind === 'spells') loadFacets(kind);
  }
  let schools: Record<string, string> = $derived(m.library.filters.schools);
  let classes: Record<string, string> = $derived(m.library.filters.classes);
  $effect(() => {
    if (kind === 'items' || kind === 'spells') loadFacets(kind);
  });
</script>

{#if kind === 'items' || kind === 'spells'}
  <details class="fold">
    <summary>{kind === 'spells' ? m.library.filters.spells : type === 'weapon' ? m.library.filters.weapons : type === 'armor' ? m.library.filters.armor : m.library.filters.items}</summary>
    {#if error}<p class="notice" role="alert">
        {error} <button type="button" class="link" onclick={retry}>{m.common.retry}</button>
      </p>{/if}
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {#if kind === 'items'}
        <label
>{m.library.filters.magic}<select bind:value={filters.magic}
><option value={undefined}>{m.library.filters.any}</option><option value="yes">{m.library.filters.magical}</option><option value="no"
>{m.library.filters.nonmagical}</option
></select
></label
>
        <label
>{m.library.filters.attunement}<select bind:value={filters.attunement}
><option value={undefined}>{m.library.filters.any}</option><option value="yes">{m.library.filters.required}</option><option value="no"
>{m.library.filters.notRequired}</option
></select
></label
>
        <label
>{m.library.filters.rarity}<select bind:value={filters.rarity}
><option value={undefined}>{m.library.filters.any}</option>{#each facets.rarities as rarity}<option value={rarity}
>{rarity.toLowerCase() === 'varies' ? m.library.filters.rarityVaries : rarityLabel(rarity)}</option
>{/each}</select
></label
>
        {#if type === 'weapon'}
          <label
>{m.library.filters.weaponType}<select bind:value={filters.weaponType}
><option value={undefined}>{m.library.filters.any}</option><option value="simple">{m.rules.items.categories.simple}</option><option value="martial"
>{m.rules.items.categories.martial}</option
></select
></label
>
          <label
>{m.library.filters.hands}<select bind:value={filters.hands}
><option value={undefined}>{m.library.filters.any}</option><option value="one">{m.library.filters.oneHand}</option><option value="two"
>{m.library.filters.twoHands}</option
><option value="versatile">{m.library.filters.versatile}</option></select
></label
>
          <label
>{m.library.filters.damageType}<select bind:value={filters.damageType}
><option value={undefined}>{m.library.filters.any}</option
>{#each DAMAGE_TYPES as value}<option {value}>{damageLabel(value)}</option
>{/each}</select
></label
>
          <label
>{m.library.filters.property}<select bind:value={filters.property}
><option value={undefined}>{m.library.filters.any}</option
>{#each Object.entries(m.library.filters.properties) as [value, label]}<option
                  {value}>{label}</option
>{/each}</select
></label
>
        {:else if type === 'armor'}
          <label
>{m.library.filters.armorType}<select bind:value={filters.armorType}
><option value={undefined}>{m.library.filters.any}</option><option value="light">{m.rules.items.categories.light}</option><option value="medium"
>{m.rules.items.categories.medium}</option
><option value="heavy">{m.rules.items.categories.heavy}</option><option value="shield">{m.rules.items.categories.shield}</option></select
></label
>
          <label
>{m.library.filters.stealth}<select bind:value={filters.stealth}
><option value={undefined}>{m.library.filters.any}</option><option value="yes">{m.library.filters.withDisadvantage}</option><option value="no"
>{m.library.filters.withoutDisadvantage}</option
></select
></label
>
        {/if}
      {:else}
        <label
>{m.library.filters.spellLevel}<select bind:value={filters.spellLevel}
><option value={undefined}>{m.library.filters.any}</option><option value="0">{m.library.filters.cantrips}</option
>{#each [1, 2, 3, 4, 5, 6, 7, 8, 9] as level}<option value={String(level)}>{m.library.filters.level(level)}</option>{/each}</select
></label
>
        <label
>{m.library.filters.school}<select bind:value={filters.school}
><option value={undefined}>{m.library.filters.any}</option>{#each facets.schools as school}<option value={school}
>{schools[school.toLowerCase()] || school}</option
>{/each}</select
></label
>
        <label
>{m.library.filters.spellClass}<select bind:value={filters.spellClass}
><option value={undefined}>{m.library.filters.any}</option>{#each facets.classes as name}<option value={name}
>{classes[name] || name}</option
>{/each}</select
></label
>
        <label
>{m.library.filters.concentration}<select bind:value={filters.concentration}
><option value={undefined}>{m.library.filters.any}</option><option value="yes">{m.library.filters.required}</option><option value="no"
>{m.library.filters.notRequired}</option
></select
></label
>
        <label
>{m.library.filters.ritual}<select bind:value={filters.ritual}
><option value={undefined}>{m.library.filters.any}</option><option value="yes">{m.library.filters.yes}</option><option value="no">{m.library.filters.no}</option></select
></label
>
        <label
>{m.library.filters.castingTime}<select bind:value={filters.castingTime}
><option value={undefined}>{m.library.filters.any}</option><option value="action">{m.library.filters.action}</option><option value="bonus"
>{m.library.filters.bonusAction}</option
><option value="reaction">{m.library.filters.reaction}</option><option value="long">{m.library.filters.longer}</option></select
></label
>
      {/if}
      <button class="btn self-end" type="button" onclick={() => (filters = {})}>{m.library.filters.clear}</button>
    </div>
  </details>
{/if}

<style>
  label { min-width: 0; font-weight: 500; line-height: 1.3; }
  select { display: block; width: 100%; min-width: 0; min-height: 2.75rem; margin-top: 0.25rem; padding: 0.375rem 0.5rem; border: 1px solid var(--rule-strong); border-radius: 0.5rem; background: var(--parchment-light); color: var(--ink); font-size: 1.0625rem; font-weight: 400; }
  select:focus { outline: 2px solid var(--ink); }
</style>
