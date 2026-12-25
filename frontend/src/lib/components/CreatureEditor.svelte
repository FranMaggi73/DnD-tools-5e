<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName } from '$lib/api/catalogText';
  import { onDestroy } from 'svelte';
  import debounce from 'lodash/debounce';
  import { errorText } from '$lib/i18n/errors';
  import { api, open5eApi } from '$lib/api/api';
  import { ACTION_LISTS, creatureSheet, CREATURE_SIZES, CREATURE_TYPES, skillKey, SPEEDS, type ActionList } from '$lib/rules/creatures';
  import { CHALLENGES, monsterDefenses, monsterInitiative } from '$lib/rules/monsters';
  import { DND_SKILLS, formatModifier, getAbilityModifier, type AbilityKey, type Monster, type MonsterAction, type MonsterSummary } from '$lib/types';
  import { ABILITY_KEYS, ABILITY_NAMES, ABILITY_SHORT, skillLabel } from '$lib/utils/sheetLabels';
  import { DAMAGE_LABELS } from '$lib/utils/weaponForm';
  import AttackBuilder from './AttackBuilder.svelte';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';
  interface Props {
    /** La que se cambia. Sin ella, se crea una nueva. */
    creature?: Monster | null;
    onClose: () => void;
  }

  let { creature = null, onClose }: Props = $props();

  type Draft = Omit<Monster, 'speed' | 'skills'> & { speed: Record<string, number | null>; saves: Record<AbilityKey, number | null>; skillRows: { key: string; bonus: number | null }[]; lists: Record<ActionList, MonsterAction[]> };
  /** La ficha guardada, como la necesita el formulario: cada campo tiene su lugar aunque esté vacío. */
  function open(source: Partial<Monster>): Draft {
    const { speed, skills, ...sheet } = creatureSheet({ ...source, name: source.name || '—' });
    return {
      ...sheet, name: source.name || '',
      speed: Object.fromEntries(Object.keys(SPEEDS).map((key) => [key, speed[key as keyof typeof SPEEDS] ?? null])),
      saves: Object.fromEntries(ABILITY_KEYS.map((key) => {
        const saved = sheet[`${key}_save` as keyof typeof sheet] as number | null;
        // La que coincide con la característica no se cargó a propósito: si la característica cambia, tiene que acompañar.
        return [key, saved === getAbilityModifier(sheet[key]) ? null : saved];
      })) as Draft['saves'],
      skillRows: Object.entries(skills || {}).map(([key, bonus]) => ({ key, bonus })),
      lists: Object.fromEntries((Object.keys(ACTION_LISTS) as ActionList[]).map((key) => [key, [...(sheet[key] || [])]])) as Draft['lists']
    };
  }
  // svelte-ignore state_referenced_locally
  let draft = $state<Draft>(open(creature ?? { speed: { walk: 30 }, hit_points: 10, armor_class: 12 }));
  let busy = $state(false);
  let error = $state('');
  let building = $state<ActionList | null>(null);
  let defenses = $derived(monsterDefenses(draft));
  const applied = $derived([...(['resistances', 'vulnerabilities', 'immunities'] as const).flatMap((key) =>
    (defenses[key].length ? [m.library.editor[({ resistances: 'half', vulnerabilities: 'double', immunities: 'none' } as const)[key]](defenses[key].map((type) => DAMAGE_LABELS[type].toLowerCase()).join(m.library.list))] : []))].join(m.library.clause));
  let ready = $derived(!!draft.name.trim() && Number.isInteger(draft.hit_points) && draft.hit_points >= 1 && Number.isInteger(draft.armor_class) && draft.armor_class >= 1);

  // ----- Partir de una del catálogo -----
  let query = $state('');
  let found = $state.raw<MonsterSummary[]>([]);
  let searched = $state('');
  const search = debounce(async () => {
    const text = query.trim();
    if (!text) { found = []; searched = ''; return; }
    try {
      const { results } = await open5eApi.searchMonsters(text);
      if (query.trim() === text) { found = results.slice(0, 8); searched = text; }
    } catch {
      error = m.library.catalogFailed;
    }
  }, 150);
  onDestroy(() => search.cancel());
  async function copy(slug: string) {
    error = '';
    try {
      const base = await open5eApi.getMonster(slug);
      const initiative = monsterInitiative(base);
      draft = open({ ...base, initiative_bonus: initiative === getAbilityModifier(base.dexterity) ? undefined : initiative });
      query = searched = '';
      found = [];
    } catch {
      error = m.library.editor.copyFailed;
    }
  }

  async function save() {
    if (busy || !ready) return;
    busy = true;
    error = '';
    try {
      const { saves, skillRows, lists, ...sheet } = $state.snapshot(draft) as Draft;
      await api.saveCreature({
        ...sheet, ...lists,
        ...Object.fromEntries(ABILITY_KEYS.map((key) => [`${key}_save`, saves[key]])),
        skills: Object.fromEntries(skillRows.map(({ key, bonus }) => [key, bonus]))
      }, creature?.slug);
      onClose();
    } catch (cause) {
      error = errorText(cause, m.library.saveFailed);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={creature ? m.library.editor.editTitle(creature.name) : m.library.editor.createTitle} subtitle={creature ? undefined : m.library.editor.subtitle} size="lg" tall {busy} closeOnEscape={false} {onClose}>
  <div class="space-y-6">
    {#if !creature}
      <div>
        <label class="field">{m.library.editor.base}
          <input type="search" class="input" placeholder={m.catalog.examples.creatures} bind:value={query} oninput={search} />
          <small>{m.library.editor.baseHint}</small>
        </label>
        {#if found.length}
          <ul class="mt-2 max-h-56 overflow-y-auto rounded-lg border border-ink/20">
            {#each found as { slug, name, type, challenge_rating, catalogSource } (slug)}
              <li class="border-b border-ink/20 last:border-0"><button type="button" class="row-button" onclick={() => copy(slug)}><strong>{catalogName('monsters', name, slug)}</strong> <span class="text-ink-soft">{m.library.editor.result(CREATURE_TYPES[type] || type, challenge_rating)}{catalogSource ? `${m.rules.items.separator}${catalogSource.name}` : ''}</span></button></li>
            {/each}
          </ul>
        {:else if searched}<p class="mt-2">{m.library.noCreatures}</p>{/if}
      </div>
    {/if}

    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <label class="field col-span-2">{m.library.editor.name}<input class="input" maxlength="100" bind:value={draft.name} /></label>
      <label class="field max-[400px]:col-span-2">{m.library.editor.size}<select class="select" bind:value={draft.size}>{#each Object.entries(CREATURE_SIZES) as [value, label]}<option {value}>{label}</option>{/each}</select></label>
      <label class="field max-[400px]:col-span-2">{m.library.editor.type}<select class="select" bind:value={draft.type}>{#each Object.entries(CREATURE_TYPES) as [value, label]}<option {value}>{label}</option>{/each}{#if !(draft.type in CREATURE_TYPES)}<option value={draft.type}>{draft.type}</option>{/if}</select></label>
      <label class="field">{m.library.editor.hp}<input type="number" inputmode="numeric" min="1" max="999" class="input" bind:value={draft.hit_points} /></label>
      <label class="field">{m.library.editor.ac}<input type="number" inputmode="numeric" min="1" max="30" class="input" bind:value={draft.armor_class} /></label>
      <label class="field">{m.library.editor.challenge}<select class="select" bind:value={draft.challenge_rating}><option value="">{m.library.noData}</option>{#each CHALLENGES as value}<option {value}>{value}</option>{/each}</select></label>
      <label class="field">{m.library.editor.initiative}<input type="number" inputmode="numeric" min="-30" max="30" class="input" placeholder={formatModifier(getAbilityModifier(draft.dexterity || 10))} bind:value={draft.initiative_bonus} /></label>
    </div>

    <fieldset class="min-w-0">
      <legend class="group-title">{m.library.editor.abilities}</legend>
      <div class="scores">
        {#each ABILITY_KEYS as key}
          <div>
            <label class="field">{ABILITY_SHORT[key]}<input type="number" inputmode="numeric" min="1" max="30" class="input" aria-label={ABILITY_NAMES[key]} bind:value={draft[key]} /></label>
            <label class="field mt-1.5"><small>{m.library.editor.save}</small><input type="number" inputmode="numeric" min="-20" max="40" class="input" aria-label={m.library.editor.saveOf(ABILITY_NAMES[key])} placeholder={formatModifier(getAbilityModifier(draft[key] || 10))} bind:value={draft.saves[key]} /></label>
          </div>
        {/each}
      </div>
      <p class="mt-1.5 text-ink-soft">{m.library.editor.saveHint}</p>
    </fieldset>

    <fieldset class="min-w-0">
      <legend class="group-title">{m.library.editor.skills}</legend>
      {#each draft.skillRows as row, index}
        <div class="mb-2 flex items-center gap-2">
          <select class="select min-w-0 flex-1" aria-label={m.library.editor.skill} bind:value={row.key}>{#each DND_SKILLS as { name }}<option value={skillKey(name)}>{skillLabel(name)}</option>{/each}</select>
          <input type="number" inputmode="numeric" min="-20" max="40" class="input w-20" aria-label={m.library.editor.skillBonus} bind:value={row.bonus} />
          <button type="button" class="btn-icon shrink-0" aria-label={m.library.editor.removeSkill} onclick={() => draft.skillRows.splice(index, 1)}><Icon name="trash" /></button>
        </div>
      {/each}
      <button type="button" class="btn" onclick={() => draft.skillRows.push({ key: 'perception', bonus: null })}><Icon name="plus" />{m.library.editor.addSkill}</button>
    </fieldset>

    <fieldset class="min-w-0">
      <legend class="group-title">{m.library.editor.speed}</legend>
      <div class="speeds">{#each Object.entries(SPEEDS) as [key, label]}<label class="field">{label}<input type="number" inputmode="numeric" min="0" max="999" class="input" placeholder="—" bind:value={draft.speed[key]} /></label>{/each}</div>
    </fieldset>

    <!-- Plegables pegados entre sí, sin la separación del resto del formulario. -->
    <div>
    {#each Object.entries(ACTION_LISTS) as [name, label] (name)}
      {const key = $derived(name as ActionList)}
      {const rows = $derived(draft.lists[key])}
      <details class="fold" open={key === 'actions' || rows.length > 0}>
        <summary>{label}{rows.length ? ` (${rows.length})` : ''}</summary>
        <div class="space-y-3">
          {#if key === 'legendary_actions' && rows.length}<label class="field">{m.library.editor.legendary}<textarea class="input" rows="2" maxlength="2000" placeholder={m.library.editor.legendaryPlaceholder} bind:value={draft.legendary_desc}></textarea></label>{/if}
          {#each rows as row, index}
            <div class="border-t border-ink/20 pt-3">
              <div class="flex items-end gap-2">
                <label class="field min-w-0 flex-1">{m.library.editor.name}<input class="input" maxlength="100" bind:value={row.name} /></label>
                <button type="button" class="btn-icon shrink-0" aria-label={row.name ? m.library.editor.remove(row.name) : m.library.editor.removeEntry} onclick={() => rows.splice(index, 1)}><Icon name="trash" /></button>
              </div>
              <label class="field mt-2">{m.library.editor.what}<textarea class="input" rows="3" maxlength="5000" bind:value={row.desc}></textarea></label>
            </div>
          {/each}
          {#if building === key}<AttackBuilder onAdd={(action) => { rows.push(action); building = null; }} onCancel={() => (building = null)} />
          {:else}
            <div class="flex flex-wrap gap-2">
              {#if key !== 'special_abilities'}<button type="button" class="btn" onclick={() => (building = key)}><Icon name="swords" />{m.library.editor.buildAttack}</button>{/if}
              <button type="button" class="btn" onclick={() => rows.push({ name: '', desc: '' })}><Icon name="plus" />{key === 'special_abilities' ? m.library.editor.addTrait : m.library.editor.addOther}</button>
            </div>
          {/if}
        </div>
      </details>
    {/each}

    <details class="fold" open={!!(draft.damage_resistances || draft.damage_vulnerabilities || draft.damage_immunities || draft.condition_immunities)}>
      <summary>{m.library.editor.defenses}</summary>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="field">{m.library.editor.resistances}<input class="input" maxlength="500" placeholder={m.library.editor.resistancesPlaceholder} bind:value={draft.damage_resistances} /></label>
        <label class="field">{m.library.editor.vulnerabilities}<input class="input" maxlength="500" placeholder={m.library.editor.vulnerabilitiesPlaceholder} bind:value={draft.damage_vulnerabilities} /></label>
        <label class="field">{m.library.editor.damageImmunities}<input class="input" maxlength="500" placeholder={m.library.editor.damageImmunitiesPlaceholder} bind:value={draft.damage_immunities} /></label>
        <label class="field">{m.library.editor.conditionImmunities}<input class="input" maxlength="500" placeholder={m.library.editor.conditionImmunitiesPlaceholder} bind:value={draft.condition_immunities} /></label>
        {#if applied}<p class="text-ink-soft sm:col-span-2" role="status">{m.library.editor.applied(applied)}</p>{/if}
      </div>
    </details>
    <details class="fold" open={!!(draft.senses || draft.languages || draft.desc)}>
      <summary>{m.library.editor.more}</summary>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="field">{m.library.editor.senses}<input class="input" maxlength="500" placeholder={m.library.editor.sensesPlaceholder} bind:value={draft.senses} /></label>
        <label class="field">{m.library.editor.languages}<input class="input" maxlength="500" bind:value={draft.languages} /></label>
        <label class="field sm:col-span-2">{m.library.editor.notes}<textarea class="input" rows="4" maxlength="8000" placeholder={m.library.editor.notesPlaceholder} bind:value={draft.desc}></textarea></label>
      </div>
    </details>
    </div>
  </div>
  {#snippet footer()}
    {#if error}<p class="notice w-full" role="alert">{error}</p>{/if}
    <button type="button" class="btn" disabled={busy} onclick={onClose}>{m.common.cancel}</button>
    <button type="button" class="btn btn-primary" disabled={busy || !ready} onclick={save}>{busy ? m.library.saving : m.library.save}</button>
  {/snippet}
</Dialog>

<style>
  .scores { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; }
  .speeds { display: grid; grid-template-columns: repeat(auto-fit, minmax(5.5rem, 1fr)); gap: 0.75rem; }
  textarea { min-height: 4rem; padding-block: 0.5rem; line-height: 1.4; }
  @media (min-width: 640px) { .scores { grid-template-columns: repeat(6, minmax(0, 1fr)); } }
</style>
