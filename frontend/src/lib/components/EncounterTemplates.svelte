<script lang="ts">
  import { m } from '$lib/i18n';
  import { collection, query, where, onSnapshot, doc, deleteDoc } from 'firebase/firestore';
  import { errorText } from '$lib/i18n/errors';
  import { compareText } from '$lib/i18n/format';
  import { db } from '$lib/firebase';
  import { fromDoc } from '$lib/api/firestore';
  import { api } from '$lib/api/api';
  import Icon from './Icon.svelte';
  import type { Combatant, Encounter } from '$lib/types';
  interface Props {
    campaignId: string;
    encounter?: Encounter | null;
    combatants?: Combatant[];
    /** Recién empezado el combate, para pedirle la iniciativa a cada jugador. */
    onStart?: (encounterId: string) => Promise<void>;
  }

  let { campaignId, encounter = null, combatants = [], onStart }: Props = $props();
  let playersRoll = $state(true);
  let rows = $state<any[]>([]);
  let name = $state('');
  let roll = $state(false);
  let error = $state('');
  let busy = $state(false);
  $effect(() =>
    onSnapshot(
      query(collection(db, 'encounter_templates'), where('campaignId', '==', campaignId)),
      (snapshot) => (rows = snapshot.docs.map((d) => fromDoc<any>(d)).sort((a, b) => compareText(a.name, b.name))),
      (cause) => (error = errorText(cause)),
    ),
  );
  // Las invocaciones son de un personaje: no forman parte del encuentro que se guarda.
  let enemies = $derived(combatants.filter((c) => c.type === 'creature' && !c.allyId));
  async function save() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await api.saveEncounterTemplate(
        campaignId,
        name,
        enemies.map((c) => ({ ...c, initiativeBonus: c.initiativeBonus || 0 })),
      );
      name = '';
    } catch (cause) {
      error = errorText(cause, m.encounter.saveFailed);
    } finally {
      busy = false;
    }
  }
  async function start(id: string) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      const started = await api.startEncounterTemplate(id, roll);
      if (playersRoll) await onStart?.(started.id);
    } catch (cause) {
      error = errorText(cause, m.encounter.templates.startFailed);
    } finally {
      busy = false;
    }
  }
  async function remove(id: string) {
    if (!confirm(m.encounter.templates.confirmDelete)) return;
    try {
      await deleteDoc(doc(db, 'encounter_templates', id));
    } catch (cause) {
      error = errorText(cause, m.encounter.templates.deleteFailed);
    }
  }
</script>

<details class="text-[#ecdcb6]">
  <summary class="flex min-h-11 cursor-pointer items-center gap-2 px-1 font-bold">{m.encounter.templates.title(rows.length)}</summary>
  <div class="parchment-sheet mt-1 space-y-4 p-4">
    <p>{m.encounter.templates.intro}</p>
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    {#if encounter}
      <div class="flex flex-wrap items-end gap-2">
        <label class="field min-w-48 flex-1">{m.encounter.templates.saveCurrent}<input class="input" bind:value={name} minlength="3" maxlength="100" placeholder={m.encounter.templates.placeholder} /></label>
        <button type="button" class="btn btn-primary" disabled={busy || name.trim().length < 3 || !enemies.length} onclick={save}>{m.encounter.templates.save}</button>
      </div>
    {/if}
    {#if rows.length}
      <label class="flex items-center gap-2.5"><input class="checkbox" type="checkbox" bind:checked={roll} />{m.encounter.templates.rollCreatures}</label>
      {#if onStart}<label class="flex items-center gap-2.5"><input class="checkbox" type="checkbox" bind:checked={playersRoll} />{m.encounter.templates.askPlayers}</label>{/if}
      <ul>
        {#each rows as row}
          <li class="flex items-center gap-2 border-t border-ink/20 py-1.5">
            <strong class="min-w-0 flex-1 break-words">{row.name}</strong>
            <button type="button" class="btn-quiet" disabled={busy || !!encounter} onclick={() => start(row.id)}>{m.encounter.templates.start}</button>
            <button type="button" class="btn-icon" disabled={busy} aria-label={m.encounter.templates.delete(row.name)} onclick={() => remove(row.id)}><Icon name="trash" /></button>
          </li>
        {/each}
      </ul>
    {:else}<p class="text-ink-soft">{m.encounter.templates.empty}</p>{/if}
  </div>
</details>
