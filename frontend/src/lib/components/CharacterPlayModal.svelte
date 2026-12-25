<script lang="ts">
  import { m } from '$lib/i18n';
  import { classText } from '$lib/api/catalogText';
 import type {Character} from '$lib/types';
 import type {PublicCombatant} from '$lib/rules/tablePlay';
 import CombatCharacterPanel from './CombatCharacterPanel.svelte';
 import Dialog from './Dialog.svelte';
  interface Props {
    character: Character;
    fighter?: PublicCombatant|null;
    currentId?: string;
    round?: number;
    onClose?: () => void;
  }

  let { character, fighter = null, currentId = '', round = 0, onClose }: Props = $props();
</script>

<Dialog title={character.name} subtitle={m.characters.classLevel(classText(character.class), character.level)} size="lg" layer={60} closeOnBackdrop {onClose}>
  <CombatCharacterPanel {character} {fighter} {currentId} {round} />
  {#snippet footer()}<a class="btn" href={`/campaigns/${character.campaignId}/characters`}>{m.characters.openSheet}</a>{/snippet}
</Dialog>
