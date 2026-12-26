<script lang="ts">
  import { m } from '$lib/i18n';
  import { getCreature } from '$lib/api/creatures';
  import { translated } from '$lib/api/catalogText';
  import RollText from '$lib/components/RollText.svelte';
  import { ACTION_LISTS, type ActionList } from '$lib/rules/creatures';
  import { creatureAction, type MapAction } from '$lib/rules/mapActions';
  import { actionText } from '$lib/rules/monsters';
  import type { Monster } from '$lib/types';
  let { slug, author, secret, onAim }: { slug: string; author: string; secret: boolean; onAim: (action: MapAction) => void } = $props();

  // Lo que puede hacer una criatura en su turno. Lo que la app entiende se apunta; lo demás se lee.
  let monster = $state.raw<Monster | null>(null);
  let failed = $state(false);
  $effect(() => {
    const wanted = slug;
    monster = null;
    failed = false;
    getCreature(wanted).then((found) => { if (wanted === slug) monster = found; }, () => { if (wanted === slug) failed = true; });
  });
  const LISTS: ActionList[] = ['actions', 'bonus_actions', 'legendary_actions', 'reactions'];
  let shown = $derived(monster && translated('monsters', monster));
  let sections = $derived(!monster || !shown ? [] : LISTS.flatMap((key) => {
    const rows = (shown![key] ?? []).map((entry, index) => { const original = monster![key]?.[index] ?? entry; return { entry, original, action: creatureAction(original, entry.name) }; });
    return rows.length ? [{ key, rows }] : [];
  }));
</script>

{#if failed}<p class="text-ink-soft">{m.table.noSheet}</p>
{:else if !monster}<p role="status">{m.common.loading}…</p>
{:else}
  {#each sections as { key, rows } (key)}
    {#if key !== 'actions'}<h3 class="group-title mb-0 mt-2">{ACTION_LISTS[key]}</h3>{/if}
    <ul>
      {#each rows as { entry, original, action }, index (index)}
        <li>
          <details><summary>{entry.name}</summary><p class="whitespace-pre-line"><RollText text={actionText(entry)} label={original.name} shown={entry.name} {author} {secret} large /></p></details>
          {#if action}<button type="button" class="btn" aria-label={m.table.useOf(entry.name)} onclick={() => onAim(action)}>{m.table.use}</button>{/if}
        </li>
      {/each}
    </ul>
  {/each}
{/if}

<style>
  li { display: flex; align-items: flex-start; gap: 0.5rem; padding-block: 0.25rem; border-top: 1px solid var(--rule); }
  details { flex: 1; min-width: 0; }
  summary { padding-block: 0.6rem; font-weight: 700; cursor: pointer; overflow-wrap: anywhere; }
  details p { padding-bottom: 0.5rem; }
</style>
