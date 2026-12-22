<script lang="ts">
  import type { Character } from '$lib/types';
  import AbilityChecks from './AbilityChecks.svelte';
  import Check from './Check.svelte';
  import SkillChecks from './SkillChecks.svelte';
  import { initiativeTotal } from '$lib/utils/sheetLabels';
  interface Props {
    character: Character;
  }

  let { character }: Props = $props();
  let hasTrained = $derived(character.skills.some((skill) => skill.proficient));
</script>

<div class="space-y-3">
  <p class="flex items-center justify-between gap-2 font-bold">Iniciativa <Check label="Iniciativa" bonus={initiativeTotal(character)} author={character.name} /></p>
  <AbilityChecks {character} canRoll />
  <!-- A la vista, las habilidades en las que es competente: son las que más se tiran. -->
  {#if hasTrained}
    <div>
      <h4 class="group-title">Habilidades con competencia</h4>
      <SkillChecks {character} canRoll only="trained" />
    </div>
  {/if}
  <details class="fold">
    <summary>{hasTrained ? 'Otras habilidades' : 'Habilidades'}</summary>
    <SkillChecks {character} canRoll only="untrained" />
  </details>
</div>
