<script lang="ts">
  import { m } from '$lib/i18n';
  import { fighterName } from '$lib/api/catalogText';
  import { untrack } from 'svelte';
  import { errorText } from '$lib/i18n/errors';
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
      error = errorText(cause, m.encounter.saveFailed);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={fighterName(fighter)} subtitle={m.encounter.settings.subtitle} size="sm" {busy} {onClose}>
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-3">
      <label class="field">{m.encounter.settings.ac}<input class="input" type="number" inputmode="numeric" min="1" max="99" bind:value={armorClass} /></label>
      {#if creature}
        <label class="field">{m.encounter.challenge}<select class="select" bind:value={cr}><option value="">{m.encounter.noData}</option>{#each CHALLENGES as value}<option {value}>{value}</option>{/each}</select></label>
        <label class="field col-span-2">{m.encounter.settings.legendary}<input class="input" type="number" inputmode="numeric" min="0" max="10" bind:value={legendaryMax} /></label>
      {/if}
    </div>
    {#if !creature}<p class="text-ink-soft">{m.encounter.settings.acHint}</p>{/if}
    <label class="flex items-start gap-2.5"><input class="checkbox" type="checkbox" bind:checked={hidden} /><span>{m.encounter.settings.hide}<span class="block text-ink-soft">{m.encounter.settings.hideHint}</span></span></label>
    <label class="flex items-start gap-2.5"><input class="checkbox" type="checkbox" bind:checked={hideStats} /><span>{m.encounter.hideStats}<span class="block text-ink-soft">{m.encounter.settings.statsHint}</span></span></label>
    <label class="field">{m.encounter.settings.notes}<textarea class="textarea" rows="4" maxlength="4000" bind:value={notes}></textarea></label>
    {#if error}<p role="alert" class="notice">{error}</p>{/if}
  </div>
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={() => onClose?.()}>{m.common.cancel}</button>
    <button type="button" class="btn btn-primary" disabled={busy || !valid} onclick={save}>{busy ? m.encounter.saving : m.encounter.save}</button>
  {/snippet}
</Dialog>
