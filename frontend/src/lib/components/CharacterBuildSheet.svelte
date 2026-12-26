<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName } from '$lib/api/catalogText';
  import CharacterChoicesChecklist from './CharacterChoicesChecklist.svelte';
  import type { Character } from '$lib/types';
  import { normalizeBuild } from '$lib/rules/characterBuilder';
  import { classLevels, sheetOptions } from '$lib/rules/classes';
  import OptionReference from './OptionReference.svelte';
  interface Props {
    character: Character;
  }

  let { character }: Props = $props();
  let build = $derived(normalizeBuild(character.build));
</script>

{#if build.species.name || build.class.name || build.background.name || build.customFeatures.length || build.tools || build.weapons || build.armor || build.languages || build.lineage || build.choices || build.feats.length}
  {@const origin = [build.species, build.variant, ...classLevels(character).map((entry) => entry.subclass), build.background, ...build.feats].filter((ref) => ref.name).map((ref) => (ref.key ? catalogName('options', ref.name, ref.key) : ref.name))}
  <h3 class="group-title">{m.characters.buildTitle}</h3>
  <dl class="mb-3 space-y-1">
    {#each [[m.characters.origin, origin.join(', ')], [m.characters.lineage, build.lineage], [m.characters.weapons, build.weapons], [m.characters.armor, build.armor], [m.characters.tools, build.tools], [m.characters.languages, build.languages]] as [label, value]}
      {#if value}<div><dt class="inline font-bold">{label}</dt> <dd class="inline">{value}</dd></div>{/if}
    {/each}
  </dl>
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
