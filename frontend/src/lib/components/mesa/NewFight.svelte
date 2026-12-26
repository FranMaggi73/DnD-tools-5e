<script lang="ts">
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import { validateEncounterName } from '$lib/utils/validation';
  import Dialog from '$lib/components/Dialog.svelte';
  import type { Fight } from './fight.svelte';
  let { fight, onClose }: { fight: Fight; onClose: () => void } = $props();

  let name = $state('');
  let touched = $state(false);
  let showName = $state(false);
  let playersRoll = $state(true);
  let busy = $state(false);
  let error = $state('');
  let problem = $derived.by(() => { const result = validateEncounterName(name); return result.valid ? '' : result.error || ''; });
  async function create() {
    touched = true;
    if (problem || busy) return;
    busy = true;
    error = '';
    try {
      const { id } = await api.createEncounter(fight.campaignId, name, showName);
      if (playersRoll) await fight.askInitiative(id);
      onClose();
    } catch (cause) { error = errorText(cause); } finally { busy = false; }
  }
</script>

<Dialog title={m.combat.start} size="sm" {busy} {onClose}>
  {#if error}<p class="notice mb-3" role="alert">{error}</p>{/if}
  <label class="field">{m.combat.create.name}
    <input type="text" data-autofocus bind:value={name} oninput={() => (touched = true)} placeholder={m.combat.create.placeholder} class="input" aria-invalid={!!problem && touched} onkeydown={(event) => { if (event.key === 'Enter') create(); }} />
    {#if problem && touched}<span class="field-error">{problem}</span>{:else}<small>{m.combat.create.hint}</small>{/if}
  </label>
  <label class="mt-4 flex items-start gap-2.5"><input type="checkbox" class="checkbox" bind:checked={showName} /><span>{m.combat.create.show}<span class="block text-ink-soft">{showName ? m.combat.create.shown : m.combat.create.hidden(m.combat.hiddenTitle)}</span></span></label>
  {#if fight.awake.length}<label class="mt-4 flex items-start gap-2.5"><input type="checkbox" class="checkbox" bind:checked={playersRoll} /><span>{m.combat.create.playersRoll}<span class="block text-ink-soft">{playersRoll ? m.combat.create.playersRollOn : m.combat.create.playersRollOff}</span></span></label>{/if}
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={onClose}>{m.common.cancel}</button>
    <button type="button" class="btn btn-primary" onclick={create} disabled={!!problem || busy}>{m.combat.create.submit}</button>
  {/snippet}
</Dialog>
