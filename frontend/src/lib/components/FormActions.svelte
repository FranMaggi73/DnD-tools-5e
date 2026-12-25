<script lang="ts">
  import { m } from '$lib/i18n';
  import { creatureName, translated } from '$lib/api/catalogText';
  import { getCreature } from '$lib/api/creatures';
  import { ACTION_LISTS, type ActionList } from '$lib/rules/creatures';
  import { actionText } from '$lib/rules/monsters';
  import { dice } from '$lib/stores/dice.svelte';
  import type { Character, Monster } from '$lib/types';
  import RollText from './RollText.svelte';
  interface Props { character: Character }

  // Los ataques de la bestia, en lugar de los de las armas.
  let { character }: Props = $props();
  let form = $derived(character.build!.form!);
  let slug = $derived(form.slug);
  let beast = $state.raw<Monster | null>(null);
  let shown = $derived(beast && translated('monsters', beast));
  let name = $derived(creatureName(form.name, form.slug));
  let error = $state('');
  let critical = $state(false);
  $effect(() => {
    const wanted = slug;
    beast = null;
    error = '';
    getCreature(wanted).then((found) => { if (wanted === slug) beast = found; }, () => { if (wanted === slug) error = m.characters.forms.beastFailed; });
  });
  let LISTS = $derived((['actions', 'bonus_actions', 'reactions', 'special_abilities'] as ActionList[]).map((key) => ({ key, label: ACTION_LISTS[key] })));
  let speeds = $derived(Object.entries(form.speed).filter(([, feet]) => feet).map(([key, feet]) => m.characters.forms.movement[key as keyof typeof form.speed](feet)).join(m.characters.forms.separator));
</script>

<section aria-label={m.characters.forms.attacksOf(name)}>
  <h3 class="group-title">{m.characters.forms.inForm(name)}</h3>
  <p>{m.characters.forms.moves(speeds || '—')}{#if shown?.senses}{' '}{m.characters.forms.senses(shown.senses)}{/if}</p>
  {#if error}<p class="notice mt-2" role="alert">{error}</p>
  {:else if !beast || !shown}<p class="text-ink-soft" role="status">{m.characters.forms.beastLoading}</p>
  {:else}
    {#each LISTS as { key, label } (key)}
      {#if shown[key]?.length}
        <h4 class="mt-3 font-bold text-ink-soft">{label}</h4>
        {#each shown[key] || [] as entry, index}
          <article class="border-t border-ink/20 py-2"><strong>{entry.name}</strong><p class="whitespace-pre-line leading-relaxed"><RollText text={actionText(entry)} label={beast[key]?.[index].name} shown={entry.name} author={character.name} {critical} large /></p></article>
        {/each}
      {/if}
    {/each}
    {#if dice.campaignId}<label class="flex min-h-11 items-center gap-2 border-t border-ink/20"><input type="checkbox" class="checkbox" bind:checked={critical} />{m.characters.forms.criticalDamage}</label>{/if}
  {/if}
</section>
