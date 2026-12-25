<script lang="ts">
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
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
      error = errorText(cause, m.library.saveFailed);
    } finally {
      busy = false;
    }
  }
  function remove(creature: Monster) {
    if (!confirm(m.library.own.confirmDelete(creature.name))) return;
    run(() => api.deleteCreature(creature.slug));
  }
</script>

<details class="text-[#ecdcb6]">
  <summary class="flex min-h-11 cursor-pointer items-center gap-2 px-1 font-bold">{m.library.own.title(ownCreatures.all.length)}</summary>
  <div class="parchment-sheet mt-1 space-y-4 p-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="min-w-0 flex-1 basis-64">{m.library.own.intro}</p>
      <button type="button" class="btn btn-primary" onclick={() => (editing = { creature: null })}><Icon name="plus" />{m.library.own.create}</button>
    </div>
    {#if error || ownCreatures.error}<p class="notice" role="alert">{error || ownCreatures.error}</p>{/if}
    {#if ownCreatures.all.length > 8 || query}<input type="search" class="input w-full" aria-label={m.library.own.search} placeholder={m.library.own.searchPlaceholder} bind:value={query} />{/if}
    <ul>
      {#each rows as creature (creature.slug)}
        <li class="flex items-center gap-1 border-t border-ink/20 py-1">
          <button type="button" class="row-button min-w-0 flex-1" onclick={() => (shown = creature)}>
            <strong class="block break-words">{creature.name}</strong>
            <span class="text-ink-soft">{creature.challenge_rating ? m.library.own.challenge(CREATURE_TYPES[creature.type] || creature.type, creature.challenge_rating) : CREATURE_TYPES[creature.type] || creature.type}{m.library.sentence}{m.library.own.numbers(creature.hit_points, creature.armor_class)}</span>
          </button>
          <Menu label={m.library.own.options(creature.name)}>
            <button type="button" disabled={busy} onclick={() => (editing = { creature })}><Icon name="edit" />{m.library.edit}</button>
            <button type="button" disabled={busy} onclick={() => run(() => api.saveCreature({ ...creature, name: m.library.own.copyName(creature.name.slice(0, 91)) }))}><Icon name="copy" />{m.library.own.duplicate}</button>
            <button type="button" class="danger" disabled={busy} onclick={() => remove(creature)}><Icon name="trash" />{m.library.own.delete}</button>
          </Menu>
        </li>
      {:else}<li class="text-ink-soft">{query ? m.library.own.noneFound : m.library.own.empty}</li>{/each}
    </ul>
  </div>
</details>

{#if shown}<Dialog title={shown.name} size="lg" closeOnBackdrop onClose={() => (shown = null)}><MonsterSheet monster={shown} />{#snippet footer()}
  <button type="button" class="btn" onclick={() => { editing = { creature: shown }; shown = null; }}><Icon name="edit" />{m.library.edit}</button>
  <button type="button" class="btn btn-primary" onclick={() => (shown = null)}>{m.common.close}</button>
{/snippet}</Dialog>{/if}
{#if editing}<CreatureEditor creature={editing.creature} onClose={() => (editing = null)} />{/if}
