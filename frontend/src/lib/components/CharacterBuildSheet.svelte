<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName } from '$lib/api/catalogText';
  import CharacterChoicesChecklist from './CharacterChoicesChecklist.svelte';
  import type { Character } from '$lib/types';
  import { normalizeBuild } from '$lib/rules/characterBuilder';
  import { casters, classLevels, sheetOptions } from '$lib/rules/classes';
  import OptionReference from './OptionReference.svelte';
  import CharacterSpellbook from './CharacterSpellbook.svelte';
  interface Props {
    character: Character;
    /** Puede lanzar hechizos quien maneja la ficha. */
    canCast?: boolean;
  }

  let { character, canCast = false }: Props = $props();
  let build = $derived(normalizeBuild(character.build));
</script>

{#if build.species.name || build.class.name || build.background.name || build.spells.length || build.customFeatures.length || build.tools || build.weapons || build.armor || build.languages || build.lineage || build.choices || build.feats.length}
  {@const origin = [build.species, build.variant, ...classLevels(character).map((entry) => entry.subclass), build.background, ...build.feats].filter((ref) => ref.name).map((ref) => (ref.key ? catalogName('options', ref.name, ref.key) : ref.name))}
  <h3 class="group-title">{m.characters.buildTitle}</h3>
  <dl class="mb-3 space-y-1">
    {#each [[m.characters.origin, origin.join(', ')], [m.characters.lineage, build.lineage], [m.characters.weapons, build.weapons], [m.characters.armor, build.armor], [m.characters.tools, build.tools], [m.characters.languages, build.languages]] as [label, value]}
      {#if value}<div><dt class="inline font-bold">{label}</dt> <dd class="inline">{value}</dd></div>{/if}
    {/each}
  </dl>
  {#if build.spells.length || casters(character).length}
    <details class="fold">
      <summary>{m.characters.spellbook(build.spells.length)}</summary>
      <CharacterSpellbook {build} level={character.level} abilityScores={character.abilityScores} editable={false} caster={canCast ? character : null} />
    </details>
  {/if}
  {#each build.customFeatures as feature}
    <details class="fold">
      <summary>{feature.name || m.characters.customFeature}</summary>
      <p class="whitespace-pre-wrap break-words">{feature.desc}</p>
    </details>
  {/each}
  {#each sheetOptions(character) as { key, level }}<OptionReference optionKey={key} {level} />{/each}
  {#if build.choices}
    <details class="fold">
      <summary>{m.characters.choices}</summary>
      <p class="whitespace-pre-wrap break-words">{build.choices}</p>
    </details>
  {/if}
  <CharacterChoicesChecklist form={character} readonly />
{/if}
