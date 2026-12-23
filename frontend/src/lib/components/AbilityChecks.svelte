<script lang="ts">
  import type { Character } from '$lib/types';
  import { scoresOf } from '$lib/rules/forms';
  import Check from './Check.svelte';
  import { ABILITY_KEYS, ABILITY_NAMES, abilityTotal, saveTotal } from '$lib/utils/sheetLabels';
  interface Props {
    character: Character;
    /** Solo tira quien maneja el personaje; para el resto la ficha es de lectura. */
    canRoll?: boolean;
  }

  let { character, canRoll = false }: Props = $props();
  let scores = $derived(scoresOf(character));
  let author = $derived(canRoll ? character.name : null);
</script>

<table>
  <thead>
    <tr><th scope="col"><span class="sr-only">Característica</span></th><th scope="col">Valor</th><th scope="col">Prueba</th><th scope="col">Salvación</th></tr>
  </thead>
  <tbody>
    {#each ABILITY_KEYS as key}
      {@const trained = character.savingThrows[key]}
      <tr>
        <th scope="row">{ABILITY_NAMES[key]}</th>
        <td class="score">{scores[key]}</td>
        <td><Check label={ABILITY_NAMES[key]} bonus={abilityTotal(character, key)} {author} /></td>
        <td title={trained ? 'Con competencia' : undefined}><Check label={`Salvación de ${ABILITY_NAMES[key]}`} bonus={saveTotal(character, key)} {author} {trained} />{#if trained}<span class="sr-only">Con competencia</span>{/if}</td>
      </tr>
    {/each}
  </tbody>
</table>

<style>
  table { width: 100%; border-collapse: collapse; }
  th { font-weight: 500; text-align: left; }
  thead th { padding-bottom: 0.25rem; color: var(--ink-soft); font-size: 0.9375rem; }
  :is(td, thead th:not(:first-child)) { width: 4.25rem; text-align: center; }
  tbody :is(td, th) { padding-block: 0.25rem; border-top: 1px solid var(--rule); }
  .score { color: var(--ink-soft); }
  @media (max-width: 359px) {
    thead th { font-size: 0.875rem; }
    :is(td, thead th:not(:first-child)) { width: 3.625rem; }
  }
</style>
