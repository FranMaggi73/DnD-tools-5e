<script lang="ts">
  import type { Character } from '$lib/types';
  import { formatModifier, getProficiencyBonus } from '$lib/types';
  import AbilityChecks from './AbilityChecks.svelte';
  import CharacterAttacks from './CharacterAttacks.svelte';
  import CharacterBuildSheet from './CharacterBuildSheet.svelte';
  import CharacterRulesPanel from './CharacterRulesPanel.svelte';
  import Check from './Check.svelte';
  import Icon from './Icon.svelte';
  import InventoryPanel from './InventoryPanel.svelte';
  import LifeBar from './LifeBar.svelte';
  import Menu from './Menu.svelte';
  import ResourcePanel from './ResourcePanel.svelte';
  import SkillChecks from './SkillChecks.svelte';
  import StateChips from './StateChips.svelte';
  import { api } from '$lib/api/api';
  import { saveBackup } from '$lib/utils/download';
  import { effectiveSpeed } from '$lib/rules/2024';
  import { hitDicePools, jackOfAllTrades } from '$lib/rules/classes';
  import { dice } from '$lib/stores/dice.svelte';
  import { initiativeTotal, skillTotal } from '$lib/utils/sheetLabels';

  interface Props {
    character: Character;
    isOwner?: boolean;
    showInventory?: boolean;
    /** Dentro de una lista, el nombre y la vida ya están en el renglón que se despliega. */
    embedded?: boolean;
    onEdit?: (character: Character) => void;
    onDelete?: (character: Character) => void;
    onRestore?: (character: Character) => void;
  }

  let { character, isOwner = false, showInventory = false, embedded = false, onEdit, onDelete, onRestore }: Props = $props();

  let activeTab = $state<'stats' | 'inventory'>('stats');
  let backupError = $state('');
  async function download() {
    backupError = '';
    try {
      saveBackup(await api.exportCharacter(character.id), character.name);
    } catch (cause) {
      backupError = cause instanceof Error ? cause.message : 'No se pudo descargar.';
    }
  }
  // Solo tira quien maneja el personaje; para el resto la ficha es de lectura.
  let canRoll = $derived(isOwner && !!dice.campaignId);
  let passivePerception = $derived.by(() => {
    if (character.rules.lifeState !== 'alive') return '—';
    const perception = character.skills.find((skill) => skill.name === 'Perception');
    return 10 + (perception ? skillTotal(character, perception) : 0) - (character.conditions.includes('Poisoned') ? 5 : 0);
  });
</script>

{#snippet actions()}
  {#if isOwner}
    <div class="flex items-center gap-1">
      <button type="button" class="btn-quiet" onclick={() => onEdit?.(character)}><Icon name="edit" /><span class={embedded ? '' : 'max-sm:sr-only'}>Editar</span></button>
      <Menu label={`Opciones de ${character.name}`}>
        <button type="button" onclick={download}><Icon name="download" />Descargar una copia</button>
        <button type="button" onclick={() => onRestore?.(character)}><Icon name="upload" />Cargar una copia…</button>
        <button type="button" class="danger" onclick={() => onDelete?.(character)}><Icon name="trash" />Eliminar personaje</button>
      </Menu>
    </div>
  {/if}
{/snippet}

<article class="sheet" class:parchment-sheet={!embedded} aria-label={`Ficha de ${character.name}`}>
  {#if !embedded}
    <header>
      <span class="seal" aria-hidden="true">{[...character.name.trim()][0]?.toUpperCase() || '?'}</span>
      <div class="min-w-0 flex-1">
        <h2>{character.name}</h2>
        <p class="text-ink-soft">{character.class}, nivel {character.level}</p>
      </div>
      {@render actions()}
    </header>
  {/if}

  {#if backupError}<p class="notice" role="alert">{backupError}</p>{/if}
  {#if showInventory || embedded}
    <div class="flex flex-wrap items-center justify-between gap-3">
      {#if showInventory}
        <div class="segmented grow max-w-md" role="tablist" aria-label="Partes de la ficha">
          <button type="button" role="tab" aria-selected={activeTab === 'stats'} onclick={() => (activeTab = 'stats')}><Icon name="sheet" />Ficha</button>
          <button type="button" role="tab" aria-selected={activeTab === 'inventory'} onclick={() => (activeTab = 'inventory')}><Icon name="bag" />Inventario</button>
        </div>
      {/if}
      {#if embedded}{@render actions()}{/if}
    </div>
  {/if}

  {#if activeTab === 'inventory' && showInventory}
    <InventoryPanel {character} {isOwner} />
  {:else}
    <div class="numbers">
      <div class="life">
        <small>Vida</small>
        <p><strong>{character.currentHp}</strong> de {character.maxHp}{#if character.temporaryHp}<span class="font-bold text-hero"> +{character.temporaryHp} temporales</span>{/if}</p>
        <LifeBar current={character.currentHp} max={character.maxHp} />
      </div>
      <div><small>CA</small><strong>{character.armorClass}</strong></div>
      <div><small>Iniciativa</small>{#if canRoll}<Check label="Iniciativa" bonus={initiativeTotal(character)} author={character.name} />{:else}<strong>{formatModifier(initiativeTotal(character))}</strong>{/if}</div>
      <div><small>Velocidad</small><p><strong>{effectiveSpeed(character.speed, character.rules, character.conditions)}</strong> pies</p></div>
      <div><small>Competencia</small><strong>{formatModifier(getProficiencyBonus(character.level))}</strong></div>
      <div><small>Percepción pasiva</small><strong>{passivePerception}</strong></div>
      <div><small>Dados de golpe</small>{#each hitDicePools(character) as { size, left }}<p><strong>{left}</strong> d{size}</p>{/each}</div>
    </div>
    {#if !embedded}<StateChips conditions={character.conditions} rules={character.rules} />{/if}

    <div class="columns">
      <section>
        <h3 class="group-title">Características</h3>
        <AbilityChecks {character} {canRoll} />
      </section>
      <section>
        <h3 class="group-title">Habilidades</h3>
        <SkillChecks {character} {canRoll} />
        {#if jackOfAllTrades(character)}<p class="mt-2 text-ink-soft">Suma media competencia en las habilidades sin marcar.</p>{/if}
      </section>
      {#if isOwner}
        <section class="attacks"><CharacterAttacks {character} {canRoll} /></section>
        <section class="panels space-y-5">
          <ResourcePanel {character} />
          <CharacterRulesPanel {character} editable />
        </section>
      {/if}
      <section class:wide={!isOwner}><CharacterBuildSheet {character} canCast={isOwner} /></section>
    </div>
    {#if canRoll}<p class="text-ink-soft">Tocá un valor con borde para tirar el d20 con ese modificador.</p>{/if}
  {/if}
</article>

<style>
  .sheet { display: flex; flex-direction: column; gap: 1.125rem; }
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
    /* Los contadores ocupan toda la izquierda; a la derecha van los ataques y, abajo, el origen y la magia. */
    .attacks { grid-area: 2 / 2; }
    .panels { grid-area: 2 / 1 / span 2; }
    .wide { grid-column: 1 / -1; }
  }
  @media (min-width: 1024px) {
    .numbers { grid-template-columns: minmax(0, 2.5fr) repeat(6, minmax(0, 1fr)); align-items: start; }
    .life { grid-column: auto; padding-right: 1rem; }
  }
</style>
