<script lang="ts">
  import { untrack } from 'svelte';
  import { doc, onSnapshot } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { api } from '$lib/api/api';
  import { catalogApi } from '$lib/api/catalog';
  import type { Character } from '$lib/types';
  import Icon from './Icon.svelte';
  import { normalizeBuild } from '$lib/rules/characterBuilder';
  import { resourcePools, resourceSuggestions, type ResourcePool } from '$lib/rules/tablePlay';
  interface Props {
    character: Character;
  }

  let { character }: Props = $props();
  let pools = $state<ResourcePool[]>([]);
  let loading = $state(true);
  let error = $state('');
  let busy = $state(false);
  let editing = $state<ResourcePool | null>(null);
  let suggestions = $state<Omit<ResourcePool, 'id'>[]>([]);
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
        error = cause.message;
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
      error = cause instanceof Error ? cause.message : 'No se pudo guardar.';
    } finally {
      busy = false;
    }
  }
  async function presets() {
    error = '';
    try {
      const build = normalizeBuild(character.build);
      const option = build.class.key ? await catalogApi.getOption(build.class.key) : null;
      suggestions = resourceSuggestions(build, option, character.level);
    } catch {
      error = 'No se pudieron consultar los recursos de la clase.';
    }
  }
  function fresh(pool?: Omit<ResourcePool, 'id'>) {
    editing = {
      id: api.newResourceId(),
      name: pool?.name || '',
      max: pool?.max || 1,
      current: pool?.max || 1,
      recovery: pool?.recovery || 'manual',
    };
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
    <h3 class="group-title mb-0">Recursos</h3>
    <button type="button" class="btn btn-xs" disabled={loading} onclick={() => fresh()}><Icon name="plus" />Agregar</button>
  </div>
  {#if error}<p role="alert" class="notice mt-2">{error}</p>{/if}
  {#if loading}<p class="text-ink-soft" role="status">Cargando recursos…</p>{:else if !pools.length}<p class="mt-1 pb-2 text-ink-soft">Contadores para lo que se gasta y se recupera: espacios de conjuro, usos de un rasgo, flechas.</p>{/if}
  <ul class="mt-1">
    {#each pools as pool}
      <li class="flex items-center gap-1 border-t border-ink/20 py-1.5">
        <button type="button" class="row-button min-w-0 flex-1 px-0" title="Configurar" onclick={() => (editing = { ...pool })}>
          <strong class="block break-words leading-tight">{pool.name}</strong>
          <span class="text-ink-soft">{pool.recovery === 'short' ? 'Vuelve en un descanso corto o largo' : pool.recovery === 'long' ? 'Vuelve en un descanso largo' : 'Se recupera a mano'}</span>
        </button>
        <button type="button" class="btn-icon" aria-label={`Restar ${pool.name}`} disabled={busy || pool.current === 0} onclick={() => mutate({ kind: 'adjust', id: pool.id, delta: -1 })}><Icon name="minus" /></button>
        <span class="min-w-12 text-center whitespace-nowrap"><strong class="text-xl">{pool.current}</strong> de {pool.max}</span>
        <button type="button" class="btn-icon" aria-label={`Sumar ${pool.name}`} disabled={busy || pool.current >= pool.max} onclick={() => mutate({ kind: 'adjust', id: pool.id, delta: 1 })}><Icon name="plus" /></button>
      </li>
    {/each}
  </ul>
  {#if editing}
    <div class="panel my-2 space-y-3 bg-parchment-light">
      <label class="field">Nombre<input class="input" bind:value={editing.name} maxlength="100" /></label>
      <div class="grid grid-cols-2 gap-3">
        <label class="field">Máximo<input class="input" type="number" min="0" max="9999" bind:value={editing.max} /></label>
        <label class="field">Se recupera<select class="select" bind:value={editing.recovery}><option value="manual">A mano</option><option value="short">Descanso corto o largo</option><option value="long">Descanso largo</option></select></label>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn btn-primary" disabled={busy || !editing.name.trim()} onclick={() => {
          if (editing) mutate({ kind: 'save', pool: { ...editing, current: Math.min(editing.current, editing.max) } });
        }}>Guardar</button>
        <button type="button" class="btn" disabled={busy} onclick={() => (editing = null)}>Cancelar</button>
        {#if pools.some((p) => p.id === editing?.id)}<button type="button" class="btn-quiet text-hurt" disabled={busy} onclick={() => {
          if (editing && confirm('¿Quitar este contador?')) mutate({ kind: 'remove', id: editing.id });
        }}>Quitar</button>{/if}
      </div>
    </div>
  {/if}
  <details class="fold">
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <summary onclick={presets}>Sugerencias según la ficha</summary>
    <div class="space-y-2">
      {#if suggestions.length}
        <p class="text-ink-soft">Revisá el máximo y cómo se recupera antes de guardar cada uno.</p>
        <div class="flex flex-wrap gap-2">{#each suggestions as pool}<button type="button" class="btn btn-xs" onclick={() => fresh(pool)}><Icon name="plus" />{pool.name} ({pool.max})</button>{/each}</div>
      {:else}<p class="text-ink-soft">No hay sugerencias. Podés crear contadores propios o cargar los espacios de conjuro en la ficha.</p>{/if}
    </div>
  </details>
</section>
