<script lang="ts">
  import type { Combatant } from '$lib/types';
  import type { HealthAction } from '$lib/rules/2024';
  import HealthControls from '$lib/components/HealthControls.svelte';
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
  <div class="modal modal-open z-50" role="dialog" aria-modal="true" aria-label="Vida y estados de combate">
    <div class="card-parchment w-11/12 max-w-2xl max-h-[90vh] overflow-y-auto p-6 relative">
      <button class="btn btn-sm btn-circle absolute right-3 top-3" aria-label="Cerrar" disabled={busy} onclick={() => onClose?.()}>✕</button>
      <h2 class="font-medieval text-2xl text-neutral mb-4">Vida y estados: {combatant.name}</h2>
      {#if error}<p role="alert" class="text-error mb-3">{error}</p>{/if}
      {#key combatant.id}<HealthControls target={combatant} {busy} {onHealth} />{/key}
    </div>
  </div>
{/if}
