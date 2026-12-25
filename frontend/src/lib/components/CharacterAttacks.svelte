<script lang="ts">
  import { m } from '$lib/i18n';
  import { itemName } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
  import { compareText } from '$lib/i18n/format';
  import { untrack } from 'svelte';
  import { collection, onSnapshot, query, where } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { fromDoc } from '$lib/api/firestore';
  import type { InventoryItem } from '$lib/api/inventory';
  import { attacksOf, damageRoll, damageText, type Attack, type Damage } from '$lib/rules/attacks';
  import { dice, roll } from '$lib/stores/dice.svelte';
  import type { Character } from '$lib/types';
  import { damageLabel } from '$lib/utils/itemLabels';
  import { ABILITY_NAMES } from '$lib/utils/sheetLabels';
  import Check from './Check.svelte';
  import FormActions from './FormActions.svelte';
  import Icon from './Icon.svelte';
  import TransformDialog from './TransformDialog.svelte';
  interface Props {
    character: Character;
    canRoll?: boolean;
  }

  let { character, canRoll = true }: Props = $props();
  let items = $state<InventoryItem[]>([]);
  let loading = $state(true);
  let error = $state('');
  /** Lo que se suma al daño de ese golpe: furia, ataque furtivo, el dado de un conjuro. */
  let extra = $state('');
  let critical = $state(false);
  let transforming = $state(false);
  let attacks = $derived(attacksOf(character, items));

  // La ficha llega como objeto nuevo en cada cambio: solo se vuelve a escuchar si es otro personaje.
  let id = $derived(character.id);
  $effect(() => {
    const characterId = id;
    untrack(() => { loading = true; error = ''; items = []; });
    return onSnapshot(
      query(collection(db, 'inventory_items'), where('characterId', '==', characterId)),
      (snapshot) => {
        items = snapshot.docs.map((entry) => fromDoc<InventoryItem>(entry)).sort((a, b) => compareText(itemName(a), itemName(b)));
        loading = false;
      },
      () => {
        error = m.characters.attacks.itemsFailed;
        loading = false;
      }
    );
  });

  /** El nombre que se lee. A la mesa va el guardado. */
  let names = $derived(new Map(items.map((item) => [item.id, itemName(item)])));
  const nameOf = (attack: Attack) => names.get(attack.id) || attack.name;
  function preview(damage: Damage) {
    try { return damageRoll(damage, extra, critical); } catch { return damageRoll(damage, '', critical); }
  }
  function hit(attack: Attack, damage: Damage, twoHanded: boolean) {
    error = '';
    try {
      const { formula } = damageRoll(damage, extra, critical);
      if (!formula) return;
      roll(formula, { kind: 'damage', key: attack.name, type: attack.type, twoHanded, critical }, { author: character.name });
      critical = false;
    } catch (cause) {
      error = errorText(cause, m.characters.attacks.rollFailed);
    }
  }
  function about({ ability, trained, range, thrown, ranged, reach }: Attack) {
    const text = m.characters.attacks;
    return [
      trained === false ? text.untrained(ABILITY_NAMES[ability]) : ABILITY_NAMES[ability],
      range && (thrown && !ranged ? text.thrown : text.range)(range.normal, range.max),
      reach && text.reach
    ].filter(Boolean).join(text.separator);
  }
</script>

{#snippet harm(attack: Attack, damage: Damage, twoHanded: boolean)}
  {const total = $derived(preview(damage))}
  {#if canRoll && dice.campaignId && total.formula}
    <button type="button" class={['damage', critical && 'critical']} onclick={() => hit(attack, damage, twoHanded)} aria-label={(twoHanded ? m.characters.attacks.rollTwoHanded : m.characters.attacks.roll)(nameOf(attack), total.formula)}>{total.formula.replace(/([+-])/g, ' $1 ').replace(/-/g, '−')}{#if twoHanded}<small>{` ${m.characters.attacks.twoHanded}`}</small>{/if}</button>
  {:else}<span class="flat"><strong>{total.formula ? damageText(damage) : total.flat}</strong>{#if twoHanded}<small>{` ${m.characters.attacks.twoHanded}`}</small>{/if}</span>{/if}
{/snippet}

{#if character.build?.form}<FormActions {character} />{:else}
<section aria-label={m.characters.attacks.title}>
  <div class="flex items-center justify-between gap-2"><h3 class="group-title">{m.characters.attacks.title}</h3>{#if canRoll}<button type="button" class="btn-quiet mb-1" onclick={() => (transforming = true)}><Icon name="moon" />{m.characters.forms.transform}</button>{/if}</div>
  {#if error}<p class="notice" role="alert">{error}</p>{/if}
  <ul>
    {#each attacks as attack (attack.id)}
      <li>
        <div class="min-w-0">
          <strong class="block break-words leading-tight">{nameOf(attack)}</strong>
          <span class="text-ink-soft">{about(attack)}</span>
        </div>
        <Check what={{ kind: 'attack', key: attack.name }} bonus={attack.toHit} author={canRoll && dice.campaignId ? character.name : null} onRoll={(result) => (critical = result.natural === 20)} />
        <div class="harms">
          {@render harm(attack, attack.damage, false)}
          {#if attack.twoHanded}{@render harm(attack, attack.twoHanded, true)}{/if}
          <span class="text-ink-soft">{damageLabel(attack.type).toLowerCase()}</span>
        </div>
      </li>
    {/each}
  </ul>
  {#if loading}<p class="text-ink-soft" role="status">{m.characters.attacks.loading}</p>
  {:else if attacks.length === 1}<p class="border-t border-ink/20 pt-2 text-ink-soft">{m.characters.attacks.none}</p>{/if}
  {#if canRoll && dice.campaignId}
    <div class="flex flex-wrap items-end gap-x-4 gap-y-2 border-t border-ink/20 pt-2">
      <label class="field min-w-0 flex-1 basis-40">{m.characters.attacks.extra}<input class="input" bind:value={extra} maxlength="30" autocomplete="off" placeholder={m.characters.attacks.extraPlaceholder} /></label>
      <label class="flex min-h-11 items-center gap-2"><input type="checkbox" class="checkbox" bind:checked={critical} />{m.characters.attacks.isCritical}</label>
    </div>
    {#if critical}<p class="mt-1 text-ink-soft" role="status">{m.characters.attacks.criticalNext}</p>{/if}
  {/if}
</section>
{/if}
{#if transforming}<TransformDialog {character} onClose={() => (transforming = false)} />{/if}

<style>
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.375rem 0.75rem; padding-block: 0.5rem; border-top: 1px solid var(--rule); }
  .harms { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 0.375rem 0.5rem; }
  .damage { min-height: 2.25rem; padding: 0.125rem 0.75rem; border: 1px solid var(--rule-strong); border-radius: 0.5rem; background: var(--parchment-light); font-weight: 700; }
  .damage:hover { background: var(--gold); }
  .damage:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .damage.critical { border-color: var(--hurt); box-shadow: inset 0 0 0 1px var(--hurt); }
  small { font-size: inherit; font-weight: 400; }
  .flat { display: inline-flex; align-items: center; gap: 0.25rem; min-height: 2.25rem; }
  @media (max-width: 1023px) { .damage { min-height: 2.75rem; } }
</style>
