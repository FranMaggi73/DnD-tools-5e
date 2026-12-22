<script lang="ts">
 import type {Character} from '$lib/types';
 import type {PublicCombatant} from '$lib/rules/tablePlay';
 import CombatCharacterPanel from './CombatCharacterPanel.svelte';
 import Dialog from './Dialog.svelte';
  interface Props {
    character: Character;
    fighter?: PublicCombatant|null;
    currentId?: string;
    onClose?: () => void;
  }

  let { character, fighter = null, currentId = '', onClose }: Props = $props();
</script>

<Dialog title={character.name} subtitle={`${character.class}, nivel ${character.level}`} size="lg" layer={60} closeOnBackdrop {onClose}>
  <CombatCharacterPanel {character} {fighter} {currentId} />
  {#snippet footer()}<a class="btn" href={`/campaigns/${character.campaignId}/characters`}>Abrir la ficha completa</a>{/snippet}
</Dialog>
