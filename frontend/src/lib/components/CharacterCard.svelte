<script lang="ts">
  import { m } from '$lib/i18n';
  import { classText } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
  import Rich from '$lib/i18n/Rich.svelte';
  import type { Character } from '$lib/types';
  import { formatModifier, getProficiencyBonus } from '$lib/types';
  import AbilityChecks from './AbilityChecks.svelte';
  import CharacterAttacks from './CharacterAttacks.svelte';
  import CharacterBuildSheet from './CharacterBuildSheet.svelte';
  import type { BuilderStep } from './CharacterFormModal.svelte';
  import CharacterRulesPanel from './CharacterRulesPanel.svelte';
  import CharacterSpells from './CharacterSpells.svelte';
  import Check from './Check.svelte';
  import Icon, { type IconName } from './Icon.svelte';
  import InventoryPanel from './InventoryPanel.svelte';
  import LifeBar from './LifeBar.svelte';
  import Menu from './Menu.svelte';
  import ResourcePanel from './ResourcePanel.svelte';
  import SkillChecks from './SkillChecks.svelte';
  import StateChips from './StateChips.svelte';
  import Tabs from './Tabs.svelte';
  import { api } from '$lib/api/api';
  import { saveBackup } from '$lib/utils/download';
  import { effectiveSpeed } from '$lib/rules/2024';
  import { armorOf, speedOf } from '$lib/rules/forms';
  import FormBanner from './FormBanner.svelte';
  import { hitDicePools, jackOfAllTrades, usesSpells } from '$lib/rules/classes';
  import { dice } from '$lib/stores/dice.svelte';
  import { initiativeTotal, passiveScore } from '$lib/utils/sheetLabels';

  interface Props {
    character: Character;
    isOwner?: boolean;
    showInventory?: boolean;
    /** Dentro de una lista, el nombre y la vida ya están en el renglón que se despliega. */
    embedded?: boolean;
    /** Con `step`, el editor se abre directo en ese paso. */
    onEdit?: (character: Character, step?: BuilderStep) => void;
    onDelete?: (character: Character) => void;
    onRestore?: (character: Character) => void;
  }

  let { character, isOwner = false, showInventory = false, embedded = false, onEdit, onDelete, onRestore }: Props = $props();

  const panel = $props.id();
  type Tab = 'stats' | 'spells' | 'inventory';
  let tabs = $derived([
    { id: 'stats', label: m.characters.sheet, icon: 'sheet' },
    ...(usesSpells(character) ? [{ id: 'spells', label: m.characters.spells.title, icon: 'spark' }] : []),
    ...(showInventory ? [{ id: 'inventory', label: m.characters.inventory, icon: 'bag' }] : [])
  ] as { id: Tab; label: string; icon: IconName }[]);
  let chosen = $state<Tab>('stats');
  // Si la pestaña elegida deja de existir, por ejemplo al cambiar de clase, vuelve a la ficha.
  let activeTab = $derived(tabs.some(({ id }) => id === chosen) ? chosen : 'stats');
  let backupError = $state('');
  async function download() {
    backupError = '';
    try {
      saveBackup(await api.exportCharacter(character.id), character.name);
    } catch (cause) {
      backupError = errorText(cause, m.characters.downloadFailed);
    }
  }
  // Solo tira quien maneja el personaje; para el resto la ficha es de lectura.
  let canRoll = $derived(isOwner && !!dice.campaignId);
</script>

