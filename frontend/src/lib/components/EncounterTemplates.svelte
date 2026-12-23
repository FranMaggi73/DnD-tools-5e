<script lang="ts">
  import { collection, query, where, onSnapshot, doc, deleteDoc } from 'firebase/firestore';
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
      (snapshot) => (rows = snapshot.docs.map((d) => fromDoc<any>(d)).sort((a, b) => a.name.localeCompare(b.name))),
      (cause) => (error = cause.message),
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
      error = cause instanceof Error ? cause.message : 'No se pudo guardar.';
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
      error = cause instanceof Error ? cause.message : 'No se pudo iniciar.';
    } finally {
      busy = false;
    }
  }
  async function remove(id: string) {
    if (!confirm('¿Eliminar esta plantilla?')) return;
    try {
      await deleteDoc(doc(db, 'encounter_templates', id));
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo quitar.';
    }
  }
</script>

<details class="text-[#ecdcb6]">
  <summary class="flex min-h-11 cursor-pointer items-center gap-2 px-1 font-bold">Plantillas de encuentros ({rows.length})</summary>
  <div class="parchment-sheet mt-1 space-y-4 p-4">
    <p>Guardan las criaturas con su vida completa y cómo las preparaste. Los personajes se suman al iniciar. El nombre lo ves solo vos.</p>
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    {#if encounter}
      <div class="flex flex-wrap items-end gap-2">
        <label class="field min-w-48 flex-1">Guardar las criaturas de este encuentro<input class="input" bind:value={name} minlength="3" maxlength="100" placeholder="Nombre de la plantilla" /></label>
        <button type="button" class="btn btn-primary" disabled={busy || name.trim().length < 3 || !enemies.length} onclick={save}>Guardar plantilla</button>
      </div>
    {/if}
    {#if rows.length}
      <label class="flex items-center gap-2.5"><input class="checkbox" type="checkbox" bind:checked={roll} />Tirar la iniciativa de las criaturas al iniciar</label>
      {#if onStart}<label class="flex items-center gap-2.5"><input class="checkbox" type="checkbox" bind:checked={playersRoll} />Pedirle la suya a cada jugador</label>{/if}
      <ul>
        {#each rows as row}
          <li class="flex items-center gap-2 border-t border-ink/20 py-1.5">
            <strong class="min-w-0 flex-1 break-words">{row.name}</strong>
            <button type="button" class="btn-quiet" disabled={busy || !!encounter} onclick={() => start(row.id)}>Iniciar</button>
            <button type="button" class="btn-icon" disabled={busy} aria-label={`Eliminar plantilla ${row.name}`} onclick={() => remove(row.id)}><Icon name="trash" /></button>
          </li>
        {/each}
      </ul>
    {:else}<p class="text-ink-soft">Todavía no guardaste ninguna.</p>{/if}
  </div>
</details>
