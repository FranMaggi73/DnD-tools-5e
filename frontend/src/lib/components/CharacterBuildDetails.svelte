<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName } from '$lib/api/catalogText';
  import Icon from './Icon.svelte';
  import type { CharacterForm } from '$lib/types';
  import { normalizeBuild, type BuildRef } from '$lib/rules/characterBuilder';
  import { sheetOptions } from '$lib/rules/classes';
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
  <h3 class="group-title mt-5">{m.builder.details.title}</h3>
  <p class="mb-3 text-ink-soft">{m.builder.details.hint}</p>
  {#each sheetOptions(form) as { key, level }}<OptionReference optionKey={key} {level} />{/each}
  <div class="space-y-4 border-t border-ink/20 pt-4">
    <div class="space-y-2">
      <CatalogChoice label={m.builder.details.feat} type="feat" edition={form.build.edition} scope={form.build.scope} bind:value={feat} />
      <button type="button" class="btn" disabled={!feat.name.trim() || form.build.feats.length >= 30} onclick={addFeat}><Icon name="plus" />{m.builder.details.addFeat}</button>
      {#if form.build.feats.length}
        <ul>
          {#each form.build.feats as item, i}
            {const name = $derived(item.key ? catalogName('options', item.name, item.key) : item.name)}
            <li class="flex items-center justify-between gap-2 border-t border-ink/20">
              <span class="font-medium">{name}</span>
              <button type="button" class="btn-icon" aria-label={m.builder.details.removeFeat(name)} onclick={() => { if (form.build) form.build.feats = form.build.feats.filter((_, n) => n !== i); }}><Icon name="close" /></button>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
    <label class="field">{m.builder.details.choices}<textarea aria-label={m.builder.details.choices} class="textarea" rows="3" bind:value={form.build.choices} maxlength="10000" placeholder={m.builder.details.choicesPlaceholder}></textarea></label>
    <div>
      <h3 class="group-title">{m.builder.details.custom}</h3>
      {#each form.build.customFeatures as feature, i}
        <div class="panel mb-3 space-y-2">
          <div class="flex gap-2">
            <input aria-label={m.builder.details.customNameOf(i + 1)} class="input flex-1 min-w-0" bind:value={feature.name} maxlength="100" placeholder={m.builder.details.customName} />
            <button type="button" class="btn-icon" aria-label={m.builder.details.removeCustom(i + 1)} onclick={() => { if (form.build) form.build.customFeatures = form.build.customFeatures.filter((_, n) => n !== i); }}><Icon name="trash" /></button>
          </div>
          <textarea aria-label={m.builder.details.customText(i + 1)} class="textarea w-full" rows="3" bind:value={feature.desc} maxlength="4000" placeholder={m.builder.details.customTextPlaceholder}></textarea>
        </div>
      {/each}
      <button type="button" class="btn" disabled={form.build.customFeatures.length >= 30} onclick={() => { if (form.build) form.build.customFeatures = [...form.build.customFeatures, { name: '', desc: '' }]; }}><Icon name="plus" />{m.builder.details.addCustom}</button>
    </div>
  </div>
{/if}
