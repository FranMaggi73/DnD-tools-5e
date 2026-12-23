<script lang="ts">
  import { catalogApi } from '$lib/api/catalog';
  import { DIFFICULTY_LABELS, rateEncounter } from '$lib/rules/encounters';
  import { challenge } from '$lib/rules/monsters';
  interface Props {
    creatures: { name: string; cr?: string; monsterSlug?: string }[];
    /** Los niveles del grupo que pelea. */
    levels: number[];
  }

  let { creatures, levels }: Props = $props();
  // Las criaturas agregadas antes de esta versión no guardaron su desafío: sale de su ficha del catálogo.
  let found = $state<Record<string, string>>({});
  let pending = $derived([...new Set(creatures.filter((entry) => !challenge(entry.cr) && entry.monsterSlug && !(entry.monsterSlug in found)).map((entry) => entry.monsterSlug!))]);
  $effect(() => {
    for (const slug of pending) catalogApi.getMonster(slug).then((monster) => (found[slug] = challenge(monster.challenge_rating)), () => (found[slug] = ''));
  });
  let rating = $derived(rateEncounter(levels, creatures.map((entry) => ({ name: entry.name, cr: challenge(entry.cr) || found[entry.monsterSlug || ''] || '' }))));
  const number = (value: number) => value.toLocaleString('es-AR');
  const missing = $derived([...new Set(rating.unknown)]);
</script>

{#if levels.length && creatures.length}
  <details class="difficulty">
    <summary>Dificultad: <strong>{rating.xp ? DIFFICULTY_LABELS[rating.difficulty].toLowerCase() : 'sin datos'}</strong>{missing.length ? ', con criaturas sin contar' : ''}</summary>
    <p>Las criaturas suman {number(rating.xp)} de experiencia. Para {levels.length === 1 ? 'este personaje' : `este grupo de ${levels.length}`}, el presupuesto es {number(rating.budget[0])} si es bajo, {number(rating.budget[1])} si es moderado y {number(rating.budget[2])} si es alto.</p>
    {#if rating.xp > rating.budget[2]}<p>Pasa el presupuesto alto por {number(rating.xp - rating.budget[2])}: puede ser mortal.</p>{/if}
    {#if missing.length}<p>Sin desafío cargado: {missing.join(', ')}. Se lo podés poner desde «Ajustes y notas».</p>{/if}
  </details>
{/if}

<style>
  .difficulty summary { cursor: pointer; padding-block: 0.25rem; }
  .difficulty summary:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; border-radius: 0.25rem; }
  .difficulty p { max-width: 42rem; padding-bottom: 0.375rem; }
  @media (max-width: 1023px) { .difficulty summary { padding-block: 0.625rem; } }
</style>
