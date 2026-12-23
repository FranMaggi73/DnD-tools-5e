<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '$lib/api/api';
  import { challenge, CHALLENGES } from '$lib/rules/monsters';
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
  let armorClass = $state<number | null>(initial.armorClass);
  let legendaryMax = $state<number | null>(initial.legendaryMax || 0);
  let cr = $state(challenge(initial.cr));
  const creature = initial.type === 'creature';
  let valid = $derived(Number.isInteger(armorClass) && armorClass! >= 1 && armorClass! <= 99 && Number.isInteger(legendaryMax) && legendaryMax! >= 0 && legendaryMax! <= 10);
  let busy = $state(false);
  let error = $state('');
  async function save() {
    busy = true;
    error = '';
    try {
      await api.setCombatVisibility(fighter.id, { hidden, hideStats, notes, armorClass: armorClass!, ...(creature ? { legendaryMax: legendaryMax!, cr } : {}) });
      onClose?.();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo guardar.';
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={fighter.name} subtitle="Ajustes y notas. Los jugadores no ven esta ventana." size="sm" {busy} {onClose}>
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-3">
      <label class="field">CA en este combate<input class="input" type="number" inputmode="numeric" min="1" max="99" bind:value={armorClass} /></label>
      {#if creature}
        <label class="field">Desafío<select class="select" bind:value={cr}><option value="">Sin dato</option>{#each CHALLENGES as value}<option {value}>{value}</option>{/each}</select></label>
        <label class="field col-span-2">Acciones legendarias por ronda<input class="input" type="number" inputmode="numeric" min="0" max="10" bind:value={legendaryMax} /></label>
      {/if}
    </div>
    {#if !creature}<p class="text-ink-soft">La CA vale solo en este combate: la ficha no cambia.</p>{/if}
    <label class="flex items-start gap-2.5"><input class="checkbox" type="checkbox" bind:checked={hidden} /><span>Ocultar a los jugadores<span class="block text-ink-soft">No aparece en su lista de combate.</span></span></label>
    <label class="flex items-start gap-2.5"><input class="checkbox" type="checkbox" bind:checked={hideStats} /><span>Reservar la vida y la CA<span class="block text-ink-soft">Ven solo si está herido, malherido o caído.</span></span></label>
    <label class="field">Notas privadas<textarea class="textarea" rows="4" maxlength="4000" bind:value={notes}></textarea></label>
    {#if error}<p role="alert" class="notice">{error}</p>{/if}
  </div>
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={() => onClose?.()}>Cancelar</button>
    <button type="button" class="btn btn-primary" disabled={busy || !valid} onclick={save}>{busy ? 'Guardando…' : 'Guardar'}</button>
  {/snippet}
</Dialog>
