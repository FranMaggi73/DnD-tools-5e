<script lang="ts">
  import type { Character } from '$lib/types';
  import { formatModifier } from '$lib/types';
  import { rollCheck } from '$lib/stores/dice.svelte';
  import { ABILITY_KEYS, ABILITY_NAMES, ABILITY_SHORT, abilityTotal, initiativeTotal, saveTotal, skillLabel, skillTotal } from '$lib/utils/sheetLabels';
  interface Props {
    character: Character;
  }

  let { character }: Props = $props();
  let skills = $derived(
    [...character.skills].sort((a, b) => skillLabel(a.name).localeCompare(skillLabel(b.name), 'es'))
  );
  // A la vista, las habilidades en las que es competente: son las que más se tiran.
  let trained = $derived(skills.filter((skill) => skill.proficient));
  let untrained = $derived(skills.filter((skill) => !skill.proficient));
</script>

{#snippet option(label: string, short: string, bonus: number, strong = false)}
  <button
    type="button"
    class="roll-option {strong ? 'roll-strong' : ''}"
    aria-label={`Tirar ${label} (${formatModifier(bonus)})`}
    onclick={() => rollCheck(label, bonus, { author: character.name })}
  >
    <span class="min-w-0 break-words text-left">{short}</span><strong>{formatModifier(bonus)}</strong>
  </button>
{/snippet}

<div class="space-y-3 text-sm">
  <div class="grid grid-cols-1">{@render option('Iniciativa', 'Iniciativa', initiativeTotal(character))}</div>
  <div>
    <h4 class="text-xs font-semibold mb-1">Salvaciones</h4>
    <div class="grid grid-cols-3 gap-1.5">
      {#each ABILITY_KEYS as key}{@render option(`Salvación de ${ABILITY_NAMES[key]}`, ABILITY_SHORT[key], saveTotal(character, key), character.savingThrows[key])}{/each}
    </div>
  </div>
  {#if trained.length}<div>
      <h4 class="text-xs font-semibold mb-1">Habilidades con competencia</h4>
      <div class="grid grid-cols-2 gap-1.5">
        {#each trained as skill}{@render option(skillLabel(skill.name), skillLabel(skill.name), skillTotal(character, skill), true)}{/each}
      </div>
    </div>{/if}
  <details>
    <summary class="cursor-pointer text-xs font-semibold py-1">Otras habilidades y características</summary>
    <div class="grid grid-cols-3 gap-1.5 my-1.5">
      {#each ABILITY_KEYS as key}{@render option(ABILITY_NAMES[key], ABILITY_SHORT[key], abilityTotal(character, key))}{/each}
    </div>
    <div class="grid grid-cols-2 gap-1.5">
      {#each untrained as skill}{@render option(skillLabel(skill.name), skillLabel(skill.name), skillTotal(character, skill))}{/each}
    </div>
  </details>
</div>

<style>
  .roll-option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.375rem;
    min-height: 2.5rem;
    width: 100%;
    padding: 0.375rem 0.625rem;
    border: 1px solid #8b451366;
    border-radius: 0.5rem;
    background: #fff4dc80;
    line-height: 1.15;
  }
  .roll-strong { border-color: #228b22; background: #228b2226; }
  .roll-option:hover { background: #daa52059; }
  .roll-option:focus-visible { outline: 2px solid #654321; outline-offset: 1px; }
</style>
