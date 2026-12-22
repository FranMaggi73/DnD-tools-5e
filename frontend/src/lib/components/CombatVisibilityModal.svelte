<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '$lib/api/api';
  import type { Combatant } from '$lib/types';
  import Dialog from './Dialog.svelte';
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

<Dialog title={fighter.name} subtitle="Visibilidad y notas. Los jugadores no ven esta ventana." size="sm" {busy} {onClose}>
  <div class="space-y-4">
    <label class="flex items-start gap-2.5"><input class="checkbox" type="checkbox" bind:checked={hidden} /><span>Ocultar a los jugadores<span class="block text-ink-soft">No aparece en su lista de combate.</span></span></label>
    <label class="flex items-start gap-2.5"><input class="checkbox" type="checkbox" bind:checked={hideStats} /><span>Reservar la vida y la CA<span class="block text-ink-soft">Ven solo si está herido, malherido o caído.</span></span></label>
    <label class="field">Notas privadas<textarea class="textarea" rows="4" maxlength="4000" bind:value={notes}></textarea></label>
    {#if error}<p role="alert" class="notice">{error}</p>{/if}
  </div>
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={() => onClose?.()}>Cancelar</button>
    <button type="button" class="btn btn-primary" disabled={busy} onclick={save}>{busy ? 'Guardando…' : 'Guardar'}</button>
  {/snippet}
</Dialog>
