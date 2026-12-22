<script lang="ts">
  import Icon from './Icon.svelte';
  import type { CharacterForm } from '$lib/types';
  import { normalizeBuild, type BuildRef } from '$lib/rules/characterBuilder';
  import CatalogChoice from './CatalogChoice.svelte';
  import OptionReference from './OptionReference.svelte';
  interface Props {
    form: CharacterForm;
  }

  let { form = $bindable() }: Props = $props();
  let feat = $state<BuildRef>({ key: '', name: '' });
  $effect.pre(() => {
    if (!form.build) form.build = normalizeBuild();
  });
  function addFeat() {
    if (!form.build || !feat.name.trim() || form.build.feats.length >= 30) return;
    if (feat.key && form.build.feats.some((f) => f.key === feat.key)) return;
    form.build.feats = [...form.build.feats, { ...feat }];
    feat = { key: '', name: '' };
  }
</script>

{#if form.build}
  <h3 class="group-title mt-5">Dotes y elecciones</h3>
  <p class="mb-3 text-ink-soft">Acá van las reglas de tu nivel. Anotá lo que elegiste: linajes, invocaciones, maestrías, estilos de combate, equipo inicial.</p>
  {#each [form.build.class, form.build.subclass, form.build.species, form.build.variant, form.build.background, ...form.build.feats] as ref}{#if ref.key}<OptionReference optionKey={ref.key} level={form.level} />{/if}{/each}
  <div class="space-y-4 border-t border-ink/20 pt-4">
    <div class="space-y-2">
      <CatalogChoice label="Dote" type="feat" edition={form.build.edition} scope={form.build.scope} bind:value={feat} />
      <button type="button" class="btn" disabled={!feat.name.trim() || form.build.feats.length >= 30} onclick={addFeat}><Icon name="plus" />Agregar dote</button>
      {#if form.build.feats.length}
        <ul>
          {#each form.build.feats as item, i}
            <li class="flex items-center justify-between gap-2 border-t border-ink/20">
              <span class="font-medium">{item.name}</span>
              <button type="button" class="btn-icon" aria-label={`Quitar dote ${item.name}`} onclick={() => { if (form.build) form.build.feats = form.build.feats.filter((_, n) => n !== i); }}><Icon name="close" /></button>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
    <label class="field">Elecciones y notas<textarea aria-label="Elecciones y notas" class="textarea" rows="3" bind:value={form.build.choices} maxlength="10000" placeholder="Ascendencia roja. Magic Initiate: Guidance, Sacred Flame, Cure Wounds…"></textarea></label>
    <div>
      <h3 class="group-title">Rasgos personalizados</h3>
      {#each form.build.customFeatures as feature, i}
        <div class="panel mb-3 space-y-2">
          <div class="flex gap-2">
            <input aria-label={`Nombre del rasgo ${i + 1}`} class="input flex-1 min-w-0" bind:value={feature.name} maxlength="100" placeholder="Nombre del rasgo" />
            <button type="button" class="btn-icon" aria-label={`Quitar rasgo ${i + 1}`} onclick={() => { if (form.build) form.build.customFeatures = form.build.customFeatures.filter((_, n) => n !== i); }}><Icon name="trash" /></button>
          </div>
          <textarea aria-label={`Descripción del rasgo ${i + 1}`} class="textarea w-full" rows="3" bind:value={feature.desc} maxlength="4000" placeholder="Reglas y efectos"></textarea>
        </div>
      {/each}
      <button type="button" class="btn" disabled={form.build.customFeatures.length >= 30} onclick={() => { if (form.build) form.build.customFeatures = [...form.build.customFeatures, { name: '', desc: '' }]; }}><Icon name="plus" />Agregar rasgo</button>
    </div>
  </div>
{/if}
