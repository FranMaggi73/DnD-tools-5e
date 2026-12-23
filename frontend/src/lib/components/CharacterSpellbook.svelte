<script lang="ts">
  import { onDestroy } from 'svelte';
  import CastDialog from './CastDialog.svelte';
  import Icon from './Icon.svelte';
  import { catalogApi } from '$lib/api/catalog';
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
  const abilityNames = {
    strength: 'Fuerza',
    dexterity: 'Destreza',
    constitution: 'Constitución',
    intelligence: 'Inteligencia',
    wisdom: 'Sabiduría',
    charisma: 'Carisma',
  };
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
        if (id === generation) error = 'No se pudo cargar el catálogo de hechizos.';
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
    } catch {
      error = 'No se pudo cargar el hechizo. Reintentá.';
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
  const classNameOf = (key = '') => (several && key ? levels.find((entry) => entry.key === key)?.name : '');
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
  let powers = $derived(casting.flatMap((entry) => (entry.castingAbility === 'none' ? [] : [{ name: entry.name, bonus: getProficiencyBonus(level) + getAbilityModifier(abilityScores[entry.castingAbility]) }])));
  $effect(() => {
    schedule(query, spellLevel, build.edition, onlyClass ? (listing ? spellListKey(listing) : build.class.key) : '', build.scope, editable);
  });
</script>

<section class="space-y-4">
  <div class="flex flex-wrap items-end gap-x-6 gap-y-3">
    {#if editable}
      <label class="field w-full sm:w-64">{several ? `Lanzamiento de ${levels[0].name}` : 'Característica de lanzamiento'}<select class="select" bind:value={build.castingAbility}><option value="none">Sin lanzamiento</option>{#each abilities as ability}<option value={ability}>{abilityNames[ability]}</option>{/each}</select></label>
      {#each build.extraClasses as extra}<label class="field w-full sm:w-64">Lanzamiento de {extra.class.name}<select class="select" bind:value={extra.castingAbility}><option value="none">Sin lanzamiento</option>{#each abilities as ability}<option value={ability}>{abilityNames[ability]}</option>{/each}</select></label>{/each}
    {/if}
    {#each powers as { name, bonus }}
      <p>{powers.length > 1 ? `${name}: CD` : 'CD de salvación'} <strong class="text-xl">{8 + bonus}</strong>{#if powers.length > 1}, ataque <strong class="text-xl">{formatModifier(bonus)}</strong>{/if}</p>
      {#if powers.length === 1}<p>Ataque mágico <strong class="text-xl">{formatModifier(bonus)}</strong></p>{/if}
    {/each}
  </div>
  {#if error}<p class="notice" role="alert">{error}</p>{/if}

  <details class="fold">
    <summary>Espacios de hechizo máximos</summary>
    {#if editable}
      <div class="space-y-3">
        <button type="button" class="btn" onclick={fillSlots} disabled={!table}>{casting.length > 1 ? 'Completar con la tabla de multiclase' : `Completar con la tabla de la clase, nivel ${casting[0]?.level ?? level}`}</button>
        <div class="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {#each build.slots as _, i}<label class="field">Nivel {i + 1}<input aria-label={`Espacios nivel ${i + 1}`} type="number" min="0" max="20" class="input text-center" bind:value={build.slots[i]} /></label>{/each}
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label class="field">Espacios de pacto<input class="input" type="number" min="0" max="20" bind:value={() => build.pactSlots, (value) => (build.pactSlots = value)} /></label>
          <label class="field">Nivel de pacto<input class="input" type="number" min="0" max="9" bind:value={() => build.pactLevel, (value) => (build.pactLevel = value)} /></label>
        </div>
      </div>
    {:else}
      {const slots = $derived(build.slots.map((count, i) => ({ count, label: `Nivel ${i + 1}` })).filter((slot) => slot.count))}
      <div>
        {#if slots.length}<div class="figures">{#each slots as slot}<div><small>{slot.label}</small><strong>{slot.count}</strong></div>{/each}</div>{/if}
        {#if build.pactSlots}<p>{build.pactSlots} de pacto, de nivel {build.pactLevel}.</p>{/if}
        {#if !slots.length && !build.pactSlots}<p class="text-ink-soft">No tiene espacios cargados.</p>{/if}
      </div>
    {/if}
  </details>

  {#if detail}
    <div class="panel space-y-2 bg-parchment-light">
      <div class="flex items-start justify-between gap-2">
        <h4 class="text-lg">{detail.name}</h4>
        <button class="btn-icon -my-1.5" aria-label="Cerrar detalle del hechizo" type="button" onclick={() => (detail = null)}><Icon name="close" /></button>
      </div>
      <p>{detail.school}. {detail.castingTime}, {detail.range}, {detail.duration}. {detail.components}{detail.concentration ? '. Concentración' : ''}{detail.ritual ? '. Ritual' : ''}</p>
      <p class="whitespace-pre-wrap break-words">{detail.desc}</p>
      {#if detail.higherLevel}<p class="whitespace-pre-wrap">{detail.higherLevel}</p>{/if}
      <p class="text-ink-soft"><a class="link" href={`/sources#${detail.catalogSource.key}`} target="_blank" rel="noreferrer">{detail.catalogSource.name}, {detail.catalogSource.edition}</a>{#if detail.contentMode}. Trae solo los datos; el efecto completo está en la publicación.{/if}</p>
      {#each detail.references || [] as ref}<a class="link block" href={ref.url} target="_blank" rel="noreferrer">Consultar en {ref.provider}{ref.page ? `, página ${ref.page}` : ''}</a>{/each}
      {#if caster && detail.ritual}<button type="button" class="btn" onclick={() => { const found = build.spells.find((s) => s.key === detail?.slug); if (found) toCast = found; }}>Lanzar como ritual…</button>{/if}
      {#if editable}<button type="button" class="btn btn-primary" disabled={build.spells.length >= 200 || build.spells.some((s) => s.key === detail?.slug)} onclick={add}>{build.spells.some((s) => s.key === detail?.slug) ? 'Ya está en el libro' : 'Agregar al libro'}</button>{/if}
    </div>
  {/if}

  <div class="grid gap-x-8 gap-y-5" class:md:grid-cols-2={editable}>
    {#if editable}
      <div class="space-y-3">
        <h4 class="group-title mb-0">Buscar hechizos</h4>
        <input type="search" aria-label="Buscar hechizos" class="input w-full" bind:value={query} placeholder="Nombre en inglés…" />
        <div class="flex items-center gap-3">
          <select aria-label="Nivel de hechizo" class="select flex-1 min-w-0" bind:value={spellLevel}><option value={-1}>Todos los niveles</option><option value={0}>Trucos</option>{#each Array(9) as _, i}<option value={i + 1}>Nivel {i + 1}</option>{/each}</select>
          <label class="flex items-center gap-2"><input type="checkbox" class="checkbox" bind:checked={onlyClass} />Solo mi clase</label>
        </div>
        {#if several && onlyClass && casting.length > 1}<label class="field">Lista de<select class="select" bind:value={() => listing?.key || '', (value) => (chosen = value)}>{#each casting as entry}<option value={entry.key}>{entry.name}</option>{/each}</select></label>{/if}
        {#if loading}<p role="status">Cargando…</p>{/if}
        <ul class="max-h-72 overflow-y-auto">
          {#each rows as row}
            <li class="border-t border-ink/20"><button type="button" class="row-button" onclick={() => preview(row.key)}><strong class="block">{row.name}</strong><span class="text-ink-soft">{row.level === 0 ? 'Truco' : `Nivel ${row.level}`}, {row.school}. {row.sourceLabel || row.sourceKey}{row.contentMode === 'open-text' ? '' : ', solo datos'}</span></button></li>
          {/each}
        </ul>
        {#if !loading && !rows.length}<p>Sin coincidencias. Si viene de una dote o de la especie, desmarcá «Solo mi clase».</p>{/if}
        <details class="fold" bind:open={custom}>
          <summary>Escribir un hechizo propio</summary>
          <div class="space-y-3">
            <div class="grid grid-cols-[minmax(0,1fr)_5rem] gap-3">
              <label class="field">Nombre<input aria-label="Nombre del hechizo personalizado" class="input" bind:value={customName} maxlength="100" /></label>
              <label class="field">Nivel<input aria-label="Nivel del hechizo personalizado" type="number" min="0" max="9" bind:value={customLevel} class="input" /></label>
            </div>
            <label class="field">Reglas<textarea aria-label="Reglas del hechizo personalizado" class="textarea" rows="3" bind:value={customDesc} maxlength="4000" placeholder="Efecto, componentes, alcance y duración"></textarea></label>
            <button type="button" class="btn" disabled={!customName.trim()} onclick={addCustom}>Agregar al libro</button>
          </div>
        </details>
      </div>
    {/if}
    <div>
      {#if editable}<h4 class="group-title">En el libro</h4>{/if}
      <p class="mb-2 text-ink-soft">{build.spells.length} en total, {build.spells.filter((s) => s.prepared && s.level > 0).length} preparados y {build.spells.filter((s) => s.level === 0).length} trucos.</p>
      {#if build.spells.some((s) => s.level > Math.max(build.pactLevel, ...build.slots.map((n, i) => (n ? i + 1 : 0))))}<p class="mb-2">Hay hechizos de un nivel más alto que tus espacios actuales.</p>{/if}
      <ul>
        {#each build.spells as spell, i}
          <li class="border-t border-ink/20">
            <div class="flex items-center gap-2">
              <button type="button" class="row-button flex-1 min-w-0 px-0" disabled={!spell.key} onclick={() => (spell.key ? preview(spell.key) : undefined)}><strong>{spell.name}</strong> <span class="text-ink-soft">{spell.level === 0 ? 'Truco' : `Nivel ${spell.level}`}{classNameOf(spell.from) ? `, ${classNameOf(spell.from)}` : ''}</span></button>
              {#if editable}
                <label class="flex min-h-11 items-center gap-2"><input type="checkbox" class="checkbox" bind:checked={spell.prepared} />Preparado</label>
                <button type="button" class="btn-icon" aria-label={`Quitar ${spell.name}`} onclick={() => (build.spells = build.spells.filter((_, index) => index !== i))}><Icon name="close" /></button>
              {:else if caster && (spell.prepared || !spell.level)}<button type="button" class="btn btn-xs shrink-0" aria-label={`Lanzar ${spell.name}`} onclick={() => (toCast = spell)}>Lanzar</button>
              {:else if spell.prepared && spell.level}<span class="badge">Preparado</span>{/if}
            </div>
            {#if !spell.key && spell.desc}<p class="whitespace-pre-wrap break-words pb-2">{spell.desc}</p>{/if}
          </li>
        {/each}
      </ul>
    </div>
  </div>
</section>

{#if caster && toCast}<CastDialog character={caster} spell={toCast} onClose={() => (toCast = null)} />{/if}
