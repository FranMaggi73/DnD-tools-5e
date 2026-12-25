<script lang="ts">
  import { onDestroy } from 'svelte';
  import { m } from '$lib/i18n';
  import { catalogName, classText, translated } from '$lib/api/catalogText';
  import Rich from '$lib/i18n/Rich.svelte';
  import { ABILITY_NAMES } from '$lib/utils/sheetLabels';
  import CastDialog from './CastDialog.svelte';
  import CatalogText from './CatalogText.svelte';
  import EnglishOnly from './EnglishOnly.svelte';
  import Icon from './Icon.svelte';
  import { catalogApi } from '$lib/api/catalog';
  import { CatalogMissing } from '$lib/rules/catalogMissing';
  import { abilities, type CharacterBuild, type CatalogSpell } from '$lib/rules/characterBuilder';
  import { casters, classLevels, spellListKey, spellSlots } from '$lib/rules/classes';
  import { formatModifier, getAbilityModifier, getProficiencyBonus, type AbilityScores, type Character } from '$lib/types';
  interface Props {
    build: CharacterBuild;
    level?: number;
    abilityScores: AbilityScores;
    editable?: boolean;
    /** Quién lanza. Sin esto, el libro es solo de lectura. */
    caster?: Character | null;
  }

  let {
    build = $bindable(),
    level = 1,
    abilityScores,
    editable = true,
    caster = null
  }: Props = $props();
  let query = $state('');
  let spellLevel = $state(-1);
  let onlyClass = $state(true);
  /** Con varias clases, de cuál es la lista que se mira y por cuál se aprende el hechizo. */
  let chosen = $state('');
  let rows: Array<{
    key: string;
    name: string;
    level?: number;
    school?: string;
    sourceKey: string;
    sourceLabel?: string;
    status?: string;
    contentMode?: string;
  }> = $state([]);
  let loading = $state(false);
  let error = $state('');
  let detail = $state<CatalogSpell | null>(null);
  let shown = $derived(detail && translated('spells', detail));
  let schools = $derived(m.library.filters.schools as Record<string, string>);
  const schoolName = (school = '') => schools[school.toLowerCase()] || school;
  let timer: ReturnType<typeof setTimeout>;
  let generation = 0;
  let custom = $state(false);
  let customName = $state('');
  let customDesc = $state('');
  let customLevel = $state(0);
  let toCast = $state<CharacterBuild['spells'][number] | null>(null);
  function schedule(q: string, l: number, e: string, c: string, s: string, visible: boolean) {
    clearTimeout(timer);
    const id = ++generation;
    if (!visible) return;
    timer = setTimeout(async () => {
      loading = true;
      error = '';
      try {
        const found = await catalogApi.searchSpells(q, e, l, c, s);
        if (id === generation) rows = found;
      } catch {
        if (id === generation) error = m.builder.spells.catalogFailed;
      } finally {
        if (id === generation) loading = false;
      }
    }, 180);
  }
  async function preview(key: string) {
    error = '';
    loading = true;
    try {
      detail = await catalogApi.getSpell(key);
    } catch (cause) {
      detail = null;
      error = cause instanceof CatalogMissing ? m.catalog.missingSpell : m.builder.spells.loadFailed;
    } finally {
      loading = false;
    }
  }
  function add() {
    if (!detail || build.spells.some((s) => s.key === detail?.slug)) return;
    build.spells = [
      ...build.spells,
      { key: detail.slug, name: detail.name, level: detail.level, prepared: detail.level === 0, desc: '', ...learnedFrom },
    ];
  }
  let levels = $derived(classLevels({ class: '', level, build }));
  let casting = $derived(casters({ class: '', level, build }));
  let several = $derived(levels.length > 1);
  let table = $derived(spellSlots(levels));
  let listing = $derived(casting.find((entry) => entry.key === chosen) || casting[0]);
  let learnedFrom = $derived(several && onlyClass && listing?.key ? { from: listing.key } : {});
  /** Uno escrito a mano queda como está. */
  const spellName = ({ name, key }: { name: string; key: string }) => (key ? catalogName('spells', name, key) : name);
  const levelName = (value = 0) => (value === 0 ? m.builder.spells.cantrip : m.builder.spells.level(value));
  function rowText(row: (typeof rows)[number]) {
    const phrase = row.contentMode === 'open-text' ? m.builder.spells.row : m.builder.spells.rowData;
    return phrase(levelName(row.level), schoolName(row.school), row.sourceLabel || row.sourceKey);
  }
  const classNameOf = (key = '') => (several && key ? classText(levels.find((entry) => entry.key === key)?.name || '') : '');
  function fillSlots() {
    if (table) Object.assign(build, structuredClone(table));
  }
  function addCustom() {
    if (!customName.trim() || build.spells.length >= 200) return;
    build.spells = [
      ...build.spells,
      { key: '', name: customName.trim(), level: customLevel, prepared: customLevel === 0, desc: customDesc, ...learnedFrom },
    ];
    customName = '';
    customDesc = '';
    custom = false;
  }
  onDestroy(() => {
    clearTimeout(timer);
    generation++;
  });
  let powers = $derived(casting.flatMap((entry) => (entry.castingAbility === 'none' ? [] : [{ name: classText(entry.name), bonus: getProficiencyBonus(level) + getAbilityModifier(abilityScores[entry.castingAbility]) }])));
  $effect(() => {
    schedule(query, spellLevel, build.edition, onlyClass ? (listing ? spellListKey(listing) : build.class.key) : '', build.scope, editable);
  });
