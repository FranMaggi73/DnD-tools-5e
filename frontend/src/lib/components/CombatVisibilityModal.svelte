<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '$lib/api/api';
  import type { Combatant } from '$lib/types';
  interface Props {
    fighter: Combatant;
    onClose?: () => void;
  }

  let { fighter, onClose }: Props = $props();
  // Valores iniciales de campos editables: a propósito no siguen los cambios de la prop.
  const initial = untrack(() => fighter);
  let hidden = $state(initial.hidden === true);
  let hideStats = $state(initial.hideStats === true);
  let notes = $state(initial.notes || '');
  let busy = $state(false);
  let error = $state('');
  async function save() {
    busy = true;
    error = '';
    try {
      await api.setCombatVisibility(fighter.id, { hidden, hideStats, notes });
      onClose?.();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo guardar.';
    } finally {
      busy = false;
    }
  }
</script>

<div class="modal modal-open z-50" role="dialog" aria-modal="true" aria-label="Preparación privada del combatiente">
  <div class="card-parchment p-4 border-2 border-secondary w-full max-w-lg max-h-[90dvh] overflow-y-auto text-neutral space-y-3">
    <h3 class="font-medieval text-xl">{fighter.name} · Preparación del DM</h3>
    <label class="flex items-center gap-2 text-sm"
      ><input
        class="checkbox checkbox-sm border-neutral/70 text-primary bg-white/30 shrink-0"
        type="checkbox"
        bind:checked={hidden}
      />Ocultar al combatiente a los jugadores</label
    ><label class="flex items-center gap-2 text-sm"
      ><input
        class="checkbox checkbox-sm border-neutral/70 text-primary bg-white/30 shrink-0"
        type="checkbox"
        bind:checked={hideStats}
      />Reservar vida exacta y CA</label
    ><label class="block text-sm"
      >Notas privadas del DM<textarea class="textarea textarea-bordered w-full" maxlength="4000" bind:value={notes}></textarea></label
    >{#if error}<p role="alert" class="text-error">{error}</p>{/if}
    <div class="flex gap-2">
      <button class="btn btn-sm" disabled={busy} onclick={save}>{busy ? 'Guardando…' : 'Guardar'}</button><button
        class="btn btn-sm"
        disabled={busy}
        onclick={() => onClose?.()}>Cerrar</button
      >
    </div>
  </div>
</div>

<style>
  .textarea {
    color: #f7ecd8;
    background: #2d241c;
  }
</style>
