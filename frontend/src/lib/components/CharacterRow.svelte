<script lang="ts">
  import { m } from '$lib/i18n';
  import { classText } from '$lib/api/catalogText';
  import Rich from '$lib/i18n/Rich.svelte';
  import type { Character } from '$lib/types';
  import type { PublicCharacter } from '$lib/rules/tablePlay';
  import type { BuilderStep } from './CharacterFormModal.svelte';
  import CharacterCard from './CharacterCard.svelte';
  import LifeBar from './LifeBar.svelte';
  import StateChips from './StateChips.svelte';
  interface Props {
    /** La ficha entera, o el resumen que ven los compañeros: con el resumen, la fila no se abre. */
    character: Character | PublicCharacter;
    /** El DM puede editar todas las fichas y ver sus inventarios. */
    canManage?: boolean;
    onEdit?: (character: Character, step?: BuilderStep) => void;
    onDelete?: (character: Character) => void;
    onRestore?: (character: Character) => void;
  }

  let { character, canManage = false, onEdit, onDelete, onRestore }: Props = $props();
  let open = $state(false);
  let sheet = $derived('rules' in character ? character : null);
  let rules = $derived('rules' in character ? character.rules : { lifeState: character.lifeState, exhaustion: character.exhaustion, concentration: '', heroicInspiration: false });
</script>

{#snippet value(text: string)}<b>{text}</b>{/snippet}
{#snippet row()}
      <span class="seal" aria-hidden="true">{[...character.name.trim()][0]?.toUpperCase() || '?'}</span>
      <span class="who"><strong>{character.name}</strong><span class="text-ink-soft">{m.characters.classLevelArmor(classText(character.class), character.level, character.armorClass)}</span></span>
      <span class="life"><span><Rich parts={m.characters.hpOf(character.currentHp, character.maxHp)} mark={value} /></span><LifeBar current={character.currentHp} max={character.maxHp} /></span>
      <span class="states"><StateChips conditions={character.conditions} {rules} /></span>
{/snippet}

<li>
  {#if sheet}<details bind:open>
    <summary class="row">{@render row()}</summary>
    <!-- La ficha se arma recién al abrirla: cada una escucha sus propios recursos. -->
    {#if open}<div class="sheet"><CharacterCard character={sheet} isOwner={canManage} showInventory={canManage} embedded {onEdit} {onDelete} {onRestore} /></div>{/if}
  </details>
  {:else}<div class="row plain">{@render row()}</div>{/if}
</li>

<style>
  li + :global(li) { border-top: 1px solid var(--rule); }
  .row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto 1.25rem; grid-template-areas: 'seal who life arrow' 'states states states states'; align-items: center; gap: 0.375rem 0.75rem; padding: 0.875rem; list-style: none; }
  summary { cursor: pointer; }
  .plain { grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: 'seal who life' 'states states states'; }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: ''; grid-area: arrow; justify-self: center; width: 0.5rem; height: 0.5rem; border: solid currentColor; border-width: 0 2px 2px 0; transform: translateY(-0.125rem) rotate(45deg); }
  [open] > summary::after { transform: translateY(0.125rem) rotate(-135deg); }
  summary:hover { background: rgba(44, 24, 16, 0.05); }
  summary:focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; border-radius: 0.75rem; }
  .seal { grid-area: seal; display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: 50%; background: var(--hero); color: #fff; font-size: 1.25rem; font-weight: 700; box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.28); }
  .who { grid-area: who; line-height: 1.25; }
  .who strong { display: block; font-size: 1.25rem; overflow-wrap: anywhere; }
  .life { grid-area: life; width: 5rem; color: var(--ink-soft); text-align: right; white-space: nowrap; }
  .life b { color: var(--ink); font-size: 1.375rem; line-height: 1.2; }
  .states { grid-area: states; }
  .states:not(:has(*)) { display: none; }
  .sheet { padding: 0.25rem 0.875rem 1.25rem; }
  @media (min-width: 768px) {
    .row { grid-template-columns: auto minmax(0, 18rem) minmax(0, 1fr) 11rem 1.25rem; grid-template-areas: 'seal who states life arrow'; column-gap: 1rem; padding: 0.875rem 1.25rem; }
    .plain { grid-template-columns: auto minmax(0, 18rem) minmax(0, 1fr) 11rem; grid-template-areas: 'seal who states life'; }
    .life { width: auto; }
    .states:not(:has(*)) { display: block; }
    .sheet { padding: 0.25rem 1.25rem 1.5rem; }
  }
</style>
