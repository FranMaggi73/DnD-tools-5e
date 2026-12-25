<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName, classText } from '$lib/api/catalogText';
  import type { CharacterForm } from '$lib/types';
  import { applyClass, applyExtraClass, subclassCasting, type CharacterOption } from '$lib/rules/characterBuilder';
  import { classLevels, gainsLabel, needsLabel } from '$lib/rules/classes';
  import CatalogChoice from './CatalogChoice.svelte';
  import Icon from './Icon.svelte';
  import OptionReference from './OptionReference.svelte';
  interface Props {
    form: CharacterForm;
  }

  let { form = $bindable() }: Props = $props();
  let build = $derived(form.build!);
  let levels = $derived(classLevels(form));
  let several = $derived(levels.length > 1);

  function chooseClass(option: CharacterOption, index: number) {
    if (!form.build) return;
    if (!index) applyClass(form, option);
    else applyExtraClass(form.build, index - 1, option);
  }
  function chooseSubclass(option: CharacterOption, index: number) {
    if (!form.build) return;
    const target = index ? form.build.extraClasses[index - 1] : form.build;
    target.castingAbility = subclassCasting(option.name, target.castingAbility);
  }
  /** Sumar una clase es subir de nivel en ella; con el personaje al máximo, el nivel sale de la primera. */
  function addClass() {
    if (!form.build) return;
    form.build.extraClasses = [...form.build.extraClasses, { class: { key: '', name: '' }, subclass: { key: '', name: '' }, level: 1, hitDie: 8, castingAbility: 'none' }];
    if (form.level < 20) form.level += 1;
  }
  function removeClass(index: number) {
    if (!form.build) return;
    const removed = form.build.extraClasses[index - 1];
    form.build.spells = form.build.spells.map(({ from, ...spell }) => (from && from !== removed.class.key ? { ...spell, from } : spell));
    form.build.extraClasses = form.build.extraClasses.filter((_, n) => n !== index - 1);
    form.level = Math.max(1, form.level - removed.level);
  }
  /** El total se ajusta solo: nunca pasa de 20 ni deja a otra clase sin niveles. */
  function setLevel(index: number, value: number) {
    if (!form.build || !Number.isInteger(value)) return;
    const others = levels.reduce((sum, entry, n) => (n === index ? sum : sum + entry.level), 0);
    const level = Math.min(Math.max(1, value), 20 - others);
    if (index) form.build.extraClasses[index - 1].level = level;
    form.level = others + level;
  }
  const subclassFrom = (index: number) => (levels[index].edition === '2024' ? 3 : 1);
</script>

{#snippet subclassField(index: number)}
  {const entry = $derived(levels[index])}
  {const current = $derived(index ? build.extraClasses[index - 1].subclass : build.subclass)}
  {#if entry.key && entry.level < subclassFrom(index)}
    <div>
      <p class="font-medium">{m.builder.classes.subclass}</p>
      <p class="text-ink-soft">{several ? m.builder.classes.subclassLaterHere : m.builder.classes.subclassLater}{current.name ? ` ${m.builder.classes.subclassSaved(catalogName('options', current.name, current.key))}` : ''}</p>
    </div>
  {:else if index}
    <CatalogChoice label={entry.name ? m.builder.classes.subclassOf(classText(entry.name)) : m.builder.classes.subclassOfClass} type="subclass" edition={build.edition} scope={build.scope} parentKey={entry.key} bind:value={build.extraClasses[index - 1].subclass} onChoose={(option) => chooseSubclass(option, index)} />
  {:else}
    <CatalogChoice label={m.builder.classes.subclass} type="subclass" edition={build.edition} scope={build.scope} parentKey={entry.key} bind:value={build.subclass} onChoose={(option) => chooseSubclass(option, index)} />
  {/if}
{/snippet}

{#snippet levelField(index: number)}
  <label class="field w-28">{levels[index].name ? m.builder.classes.levelOf(classText(levels[index].name)) : m.builder.classes.levelOfClass}
    <input type="number" inputmode="numeric" min="1" max="19" class="input" value={levels[index].level} onchange={(event) => { setLevel(index, event.currentTarget.valueAsNumber); event.currentTarget.value = String(levels[index].level); }} />
  </label>
{/snippet}

<div class={['space-y-3', several && 'panel']}>
  <div class="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
    <div class="space-y-2">
      <CatalogChoice label={several ? m.builder.classes.first : m.builder.classes.class} type="class" edition={build.edition} scope={build.scope} bind:value={build.class} onChoose={(option) => chooseClass(option, 0)} />
      <p class="text-ink-soft">{several ? m.builder.classes.firstHint : m.builder.classes.hint}</p>
    </div>
    {@render subclassField(0)}
  </div>
  {#if several}{@render levelField(0)}{/if}
</div>

{#each build.extraClasses as extra, i}
  {const id = $derived(levels[i + 1].id)}
  <div class="panel space-y-3">
    <div class="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
      <CatalogChoice label={m.builder.classes.another} type="class" edition={build.edition} scope={build.scope} bind:value={extra.class} onChoose={(option) => chooseClass(option, i + 1)} />
      {@render subclassField(i + 1)}
    </div>
    <div class="flex flex-wrap items-end justify-between gap-3">
      {@render levelField(i + 1)}
      <button type="button" class="btn-quiet" onclick={() => removeClass(i + 1)}><Icon name="trash" />{extra.class.name ? m.builder.classes.remove(classText(extra.class.name)) : m.builder.classes.removeClass}</button>
    </div>
    {#if id && levels[i + 1].edition === '2024'}<p class="text-ink-soft">{levels[0].id ? m.builder.classes.needsBoth(needsLabel(id), needsLabel(levels[0].id), classText(levels[0].name)) : m.builder.classes.needs(needsLabel(id))} {gainsLabel(id) ? m.builder.classes.gives(gainsLabel(id)) : m.builder.classes.givesNothing}</p>{/if}
  </div>
{/each}

<div>
  <button type="button" class="btn" disabled={!build.class.name.trim() || form.level >= 20 && levels[0].level < 2} onclick={addClass}><Icon name="plus" />{m.builder.classes.add}</button>
  {#if !several}<p class="mt-1 text-ink-soft">{m.builder.classes.addHint}</p>{/if}
</div>

{#each levels as entry}{#if entry.key}<OptionReference optionKey={entry.key} level={entry.level} />{/if}{/each}
