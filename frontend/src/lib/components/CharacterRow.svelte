<script lang="ts">
  import type { Character } from '$lib/types';
  import CharacterCard from './CharacterCard.svelte';
  import LifeBar from './LifeBar.svelte';
  import StateChips from './StateChips.svelte';
  interface Props {
    character: Character;
    /** El DM puede editar todas las fichas y ver sus inventarios. */
    canManage?: boolean;
    onEdit?: (character: Character) => void;
    onDelete?: (character: Character) => void;
  }

  let { character, canManage = false, onEdit, onDelete }: Props = $props();
  let open = $state(false);
</script>

<li>
  <details bind:open>
    <summary>
      <span class="seal" aria-hidden="true">{[...character.name.trim()][0]?.toUpperCase() || '?'}</span>
      <span class="who"><strong>{character.name}</strong><span class="text-ink-soft">{character.class}, nivel {character.level}. CA {character.armorClass}</span></span>
      <span class="life"><span><b>{character.currentHp}</b> de {character.maxHp}</span><LifeBar current={character.currentHp} max={character.maxHp} /></span>
      <span class="states"><StateChips conditions={character.conditions} rules={character.rules} /></span>
    </summary>
    <!-- La ficha se arma recién al abrirla: cada una escucha sus propios recursos. -->
    {#if open}<div class="sheet"><CharacterCard {character} isOwner={canManage} showInventory={canManage} embedded {onEdit} {onDelete} /></div>{/if}
  </details>
</li>

<style>
  li + :global(li) { border-top: 1px solid var(--rule); }
  summary { display: grid; grid-template-columns: auto minmax(0, 1fr) auto 1.25rem; grid-template-areas: 'seal who life arrow' 'states states states states'; align-items: center; gap: 0.375rem 0.75rem; padding: 0.875rem; list-style: none; cursor: pointer; }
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
    summary { grid-template-columns: auto minmax(0, 18rem) minmax(0, 1fr) 11rem 1.25rem; grid-template-areas: 'seal who states life arrow'; column-gap: 1rem; padding: 0.875rem 1.25rem; }
    .life { width: auto; }
    .states:not(:has(*)) { display: block; }
    .sheet { padding: 0.25rem 1.25rem 1.5rem; }
  }
</style>
