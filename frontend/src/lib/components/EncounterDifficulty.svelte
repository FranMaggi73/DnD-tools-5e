<script lang="ts">
  import { m } from '$lib/i18n';
  import { formatNumber } from '$lib/i18n/format';
  import Rich from '$lib/i18n/Rich.svelte';
  import { getCreature } from '$lib/api/creatures';
  import { DIFFICULTY_LABELS, rateEncounter } from '$lib/rules/encounters';
  import { challenge } from '$lib/rules/monsters';
  interface Props {
    creatures: { name: string; cr?: string; monsterSlug?: string }[];
    /** Los niveles del grupo que pelea. */
    levels: number[];
  }

  let { creatures, levels }: Props = $props();
  // Las criaturas agregadas antes de esta versión no guardaron su desafío: sale de su ficha.
  let found = $state<Record<string, string>>({});
  let pending = $derived([...new Set(creatures.filter((entry) => !challenge(entry.cr) && entry.monsterSlug && !(entry.monsterSlug in found)).map((entry) => entry.monsterSlug!))]);
  $effect(() => {
    for (const slug of pending) getCreature(slug).then((monster) => (found[slug] = challenge(monster.challenge_rating)), () => (found[slug] = ''));
  });
  let rating = $derived(rateEncounter(levels, creatures.map((entry) => ({ name: entry.name, cr: challenge(entry.cr) || found[entry.monsterSlug || ''] || '' }))));
  let [low, moderate, high] = $derived(rating.budget.map((value) => formatNumber(value)));
  const missing = $derived([...new Set(rating.unknown)]);
</script>

{#if levels.length && creatures.length}
  <details class="difficulty">
    <summary><Rich parts={m.encounter.difficulty.summary(rating.xp ? DIFFICULTY_LABELS[rating.difficulty].toLowerCase() : m.encounter.difficulty.noData)} />{missing.length ? m.encounter.difficulty.uncounted : ''}</summary>
    <p>{levels.length === 1 ? m.encounter.difficulty.one(formatNumber(rating.xp), low, moderate, high) : m.encounter.difficulty.group(levels.length, formatNumber(rating.xp), low, moderate, high)}</p>
    {#if rating.xp > rating.budget[2]}<p>{m.encounter.difficulty.over(formatNumber(rating.xp - rating.budget[2]))}</p>{/if}
    {#if missing.length}<p>{m.encounter.difficulty.missing(missing.join(m.encounter.list))}</p>{/if}
  </details>
{/if}

<style>
  .difficulty summary { cursor: pointer; padding-block: 0.25rem; }
  .difficulty summary:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; border-radius: 0.25rem; }
  .difficulty p { max-width: 42rem; padding-bottom: 0.375rem; }
  @media (max-width: 1023px) { .difficulty summary { padding-block: 0.625rem; } }
</style>
