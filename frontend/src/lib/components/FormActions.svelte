<script lang="ts">
  import { getCreature } from '$lib/api/creatures';
  import { ACTION_LISTS, SPEEDS, type ActionList } from '$lib/rules/creatures';
  import { dice } from '$lib/stores/dice.svelte';
  import type { Character, Monster } from '$lib/types';
  import RollText from './RollText.svelte';
  interface Props { character: Character }

  // Los ataques de la bestia, en lugar de los de las armas.
  let { character }: Props = $props();
  let form = $derived(character.build!.form!);
  let slug = $derived(form.slug);
  let beast = $state.raw<Monster | null>(null);
  let error = $state('');
  let critical = $state(false);
  $effect(() => {
    const wanted = slug;
    beast = null;
    error = '';
    getCreature(wanted).then((found) => { if (wanted === slug) beast = found; }, () => { if (wanted === slug) error = 'No se pudo cargar la ficha de la bestia. Recargá la página para reintentar.'; });
  });
  const LISTS = (['actions', 'bonus_actions', 'reactions', 'special_abilities'] as ActionList[]).map((key) => ({ key, label: ACTION_LISTS[key] }));
  let speeds = $derived(Object.entries(form.speed).filter(([, feet]) => feet).map(([key, feet]) => `${SPEEDS[key as keyof typeof SPEEDS].toLowerCase()} ${feet} pies`).join(', '));
</script>

<section aria-label={`Ataques de ${form.name}`}>
  <h3 class="group-title">Con forma de {form.name}</h3>
  <p>Se mueve: {speeds || '—'}.{#if beast?.senses}{' '}Sentidos: {beast.senses}.{/if}</p>
  {#if error}<p class="notice mt-2" role="alert">{error}</p>
  {:else if !beast}<p class="text-ink-soft" role="status">Buscando la ficha de la bestia…</p>
  {:else}
    {#each LISTS as { key, label } (key)}
      {#if beast[key]?.length}
        <h4 class="mt-3 font-bold text-ink-soft">{label}</h4>
        {#each beast[key] || [] as entry}
          <article class="border-t border-ink/20 py-2"><strong>{entry.name}</strong><p class="whitespace-pre-line leading-relaxed"><RollText text={entry.desc} label={entry.name} author={character.name} {critical} large /></p></article>
        {/each}
      {/if}
    {/each}
    {#if dice.campaignId}<label class="flex min-h-11 items-center gap-2 border-t border-ink/20"><input type="checkbox" class="checkbox" bind:checked={critical} />Crítico: tirar el doble de dados de daño</label>{/if}
  {/if}
</section>
