<script lang="ts">
  import { api } from '$lib/api/api';
  import { CREATURE_TYPES } from '$lib/rules/creatures';
  import { ownCreatures } from '$lib/stores/creatures.svelte';
  import type { Monster } from '$lib/types';
  import CreatureEditor from './CreatureEditor.svelte';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';
  import Menu from './Menu.svelte';
  import MonsterSheet from './MonsterSheet.svelte';

  let editing = $state.raw<{ creature: Monster | null } | null>(null);
  let shown = $state.raw<Monster | null>(null);
  let error = $state('');
  let busy = $state(false);
  let query = $state('');
  let rows = $derived(query.trim() ? ownCreatures.find(query) : ownCreatures.all);

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await action();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo guardar.';
    } finally {
      busy = false;
    }
  }
  function remove(creature: Monster) {
    if (!confirm(`¿Eliminar ${creature.name}? Las que ya están en un combate o en una plantilla quedan con su vida y su CA, pero sin ficha.`)) return;
    run(() => api.deleteCreature(creature.slug));
  }
</script>

<details class="text-[#ecdcb6]">
  <summary class="flex min-h-11 cursor-pointer items-center gap-2 px-1 font-bold">Tus criaturas ({ownCreatures.all.length})</summary>
  <div class="parchment-sheet mt-1 space-y-4 p-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="min-w-0 flex-1 basis-64">Las que inventás vos. Sirven en todas tus campañas y salen primeras al agregar criaturas.</p>
      <button type="button" class="btn btn-primary" onclick={() => (editing = { creature: null })}><Icon name="plus" />Crear una</button>
    </div>
    {#if error || ownCreatures.error}<p class="notice" role="alert">{error || ownCreatures.error}</p>{/if}
    {#if ownCreatures.all.length > 8 || query}<input type="search" class="input w-full" aria-label="Buscar entre tus criaturas" placeholder="Buscar…" bind:value={query} />{/if}
    <ul>
      {#each rows as creature (creature.slug)}
        <li class="flex items-center gap-1 border-t border-ink/20 py-1">
          <button type="button" class="row-button min-w-0 flex-1" onclick={() => (shown = creature)}>
            <strong class="block break-words">{creature.name}</strong>
            <span class="text-ink-soft">{CREATURE_TYPES[creature.type] || creature.type}{creature.challenge_rating ? `, desafío ${creature.challenge_rating}` : ''}. Vida {creature.hit_points}, CA {creature.armor_class}</span>
          </button>
          <Menu label={`Opciones de ${creature.name}`}>
            <button type="button" disabled={busy} onclick={() => (editing = { creature })}><Icon name="edit" />Cambiar</button>
            <button type="button" disabled={busy} onclick={() => run(() => api.saveCreature({ ...creature, name: `${creature.name.slice(0, 91)} (copia)` }))}><Icon name="copy" />Duplicar</button>
            <button type="button" class="danger" disabled={busy} onclick={() => remove(creature)}><Icon name="trash" />Eliminar</button>
          </Menu>
        </li>
      {:else}<li class="text-ink-soft">{query ? 'Ninguna tiene ese nombre.' : 'Todavía no creaste ninguna.'}</li>{/each}
    </ul>
  </div>
</details>

{#if shown}<Dialog title={shown.name} size="lg" closeOnBackdrop onClose={() => (shown = null)}><MonsterSheet monster={shown} />{#snippet footer()}
  <button type="button" class="btn" onclick={() => { editing = { creature: shown }; shown = null; }}><Icon name="edit" />Cambiar</button>
  <button type="button" class="btn btn-primary" onclick={() => (shown = null)}>Cerrar</button>
{/snippet}</Dialog>{/if}
{#if editing}<CreatureEditor creature={editing.creature} onClose={() => (editing = null)} />{/if}
