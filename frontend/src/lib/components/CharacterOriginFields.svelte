<script lang="ts">
  import { untrack } from 'svelte';
  import { m } from '$lib/i18n';
  import type { CharacterForm } from '$lib/types';
  import { normalizeBuild, type CharacterOption } from '$lib/rules/characterBuilder';
  import CatalogChoice from './CatalogChoice.svelte';
  import CharacterClasses from './CharacterClasses.svelte';
  interface Props {
    form: CharacterForm;
  }

  let { form = $bindable() }: Props = $props();
  $effect.pre(() => {
    if (!form.build) form.build = normalizeBuild();
    // Las fichas viejas guardan la clase solo como texto: se muestra en vez de dejar el campo vacío.
    const build = form.build;
    untrack(() => {
      if (!build.class.name && form.class) build.class.name = form.class;
    });
  });
  function selectSpecies(option: CharacterOption) {
    if (!form.build) return;
    form.build.variant = { key: '', name: '' };
    const speed = option.features.find((f) => f.type === 'SPEED' || f.name === 'Speed')?.desc;
    const feet =
      Number(/(\d+)\s*(feet|ft)/i.exec(speed || '')?.[1]) ||
      Number(typeof option.mechanics?.speed === 'number' ? option.mechanics.speed : option.mechanics?.speed?.walk);
    if (feet > 0 && feet <= 120) form.speed = feet;
  }
</script>

{#if form.build}
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-3">
      <label class="field">{m.builder.origin.rules}<select class="select" bind:value={form.build.edition}><option value="2024">D&D 2024</option><option value="2014">D&D 2014</option><option value="all">{m.builder.origin.allRules}</option></select></label>
      <label class="field">{m.builder.origin.content}<select class="select" aria-label={m.builder.origin.contentLabel} bind:value={form.build.scope}><option value="official">{m.builder.origin.official}</option><option value="third-party">{m.builder.origin.thirdParty}</option><option value="playtest">{m.builder.origin.playtest}</option><option value="homebrew">{m.builder.origin.homebrew}</option><option value="all">{m.builder.origin.all}</option></select></label>
    </div>
    <p class="text-ink-soft">{m.builder.origin.hint}</p>
    <CharacterClasses bind:form />
    <div class="grid grid-cols-1 gap-x-6 gap-y-4 border-t border-ink/20 pt-4 md:grid-cols-2">
      <CatalogChoice label={m.builder.origin.species} type="species" edition={form.build.edition} scope={form.build.scope} bind:value={form.build.species} onChoose={selectSpecies} />
      <CatalogChoice label={m.builder.origin.background} type="background" edition={form.build.edition} scope={form.build.scope} bind:value={form.build.background} />
      {#if form.build.species.key}<CatalogChoice label={m.builder.origin.variant} type="subspecies" edition={form.build.edition} scope={form.build.scope} parentKey={form.build.species.key} bind:value={form.build.variant} />{/if}
      <label class="field gap-2">{m.builder.origin.lineage}<input class="input" bind:value={form.build.lineage} maxlength="200" placeholder={m.builder.origin.lineagePlaceholder} /></label>
    </div>
  </div>
{/if}
