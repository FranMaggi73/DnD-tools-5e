<script lang="ts">
  import { m } from '$lib/i18n';
  import { fighterName } from '$lib/api/catalogText';
  import type { Combatant } from '$lib/types';
  import type { HealthAction } from '$lib/rules/2024';
  import Dialog from './Dialog.svelte';
  import HealthControls from './HealthControls.svelte';
  interface Props {
    isOpen?: boolean;
    combatant?: Combatant | null;
    isDM?: boolean;
    busy?: boolean;
    error?: string;
    onHealth?: (action: HealthAction) => void;
    onClose?: () => void;
  }

  let {
    isOpen = false,
    combatant = null,
    isDM = false,
    busy = false,
    error = '',
    onHealth,
    onClose
  }: Props = $props();
</script>

{#if isOpen && combatant && isDM}
  <Dialog title={fighterName(combatant)} subtitle={m.combat.hpAndStatus} {busy} {onClose}>
    {#if error}<p role="alert" class="notice mb-3">{error}</p>{/if}
    {#key combatant.id}<HealthControls target={combatant} creature={combatant.type === 'creature'} {busy} {onHealth} />{/key}
  </Dialog>
{/if}
