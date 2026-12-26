<script lang="ts">
  import { untrack } from 'svelte';
  import { doc, onSnapshot } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import { missingSlots, slotCounts, sourceLabel } from '$lib/rules/spellcasting';
  import { resourcePools, type ResourcePool } from '$lib/rules/tablePlay';
  import type { Character } from '$lib/types';
  interface Props {
    character: Character;
    /** Solo quien maneja la ficha puede leer cuántos quedan; el resto ve los máximos. */
    canCast: boolean;
    /** Tiene conjuros que piden espacios: si no hay ninguno, conviene avisarlo. */
    needed: boolean;
  }

  let { character, canCast, needed }: Props = $props();
  let pools = $state<ResourcePool[]>([]);
  let status = $state<'loading' | 'ready' | 'failed'>('loading');
  let busy = $state(false);
  let error = $state('');
  let counts = $derived(slotCounts(character, pools));
  let missing = $derived(missingSlots(character, pools));

  // La ficha llega como objeto nuevo en cada cambio: solo se vuelve a escuchar si es otro personaje.
  let source = $derived(canCast ? `${character.id}:${character.instanceId || ''}` : '');
  $effect(() => {
    if (!source) return;
    const { id, instanceId = '' } = untrack(() => character);
    pools = [];
    status = 'loading';
    return onSnapshot(
      doc(db, 'character_resources', id),
      (snapshot) => {
        const data = snapshot.data();
        pools = data?.instanceId === instanceId ? resourcePools(data.poolsJson) : [];
        status = 'ready';
      },
      () => (status = 'failed')
    );
  });
  async function addCounters() {
    if (busy) return;
    busy = true;
    error = '';
    try { await api.changeResource(character.id, { kind: 'add', pools: missing.map((pool) => ({ ...pool, id: api.newResourceId() })) }); }
    catch (cause) { error = errorText(cause, m.activity.counters.saveFailed); }
    finally { busy = false; }
  }
</script>

{#if canCast && status === 'loading'}<p role="status" class="text-ink-soft">{m.builder.cast.loadingSlots}</p>
{:else if counts.length}
  <div>
    <h4 class="group-title">{canCast && status === 'ready' ? m.characters.spells.slots : m.builder.spells.maxSlots}</h4>
    <ul class="slots">
      {#each counts as { kind, level, left, max }}
        <li class:spent={left === 0}>
          <span>{kind === 'slot' ? m.builder.spells.level(level) : sourceLabel({ kind, level })}</span>
          <span>{#if canCast && status === 'ready'}<strong>{left ?? '—'}</strong> {m.activity.counters.ofMax(max)}{:else}<strong>{max}</strong>{/if}</span>
        </li>
      {/each}
    </ul>
    {#if canCast && status === 'ready' && missing.length}
      <p class="mt-2">{missing.length < counts.length ? m.builder.cast.missingSome : m.builder.cast.missingAll} <button type="button" class="btn btn-xs mt-1" disabled={busy} onclick={addCounters}>{m.builder.cast.addCounters}</button></p>
    {/if}
  </div>
{:else if needed}<p class="text-ink-soft">{m.builder.spells.noSlots}</p>{/if}
{#if status === 'failed' || error}<p class="notice" role="alert">{error || m.builder.cast.slotsFailed}</p>{/if}

<style>
  .slots { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .slots li { display: flex; flex-direction: column; min-width: 5rem; padding: 0.375rem 0.75rem; border: 1px solid var(--rule); border-radius: 0.5rem; line-height: 1.25; }
  .slots li > :first-child, .spent { color: var(--ink-soft); }
  .slots strong { font-size: 1.375rem; line-height: 1.2; }
</style>
