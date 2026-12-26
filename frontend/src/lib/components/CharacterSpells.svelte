<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName, classText } from '$lib/api/catalogText';
  import { catalogApi } from '$lib/api/catalog';
  import { compareText } from '$lib/i18n/format';
  import { CatalogMissing } from '$lib/rules/catalogMissing';
  import type { CatalogSpell, CharacterBuild } from '$lib/rules/characterBuilder';
  import { casters, classLevels } from '$lib/rules/classes';
  import type { Character } from '$lib/types';
  import { spellPowers } from '$lib/utils/sheetLabels';
  import CastDialog from './CastDialog.svelte';
  import SpellDetail from './SpellDetail.svelte';
  import SpellPowers from './SpellPowers.svelte';
  import SpellSlots from './SpellSlots.svelte';
  type Spell = CharacterBuild['spells'][number];
  interface Props {
    character: Character;
    /** Puede lanzar quien maneja la ficha; el resto solo lee. */
    canCast?: boolean;
    /** Solo los que se pueden usar en el turno: los preparados y los trucos. */
    readyOnly?: boolean;
    /** Abre el editor en el paso de los conjuros. */
    onEdit?: () => void;
  }

  let { character, canCast = false, readyOnly = false, onEdit }: Props = $props();
  let all = $derived(character.build?.spells || []);
  let spells = $derived(readyOnly ? all.filter((spell) => spell.prepared || !spell.level) : all);
  /** Uno escrito a mano queda como está. */
  const spellName = ({ name, key }: Spell) => (key ? catalogName('spells', name, key) : name);
  let groups = $derived(
    Array.from({ length: 10 }, (_, level) => ({ level, spells: spells.filter((spell) => spell.level === level).sort((a, b) => compareText(spellName(a), spellName(b))) }))
      .filter((group) => group.spells.length)
  );
  let levels = $derived(classLevels(character));
  const classOf = ({ from }: Spell) => (levels.length > 1 && from ? classText(levels.find((entry) => entry.key === from)?.name || '') : '');
  let noAbility = $derived(!!spells.length && !!casters(character).length && !spellPowers(character).length);

  let open = $state('');
  let detail = $state<CatalogSpell | null>(null);
  let error = $state('');
  let toCast = $state<Spell | null>(null);
  async function toggle(key: string) {
    detail = null;
    error = '';
    open = open === key ? '' : key;
    if (!open) return;
    try {
      const found = await catalogApi.getSpell(key);
      if (open === key) detail = found;
    } catch (cause) {
      if (open === key) error = cause instanceof CatalogMissing ? m.catalog.missingSpell : m.builder.spells.loadFailed;
    }
  }
</script>

{#snippet edit()}{#if onEdit}<button type="button" class="btn" onclick={onEdit}>{m.characters.spells.load}</button>{/if}{/snippet}

<section class="space-y-4">
  <div class="flex flex-wrap items-end gap-x-6 gap-y-1 empty:hidden"><SpellPowers sheet={character} /></div>
  {#if noAbility}<div class="space-y-2"><p>{m.characters.spells.noAbility}</p>{@render edit()}</div>{/if}
  <SpellSlots {character} {canCast} needed={spells.some((spell) => spell.level)} />

  {#if !spells.length}
    <div class="space-y-3 py-2">
      <p>{readyOnly ? m.characters.spells.noneReady : m.characters.spells.none}</p>
      {@render edit()}
    </div>
  {:else}
    {#if !readyOnly}<p class="text-ink-soft">{m.builder.spells.counts(spells.length, spells.filter((spell) => spell.prepared && spell.level).length, spells.filter((spell) => !spell.level).length)}</p>{/if}
    <div class="levels">
      {#each groups as group (group.level)}
        <div class="min-w-0">
          <h4 class="group-title">{group.level ? m.builder.spells.level(group.level) : m.builder.spells.cantrips}</h4>
          <ul>
            {#each group.spells as spell}
              <li class="border-t border-ink/20">
                <div class="flex items-center gap-2 py-1">
                  {#snippet title()}<strong>{spellName(spell)}</strong>{#if classOf(spell)}{' '}<span class="text-ink-soft">{classOf(spell)}</span>{/if}{/snippet}
                  {#if spell.key}<button type="button" class="row-button min-w-0 flex-1 break-words px-0" aria-expanded={open === spell.key} onclick={() => toggle(spell.key)}>{@render title()}</button>
                  {:else}<p class="min-w-0 flex-1 break-words py-2">{@render title()}</p>{/if}
                  {#if spell.level && spell.prepared && !(canCast || readyOnly)}<span class="badge">{m.builder.spells.prepared}</span>{/if}
                  {#if canCast && (spell.prepared || !spell.level)}<button type="button" class="btn btn-xs shrink-0" aria-label={m.builder.spells.castOf(spellName(spell))} onclick={() => (toCast = spell)}>{m.builder.spells.cast}</button>{/if}
                </div>
                {#if !spell.key && spell.desc}<p class="whitespace-pre-wrap break-words pb-2">{spell.desc}</p>{/if}
                {#if spell.key && open === spell.key}
                  <div class="panel mb-3 space-y-2 bg-parchment-light">
                    {#if error}<p class="notice" role="alert">{error}</p>
                    {:else if detail}
                      <SpellDetail spell={detail} author={canCast ? character.name : ''}>{#if canCast && detail.ritual}<button type="button" class="btn" onclick={() => (toCast = spell)}>{m.builder.spells.castRitual}</button>{/if}</SpellDetail>
                    {:else}<p role="status">{m.builder.loading}</p>{/if}
                  </div>
                {/if}
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    </div>
  {/if}
</section>

{#if canCast && toCast}<CastDialog {character} spell={toCast} onClose={() => (toCast = null)} />{/if}

<style>
  /* Las columnas dependen del lugar que haya: en el panel de combate entra una sola. */
  .levels { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); align-items: start; gap: 1.25rem 2.5rem; }
</style>
