<script lang="ts">
  import { m } from '$lib/i18n';
  import { classText, featureName } from '$lib/api/catalogText';
  import Rich from '$lib/i18n/Rich.svelte';
  import { catalogApi } from '$lib/api/catalog';
  import { featuresBetween, type CharacterOption } from '$lib/rules/characterBuilder';
  import { poolLabel, suggestedPools } from '$lib/rules/classResources';
  import { attunementLimit, classLevels } from '$lib/rules/classes';
  import { getProficiencyBonus, type CharacterForm } from '$lib/types';
  interface Props {
    /** La ficha tal como estaba al abrir el formulario. */
    before: CharacterForm;
    form: CharacterForm;
  }

  let { before, form }: Props = $props();
  let options = $state<Record<string, CharacterOption>>({});
  let old = $derived(classLevels(before));
  let raised = $derived(classLevels(form).map((entry) => ({ entry, from: old.find((previous) => previous.name === entry.name)?.level || 0 })).filter(({ entry, from }) => entry.name && entry.level > from));
  let keys = $derived(raised.flatMap(({ entry }) => [entry.key, entry.subclass.key]).filter(Boolean).join('|'));
  $effect(() => {
    for (const key of keys.split('|').filter((key) => key && !options[key]))
      catalogApi.getOption(key).then((option) => (options[key] = option)).catch(() => { /* Sin catálogo se muestran igual los números. */ });
  });
  let features = $derived(raised.map(({ entry, from }) => ({
    name: classText(entry.name),
    level: entry.level,
    gained: [entry.key, entry.subclass.key].flatMap((key) => (options[key] ? featuresBetween(options[key], from, entry.level).filter(({ name }) => !/^Subclass Feature$/i.test(name)).map(({ name }) => featureName(options[key], name)) : [])),
  })));
  let pools = $derived.by(() => {
    const previous = suggestedPools(before);
    return suggestedPools(form).flatMap((pool) => {
      const past = previous.find(({ key }) => key === pool.key);
      return past?.max === pool.max && past.name === pool.name ? [] : [past && past.max !== pool.max ? m.builder.levelUp.change(poolLabel(pool), past.max, pool.max) : m.builder.levelUp.amount(poolLabel(pool), pool.max)];
    });
  });
  let numbers = $derived(([
    [m.builder.levelUp.maxHp, before.maxHp, form.maxHp],
    [m.builder.levelUp.proficiencyBonus, getProficiencyBonus(before.level), getProficiencyBonus(form.level)],
    [m.builder.levelUp.attunement, attunementLimit(before).limit, attunementLimit(form).limit],
  ] satisfies [string, number, number][]).filter(([, from, to]) => from !== to).map(([label, from, to]) => m.builder.levelUp.change(label, from, to)));
</script>

{#if raised.length && form.level > before.level && form.level <= 20}
  <section class="panel space-y-1.5" aria-label={m.builder.levelUp.title}>
    <h3 class="group-title mb-0">{m.builder.levelUp.title}</h3>
    {#each features as { name, level, gained }}<p><Rich parts={gained.length ? m.builder.levelUp.gained(name, level, [...new Set(gained)].join(m.rules.items.separator)) : m.builder.levelUp.nothing(name, level)} /></p>{/each}
    <p>{[...numbers, ...pools].join(' ')}</p>
    <p class="text-ink-soft">{m.builder.levelUp.hint}</p>
  </section>
{/if}
