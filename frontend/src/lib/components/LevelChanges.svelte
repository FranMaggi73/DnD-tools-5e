<script lang="ts">
  import { catalogApi } from '$lib/api/catalog';
  import { featuresBetween, type CharacterOption } from '$lib/rules/characterBuilder';
  import { suggestedPools } from '$lib/rules/classResources';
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
    name: entry.name,
    level: entry.level,
    gained: [entry.key, entry.subclass.key].flatMap((key) => (options[key] ? featuresBetween(options[key], from, entry.level) : [])).filter(({ name }) => !/^Subclass Feature$/i.test(name)).map(({ name }) => name),
  })));
  let pools = $derived.by(() => {
    const previous = suggestedPools(before);
    return suggestedPools(form).flatMap((pool) => {
      const past = previous.find(({ key }) => key === pool.key);
      return past?.max === pool.max && past.name === pool.name ? [] : [`${pool.name}: ${past && past.max !== pool.max ? `${past.max} → ` : ''}${pool.max}`];
    });
  });
  let numbers = $derived([
    ['Vida máxima', before.maxHp, form.maxHp],
    ['Bono de competencia', getProficiencyBonus(before.level), getProficiencyBonus(form.level)],
    ['Objetos sintonizados', attunementLimit(before).limit, attunementLimit(form).limit],
  ].filter(([, from, to]) => from !== to));
</script>

{#if raised.length && form.level > before.level && form.level <= 20}
  <section class="panel space-y-1.5" aria-label="Qué cambia al subir">
    <h3 class="group-title mb-0">Qué cambia al subir</h3>
    {#each features as { name, level, gained }}<p><strong>{name} {level}:</strong> {gained.length ? [...new Set(gained)].join(', ') : 'sin rasgos nuevos'}.</p>{/each}
    <p>{[...numbers.map(([label, from, to]) => `${label}: ${from} → ${to}`), ...pools].join('. ')}{numbers.length || pools.length ? '.' : ''}</p>
    <p class="text-ink-soft">La vida suma el promedio del dado; si lo tirás, corregila en Combate. Los contadores que ya usás suben solos al guardar.</p>
  </section>
{/if}
