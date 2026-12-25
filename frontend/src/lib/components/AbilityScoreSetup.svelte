<script lang="ts">
  import { m } from '$lib/i18n';
  import type { CharacterForm, AbilityScores, AbilityKey } from '$lib/types';
  import { abilities, pointCost } from '$lib/rules/characterBuilder';
  import { abilityKey } from '$lib/utils/catalogLabels';
  import { ABILITY_SHORT } from '$lib/utils/sheetLabels';
  import { catalogApi } from '$lib/api/catalog';
  interface Props {
    form: CharacterForm;
  }

  let { form = $bindable() }: Props = $props();
  let method = $state('standard');
  let base = $state(Object.fromEntries(abilities.map((key, i) => [key, [15, 14, 13, 12, 10, 8][i]])) as unknown as AbilityScores);
  let bonus = $state<Record<AbilityKey, number>>({ strength: 0, dexterity: 0, constitution: 0, intelligence: 0, wisdom: 0, charisma: 0 });
  let error = $state('');
  let cost = $derived(pointCost(Object.values(base)));
  function setMethod() {
    error = '';
    base = Object.fromEntries(
      abilities.map((key, i) => [
        key,
        method === 'standard' ? [15, 14, 13, 12, 10, 8][i] : method === 'pointbuy' ? 8 : form.abilityScores[key],
      ]),
    ) as unknown as AbilityScores;
  }
  async function apply() {
    error = '';
    const values = Object.values(base);
    if (
      method === 'standard' &&
      values
        .slice()
        .sort((a, b) => a - b)
        .join(',') !== '8,10,12,13,14,15'
    ) {
      error = m.builder.scores.arrayError;
      return;
    }
    if (method === 'pointbuy' && (cost === null || cost > 27)) {
      error = m.builder.scores.pointBuyError;
      return;
    }
    const bonuses = Object.values(bonus);
    const sorted = bonuses.filter(Boolean).sort().join(',');
    if (form.build?.edition === '2024' && sorted !== '' && sorted !== '1,2' && sorted !== '1,1,1') {
      error = m.builder.scores.backgroundError;
      return;
    }
    if (form.build?.edition === '2024' && form.build.background.key && sorted) {
      try {
        const bg = await catalogApi.getOption(form.build.background.key);
        const allowed =
          bg.features.find((f) => f.type === 'ability_score')?.desc.toLowerCase() ||
          bg.mechanics?.ability
            ?.flatMap((v: any) => (v.choose?.weighted?.from || v.choose?.from || []).map((key: string) => abilityKey[key]))
            .join(' ');
        if (allowed && abilities.some((a) => bonus[a] > 0 && !allowed.includes(a))) {
          error = m.builder.scores.backgroundAbilities;
          return;
        }
      } catch {
        error = m.builder.scores.backgroundFailed;
        return;
      }
    }
    const scores = Object.fromEntries(abilities.map((key) => [key, base[key] + bonus[key]])) as unknown as AbilityScores;
    if (Object.values(scores).some((v) => !Number.isInteger(v) || v < 1 || v > (method === 'manual' ? 30 : 20))) {
      error = m.builder.scores.invalid;
      return;
    }
    form.abilityScores = scores;
  }
</script>

<details class="fold">
  <summary>{m.builder.scores.title}</summary>
  <div class="space-y-3">
    <label class="field">{m.builder.scores.method}<select aria-label={m.builder.scores.methodLabel} class="select" bind:value={method} onchange={setMethod}><option value="standard">{m.builder.scores.standard}</option><option value="pointbuy">{m.builder.scores.pointBuy}</option><option value="manual">{m.builder.scores.manual}</option></select></label>
    <p class="text-ink-soft">{m.builder.scores.hint}</p>
    {#if method === 'pointbuy'}<p class="font-bold">{cost === null ? m.builder.scores.spentInvalid : m.builder.scores.spent(cost)}</p>{/if}
    <div class="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
      {#each abilities as key}
        <div class="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-end gap-2">
          <span class="self-center font-medium">{ABILITY_SHORT[key]}</span>
          <label class="field text-ink-soft">{m.builder.scores.base}<input aria-label={m.builder.scores.baseOf(ABILITY_SHORT[key])} type="number" class="input px-1 text-center" bind:value={base[key]} min={method === 'pointbuy' ? 8 : 1} max={method === 'pointbuy' ? 15 : 30} /></label>
          <label class="field text-ink-soft">{m.builder.scores.increase}<input aria-label={m.builder.scores.increaseOf(ABILITY_SHORT[key])} type="number" class="input px-1 text-center" bind:value={bonus[key]} min="0" max="2" /></label>
        </div>
      {/each}
    </div>
    {#if error}<p role="alert" class="field-error">{error}</p>{/if}
    <button type="button" class="btn" onclick={apply}>{m.builder.scores.apply}</button>
  </div>
</details>