</script>

{#snippet figure(text: string)}<strong class="text-xl">{text}</strong>{/snippet}

<section class="space-y-4">
  <div class="flex flex-wrap items-end gap-x-6 gap-y-3">
    {#if editable}
      <label class="field w-full sm:w-64">{several ? m.builder.spells.abilityOf(classText(levels[0].name)) : m.builder.spells.ability}<select class="select" bind:value={build.castingAbility}><option value="none">{m.builder.spells.noCasting}</option>{#each abilities as ability}<option value={ability}>{ABILITY_NAMES[ability]}</option>{/each}</select></label>
      {#each build.extraClasses as extra}<label class="field w-full sm:w-64">{m.builder.spells.abilityOf(classText(extra.class.name))}<select class="select" bind:value={extra.castingAbility}><option value="none">{m.builder.spells.noCasting}</option>{#each abilities as ability}<option value={ability}>{ABILITY_NAMES[ability]}</option>{/each}</select></label>{/each}
    {/if}
    {#each powers as { name, bonus }}
      {#if powers.length > 1}<p><Rich parts={m.builder.spells.powers(name, String(8 + bonus), formatModifier(bonus))} mark={figure} /></p>
      {:else}
        <p><Rich parts={m.builder.spells.saveDc(String(8 + bonus))} mark={figure} /></p>
        <p><Rich parts={m.builder.spells.attack(formatModifier(bonus))} mark={figure} /></p>
      {/if}
    {/each}
  </div>
  {#if error}<p class="notice" role="alert">{error}</p>{/if}

  <details class="fold">
    <summary>{m.builder.spells.maxSlots}</summary>
    {#if editable}
      <div class="space-y-3">
        <button type="button" class="btn" onclick={fillSlots} disabled={!table}>{casting.length > 1 ? m.builder.spells.fillMulticlass : m.builder.spells.fillClass(casting[0]?.level ?? level)}</button>
        <div class="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {#each build.slots as _, i}<label class="field">{m.builder.spells.level(i + 1)}<input aria-label={m.builder.spells.slotsOf(i + 1)} type="number" min="0" max="20" class="input text-center" bind:value={build.slots[i]} /></label>{/each}
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label class="field">{m.builder.spells.pactSlots}<input class="input" type="number" min="0" max="20" bind:value={() => build.pactSlots, (value) => (build.pactSlots = value)} /></label>
          <label class="field">{m.builder.spells.pactLevel}<input class="input" type="number" min="0" max="9" bind:value={() => build.pactLevel, (value) => (build.pactLevel = value)} /></label>
        </div>
      </div>
    {:else}
      {const slots = $derived(build.slots.map((count, i) => ({ count, label: m.builder.spells.level(i + 1) })).filter((slot) => slot.count))}
      <div>
        {#if slots.length}<div class="figures">{#each slots as slot}<div><small>{slot.label}</small><strong>{slot.count}</strong></div>{/each}</div>{/if}
        {#if build.pactSlots}<p>{m.builder.spells.pactSummary(build.pactSlots, build.pactLevel)}</p>{/if}
        {#if !slots.length && !build.pactSlots}<p class="text-ink-soft">{m.builder.spells.noSlots}</p>{/if}
      </div>
    {/if}
  </details>

  {#if detail && shown}
    <div class="panel space-y-2 bg-parchment-light">
      <div class="flex items-start justify-between gap-2">
        <h4 class="text-lg">{shown.name}</h4>
        <button class="btn-icon -my-1.5" aria-label={m.builder.spells.closeDetail} type="button" onclick={() => (detail = null)}><Icon name="close" /></button>
      </div>
      <p>{schoolName(detail.school)}. {shown.castingTime}, {shown.range}, {shown.duration}. {shown.components}{detail.concentration ? `. ${m.builder.spells.concentration}` : ''}{detail.ritual ? `. ${m.builder.spells.ritual}` : ''}</p>
      <CatalogText text={shown.desc} />
      {#if shown.higherLevel}<CatalogText text={shown.higherLevel} />{/if}
      <p class="text-ink-soft"><a class="link" href={`/sources#${detail.catalogSource.key}`} target="_blank" rel="noreferrer">{detail.catalogSource.name}, {detail.catalogSource.edition}</a>{#if detail.contentMode}. {m.builder.spells.dataOnlyNote}{/if}</p>
      <EnglishOnly kind="spells" entryKey={detail.slug} />
      {#each detail.references || [] as ref}<a class="link block" href={ref.url} target="_blank" rel="noreferrer">{ref.page ? m.builder.spells.seeInPage(ref.provider, String(ref.page)) : m.builder.spells.seeIn(ref.provider)}</a>{/each}
      {#if caster && detail.ritual}<button type="button" class="btn" onclick={() => { const found = build.spells.find((s) => s.key === detail?.slug); if (found) toCast = found; }}>{m.builder.spells.castRitual}</button>{/if}
      {#if editable}<button type="button" class="btn btn-primary" disabled={build.spells.length >= 200 || build.spells.some((s) => s.key === detail?.slug)} onclick={add}>{build.spells.some((s) => s.key === detail?.slug) ? m.builder.spells.inBook : m.builder.spells.addToBook}</button>{/if}
    </div>
  {/if}

  <div class="grid gap-x-8 gap-y-5" class:md:grid-cols-2={editable}>
    {#if editable}
      <div class="space-y-3">
        <h4 class="group-title mb-0">{m.builder.spells.search}</h4>
        <input type="search" aria-label={m.builder.spells.search} class="input w-full" bind:value={query} placeholder={m.builder.spells.searchPlaceholder} />
        <div class="flex items-center gap-3">
          <select aria-label={m.builder.spells.levelFilter} class="select flex-1 min-w-0" bind:value={spellLevel}><option value={-1}>{m.builder.spells.allLevels}</option><option value={0}>{m.builder.spells.cantrips}</option>{#each Array(9) as _, i}<option value={i + 1}>{m.builder.spells.level(i + 1)}</option>{/each}</select>
          <label class="flex items-center gap-2"><input type="checkbox" class="checkbox" bind:checked={onlyClass} />{m.builder.spells.onlyClass}</label>
        </div>
        {#if several && onlyClass && casting.length > 1}<label class="field">{m.builder.spells.listOf}<select class="select" bind:value={() => listing?.key || '', (value) => (chosen = value)}>{#each casting as entry}<option value={entry.key}>{classText(entry.name)}</option>{/each}</select></label>{/if}
        {#if loading}<p role="status">{m.builder.loading}</p>{/if}
        <ul class="max-h-72 overflow-y-auto">
          {#each rows as row}
            <li class="border-t border-ink/20"><button type="button" class="row-button" onclick={() => preview(row.key)}><strong class="block">{catalogName('spells', row.name, row.key)}</strong><span class="text-ink-soft">{rowText(row)}</span></button></li>
          {/each}
        </ul>
        {#if !loading && !rows.length}<p>{m.builder.spells.none}</p>{/if}
        <details class="fold" bind:open={custom}>
          <summary>{m.builder.spells.custom}</summary>
          <div class="space-y-3">
            <div class="grid grid-cols-[minmax(0,1fr)_5rem] gap-3">
              <label class="field">{m.builder.spells.customName}<input aria-label={m.builder.spells.customNameLabel} class="input" bind:value={customName} maxlength="100" /></label>
              <label class="field">{m.builder.spells.customLevel}<input aria-label={m.builder.spells.customLevelLabel} type="number" min="0" max="9" bind:value={customLevel} class="input" /></label>
            </div>
            <label class="field">{m.builder.spells.customRules}<textarea aria-label={m.builder.spells.customRulesLabel} class="textarea" rows="3" bind:value={customDesc} maxlength="4000" placeholder={m.builder.spells.customPlaceholder}></textarea></label>
            <button type="button" class="btn" disabled={!customName.trim()} onclick={addCustom}>{m.builder.spells.addToBook}</button>
          </div>
        </details>
      </div>
    {/if}
    <div>
      {#if editable}<h4 class="group-title">{m.builder.spells.book}</h4>{/if}
      <p class="mb-2 text-ink-soft">{m.builder.spells.counts(build.spells.length, build.spells.filter((s) => s.prepared && s.level > 0).length, build.spells.filter((s) => s.level === 0).length)}</p>
      {#if build.spells.some((s) => s.level > Math.max(build.pactLevel, ...build.slots.map((n, i) => (n ? i + 1 : 0))))}<p class="mb-2">{m.builder.spells.tooHigh}</p>{/if}
      <ul>
        {#each build.spells as spell, i}
          <li class="border-t border-ink/20">
            <div class="flex items-center gap-2">
              <button type="button" class="row-button flex-1 min-w-0 px-0" disabled={!spell.key} onclick={() => (spell.key ? preview(spell.key) : undefined)}><strong>{spellName(spell)}</strong> <span class="text-ink-soft">{[levelName(spell.level), classNameOf(spell.from)].filter(Boolean).join(m.rules.items.separator)}</span></button>
              {#if editable}
                <label class="flex min-h-11 items-center gap-2"><input type="checkbox" class="checkbox" bind:checked={spell.prepared} />{m.builder.spells.prepared}</label>
                <button type="button" class="btn-icon" aria-label={m.builder.spells.remove(spellName(spell))} onclick={() => (build.spells = build.spells.filter((_, index) => index !== i))}><Icon name="close" /></button>
              {:else if caster && (spell.prepared || !spell.level)}<button type="button" class="btn btn-xs shrink-0" aria-label={m.builder.spells.castOf(spellName(spell))} onclick={() => (toCast = spell)}>{m.builder.spells.cast}</button>
              {:else if spell.prepared && spell.level}<span class="badge">{m.builder.spells.prepared}</span>{/if}
            </div>
            {#if !spell.key && spell.desc}<p class="whitespace-pre-wrap break-words pb-2">{spell.desc}</p>{/if}
          </li>
        {/each}
      </ul>
    </div>
  </div>
</section>

{#if caster && toCast}<CastDialog character={caster} spell={toCast} onClose={() => (toCast = null)} />{/if}
