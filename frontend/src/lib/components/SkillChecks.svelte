<script lang="ts">
  import { m } from '$lib/i18n';
  import { compareText } from '$lib/i18n/format';
  import type { Character } from '$lib/types';
  import Check from './Check.svelte';
  import { skillLabel, skillTotal } from '$lib/utils/sheetLabels';
  interface Props {
    character: Character;
    canRoll?: boolean;
    only?: 'trained' | 'untrained';
  }

  let { character, canRoll = false, only }: Props = $props();
  const isTrained = (skill: Character['skills'][number]) => skill.proficient || skill.expertise;
  let skills = $derived(
    character.skills
      .filter((skill) => !only || isTrained(skill) === (only === 'trained'))
      .sort((a, b) => compareText(skillLabel(a.name), skillLabel(b.name)))
  );
</script>

<ul>
  {#each skills as skill (skill.name)}
    {@const level = skill.expertise ? m.characters.expertise : skill.proficient ? m.characters.proficiency : ''}
    <li class:trained={!!level} title={level || undefined}>
      <span class="mark" class:full={skill.proficient} class:double={skill.expertise} aria-hidden="true"></span>
      <span class="name">{skillLabel(skill.name)}{#if level}<span class="sr-only">{m.characters.skillLevel(level)}</span>{/if}</span>
      <Check compact what={{ kind: 'skill', key: skill.name }} bonus={skillTotal(character, skill)} author={canRoll ? character.name : null} trained={!!level} />
    </li>
  {/each}
</ul>

<style>
  ul { columns: 2; column-gap: 1.25rem; }
  li { display: flex; align-items: center; gap: 0.5rem; padding-block: 0.1875rem; break-inside: avoid; }
  .name { flex: 1; min-width: 0; line-height: 1.15; overflow-wrap: break-word; }
  .trained .name { font-weight: 700; }
  /* Vacío: sin competencia. Lleno: competencia. Con aro: pericia. */
  .mark { flex-shrink: 0; width: 0.625rem; height: 0.625rem; border: 1.5px solid var(--ink-soft); border-radius: 50%; }
  .full { border-color: var(--ink); background: var(--ink); }
  .double { box-shadow: 0 0 0 2px var(--parchment), 0 0 0 3.5px var(--ink); }
  /* En el celular entran dos columnas si todo se ajusta un poco; en los más angostos, una. */
  @media (min-width: 360px) and (max-width: 479px) {
    ul { column-gap: 0.75rem; }
    li { gap: 0.375rem; font-size: 0.9375rem; }
    .mark { width: 0.5rem; height: 0.5rem; }
  }
  @media (max-width: 359px) { ul { columns: 1; } }
</style>
