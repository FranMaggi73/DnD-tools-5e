<script lang="ts">
  import { untrack } from 'svelte';
  import { doc, onSnapshot } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import type { Character } from '$lib/types';
  import Icon from './Icon.svelte';
  import { matchesPool, poolLabel, renamedPool, suggestedPools, toPool, type SuggestedPool } from '$lib/rules/classResources';
  import { resourcePools, type ResourcePool } from '$lib/rules/tablePlay';
  interface Props {
    character: Character;
  }

  let { character }: Props = $props();
  let pools = $state<ResourcePool[]>([]);
  let loading = $state(true);
  let error = $state('');
  let busy = $state(false);
  let editing = $state<ResourcePool | null>(null);
  /** Lo que dice el campo del nombre. El guardado puede ser otro y no cambia mientras nadie lo edite. */
  let typedName = $state('');
  let suggestions = $derived(suggestedPools(character).filter((entry) => !pools.some((pool) => matchesPool(pool, entry))));
  function listen() {
    pools = [];
    loading = true;
    return onSnapshot(
      doc(db, 'character_resources', character.id),
      (snapshot) => {
        loading = false;
        const data = snapshot.data();
        pools = data?.instanceId === (character.instanceId || '') ? resourcePools(data.poolsJson) : [];
      },
      (cause) => {
        loading = false;
        error = errorText(cause, m.activity.counters.loadFailed);
      },
    );
  }
  async function mutate(change: Parameters<typeof api.changeResource>[1]) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await api.changeResource(character.id, change);
      editing = null;
    } catch (cause) {
      error = errorText(cause, m.activity.counters.saveFailed);
    } finally {
      busy = false;
    }
  }
  function edit(pool: ResourcePool) {
    editing = pool;
    typedName = poolLabel(pool);
  }
  function save() {
    if (!editing) return;
    mutate({ kind: 'save', pool: { ...renamedPool(editing, typedName), current: Math.min(editing.current, editing.max) } });
  }
  function fresh(pool?: SuggestedPool) {
    edit(pool ? toPool(pool, api.newResourceId()) : { id: api.newResourceId(), name: '', max: 1, current: 1, recovery: 'manual' });
  }
  function setRecovery(value: string) {
    if (!editing) return;
    const { short, ...pool } = editing;
    editing = value === 'one' ? { ...pool, recovery: 'long', short: short || 1 } : { ...pool, recovery: value as ResourcePool['recovery'] };
  }
  function recoveryText(pool: ResourcePool) {
    const { back } = m.activity.counters;
    return pool.recovery === 'long' && pool.short ? back.some(pool.short) : back[pool.recovery];
  }
  // La ficha llega como objeto nuevo en cada cambio: solo se vuelve a escuchar si es otro personaje.
  let characterKey = $derived(`${character.id}:${character.instanceId || character.createdAt}`);
  $effect(() => {
    characterKey;
    return untrack(listen);
  });
</script>

<section>
  <div class="flex items-center justify-between gap-2">
    <h3 class="group-title mb-0">{m.activity.counters.title}</h3>
    <button type="button" class="btn btn-xs" disabled={loading} onclick={() => fresh()}><Icon name="plus" />{m.activity.counters.add}</button>
  </div>
  {#if error}<p role="alert" class="notice mt-2">{error}</p>{/if}
  {#if loading}<p class="text-ink-soft" role="status">{m.activity.counters.loading}</p>{:else if !pools.length}<p class="mt-1 pb-2 text-ink-soft">{m.activity.counters.empty}</p>{/if}
  <ul class="mt-1">
    {#each pools as pool}
      <li class="flex items-center gap-1 border-t border-ink/20 py-1.5">
        <button type="button" class="row-button min-w-0 flex-1 px-0" title={m.activity.counters.setUp} onclick={() => edit({ ...pool })}>
          <strong class="block break-words leading-tight">{poolLabel(pool)}</strong>
          <span class="text-ink-soft">{recoveryText(pool)}</span>
        </button>
        <button type="button" class="btn-icon" aria-label={m.activity.counters.subtract(poolLabel(pool))} disabled={busy || pool.current === 0} onclick={() => mutate({ kind: 'adjust', id: pool.id, delta: -1 })}><Icon name="minus" /></button>
        <span class="min-w-12 text-center whitespace-nowrap"><strong class="text-xl">{pool.current}</strong> {m.activity.counters.ofMax(pool.max)}</span>
        <button type="button" class="btn-icon" aria-label={m.activity.counters.increase(poolLabel(pool))} disabled={busy || pool.current >= pool.max} onclick={() => mutate({ kind: 'adjust', id: pool.id, delta: 1 })}><Icon name="plus" /></button>
      </li>
    {/each}
  </ul>
  {#if editing}
    <div class="panel my-2 space-y-3 bg-parchment-light">
      <label class="field">{m.activity.counters.name}<input class="input" bind:value={typedName} maxlength="100" /></label>
      <div class="grid min-[400px]:grid-cols-2 gap-3">
        <label class="field">{m.activity.counters.max}<input class="input" type="number" min="0" max="9999" bind:value={editing.max} /></label>
        <label class="field">{m.activity.counters.recovery}<select class="select" value={editing.recovery === 'long' && editing.short ? 'one' : editing.recovery} onchange={(event) => setRecovery(event.currentTarget.value)}>{#each ['manual', 'short', 'one', 'long'] as const as value}<option {value}>{m.activity.counters.recoveries[value]}</option>{/each}</select></label>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn btn-primary" disabled={busy || !typedName.trim()} onclick={save}>{m.activity.counters.save}</button>
        <button type="button" class="btn" disabled={busy} onclick={() => (editing = null)}>{m.common.cancel}</button>
        {#if pools.some((p) => p.id === editing?.id)}<button type="button" class="btn-quiet text-hurt" disabled={busy} onclick={() => {
          if (editing && confirm(m.activity.counters.confirmRemove)) mutate({ kind: 'remove', id: editing.id });
        }}>{m.activity.counters.remove}</button>{/if}
      </div>
    </div>
  {/if}
  <details class="fold">
    <summary>{suggestions.length ? m.activity.counters.suggestionsCount(suggestions.length) : m.activity.counters.suggestions}</summary>
    <div class="space-y-2">
      {#if suggestions.length}
        <p class="text-ink-soft">{m.activity.counters.suggestionsHint}</p>
        <button type="button" class="btn btn-primary btn-xs" disabled={busy} onclick={() => mutate({ kind: 'add', pools: suggestions.map((entry) => toPool(entry, api.newResourceId())) })}>{m.activity.counters.addAll}</button>
        <div class="flex flex-wrap gap-2">{#each suggestions as pool}<button type="button" class="btn btn-xs h-auto max-w-full whitespace-normal text-left" onclick={() => fresh(pool)}><Icon name="plus" />{m.activity.counters.suggestion(poolLabel(pool), pool.max)}</button>{/each}</div>
      {:else}<p class="text-ink-soft">{m.activity.counters.allAdded}</p>{/if}
    </div>
  </details>
</section>