{#snippet value(text: string)}<strong>{text}</strong>{/snippet}
{#snippet plain(text: string)}{text}{/snippet}
{#snippet actions()}
  {#if isOwner}
    <div class="flex items-center gap-1">
      <button type="button" class="btn-quiet" onclick={() => onEdit?.(character)}><Icon name="edit" /><span class={embedded ? '' : 'max-sm:sr-only'}>{m.characters.edit}</span></button>
      <Menu label={m.characters.optionsOf(character.name)}>
        <button type="button" onclick={download}><Icon name="download" />{m.characters.download}</button>
        <button type="button" onclick={() => onRestore?.(character)}><Icon name="upload" />{m.characters.restore}</button>
        <button type="button" class="danger" onclick={() => onDelete?.(character)}><Icon name="trash" />{m.characters.delete}</button>
      </Menu>
    </div>
  {/if}
{/snippet}

<article class="sheet" class:parchment-sheet={!embedded} aria-label={m.characters.sheetOf(character.name)}>
  {#if !embedded}
    <header>
      <span class="seal" aria-hidden="true">{[...character.name.trim()][0]?.toUpperCase() || '?'}</span>
      <div class="min-w-0 flex-1">
        <h2>{character.name}</h2>
        <p class="text-ink-soft">{m.characters.classLevel(classText(character.class), character.level)}</p>
      </div>
      {@render actions()}
    </header>
  {/if}

  {#if backupError}<p class="notice" role="alert">{backupError}</p>{/if}
  {#if tabs.length > 1 || embedded}
    <div class="flex flex-wrap items-center justify-between gap-3">
      {#if tabs.length > 1}<Tabs {tabs} selected={activeTab} label={m.characters.parts} {panel} onSelect={(id) => (chosen = id)} class="max-w-lg grow" />{/if}
      {#if embedded}{@render actions()}{/if}
    </div>
  {/if}

  <div class="content" id={panel} role={tabs.length > 1 ? 'tabpanel' : undefined} aria-labelledby={tabs.length > 1 ? `${panel}-tab` : undefined}>
  {#if activeTab === 'inventory'}
    <InventoryPanel {character} {isOwner} />
  {:else if activeTab === 'spells'}
    <CharacterSpells {character} canCast={isOwner} onEdit={isOwner && onEdit ? () => onEdit(character, 'spells') : undefined} />
  {:else}
    <FormBanner {character} canChange={isOwner} />
    <div class="numbers">
      <div class="life">
        <small>{m.characters.hp}</small>
        <p><Rich parts={m.characters.hpOf(character.currentHp, character.maxHp)} mark={value} />{#if character.temporaryHp}{' '}<span class="font-bold text-hero"><Rich parts={m.characters.temporary(character.temporaryHp)} mark={plain} /></span>{/if}</p>
        <LifeBar current={character.currentHp} max={character.maxHp} />
      </div>
      <div><small>{m.characters.armorClass}</small><strong>{armorOf(character)}</strong></div>
      <div><small>{m.characters.initiative}</small>{#if canRoll}<Check what={{ kind: 'initiative', key: '' }} bonus={initiativeTotal(character)} author={character.name} />{:else}<strong>{formatModifier(initiativeTotal(character))}</strong>{/if}</div>
      <div><small>{m.characters.speed}</small><p><Rich parts={m.characters.feet(effectiveSpeed(speedOf(character), character.rules, character.conditions))} mark={value} /></p></div>
      <div><small>{m.characters.proficiency}</small><strong>{formatModifier(getProficiencyBonus(character.level))}</strong></div>
      <div><small>{m.characters.passivePerception}</small><strong>{passiveScore(character, 'Perception') ?? '—'}</strong></div>
      <div><small>{m.characters.hitDice}</small>{#each hitDicePools(character) as { size, left }}<p><strong>{left}</strong> d{size}</p>{/each}</div>
    </div>
    {#if !embedded}<StateChips conditions={character.conditions} rules={character.rules} />{/if}

    <div class="columns">
      <section>
        <h3 class="group-title">{m.characters.abilities}</h3>
        <AbilityChecks {character} {canRoll} />
      </section>
      <section>
        <h3 class="group-title">{m.characters.skills}</h3>
        <SkillChecks {character} {canRoll} />
        {#if jackOfAllTrades(character)}<p class="mt-2 text-ink-soft">{m.characters.halfProficiency}</p>{/if}
      </section>
      {#if isOwner}
        <section class="attacks"><CharacterAttacks {character} {canRoll} /></section>
        <section class="panels space-y-5">
          <ResourcePanel {character} />
          <CharacterRulesPanel {character} editable />
        </section>
      {/if}
      <section class:wide={!isOwner}><CharacterBuildSheet {character} /></section>
    </div>
    {#if canRoll}<p class="text-ink-soft">{m.characters.tapToRoll}</p>{/if}
  {/if}
  </div>
</article>

<style>
  .sheet, .content { display: flex; flex-direction: column; gap: 1.125rem; }
  .sheet.parchment-sheet { padding: 1rem; }
  header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
  header > div:first-of-type { flex-basis: 7rem; }
  h2 { font-size: clamp(1.375rem, 5vw, 1.875rem); line-height: 1.15; overflow-wrap: anywhere; }
  .seal { display: grid; flex-shrink: 0; place-items: center; width: 3.25rem; height: 3.25rem; border-radius: 50%; background: var(--hero); color: #fff; font-size: 1.5rem; font-weight: 700; box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.28); }

  .numbers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.875rem 1rem; padding-block: 0.875rem; border-block: 1px solid var(--rule); }
  .numbers small { display: block; margin-bottom: 0.125rem; color: var(--ink-soft); font-size: 0.9375rem; line-height: 1.2; }
  .numbers strong { font-size: 1.5rem; line-height: 1.2; }
  .life { grid-column: 1 / -1; }
  .life strong { font-size: 2rem; line-height: 1; }
  .life p { margin-bottom: 0.375rem; }

  .columns { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.5rem 2.5rem; }
  @media (min-width: 640px) { .sheet.parchment-sheet { padding: 1.5rem; } }
  @media (min-width: 768px) {
    .numbers { grid-template-columns: repeat(6, minmax(0, 1fr)); }
    .columns { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); grid-template-rows: auto auto 1fr; }
    /* Los contadores ocupan toda la izquierda; a la derecha van los ataques y, abajo, el origen y los rasgos. */
    .attacks { grid-area: 2 / 2; }
    .panels { grid-area: 2 / 1 / span 2; }
    .wide { grid-column: 1 / -1; }
  }
  @media (min-width: 1024px) {
    .numbers { grid-template-columns: minmax(0, 2.5fr) repeat(6, minmax(0, 1fr)); align-items: start; }
    .life { grid-column: auto; padding-right: 1rem; }
  }
</style>
