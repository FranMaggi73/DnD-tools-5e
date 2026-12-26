<script lang="ts">
  import { m } from '$lib/i18n';
  import { itemName } from '$lib/api/catalogText';
  import { compareText } from '$lib/i18n/format';
  import { untrack } from 'svelte';
  import { collection, onSnapshot, query, where } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { fromDoc } from '$lib/api/firestore';
  import type { InventoryItem } from '$lib/api/inventory';
  import { attacksOf, type Attack } from '$lib/rules/attacks';
  import { dice } from '$lib/stores/dice.svelte';
  import type { Character } from '$lib/types';
  import { damageLabel } from '$lib/utils/itemLabels';
  import { ABILITY_NAMES } from '$lib/utils/sheetLabels';
  import Check from './Check.svelte';
  import DamageButton, { type Strike } from './DamageButton.svelte';
  import FormActions from './FormActions.svelte';
  import Icon from './Icon.svelte';
  import StrikeFields from './StrikeFields.svelte';
  import TransformDialog from './TransformDialog.svelte';
  interface Props {
    character: Character;
    canRoll?: boolean;
  }

  let { character, canRoll = true }: Props = $props();
  let items = $state<InventoryItem[]>([]);
  let loading = $state(true);
  let error = $state('');
  let strike = $state<Strike>({ extra: '', critical: false, error: '' });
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
  function about({ ability, trained, range, thrown, ranged, reach }: Attack) {
    const text = m.characters.attacks;
    return [
      trained === false ? text.untrained(ABILITY_NAMES[ability]) : ABILITY_NAMES[ability],
      range && (thrown && !ranged ? text.thrown : text.range)(range.normal, range.max),
      reach && text.reach
    ].filter(Boolean).join(text.separator);
  }
</script>

{#if character.build?.form}<FormActions {character} />{:else}
<section aria-label={m.characters.attacks.title}>
  <div class="flex items-center justify-between gap-2"><h3 class="group-title">{m.characters.attacks.title}</h3>{#if canRoll}<button type="button" class="btn-quiet mb-1" onclick={() => (transforming = true)}><Icon name="moon" />{m.characters.forms.transform}</button>{/if}</div>
  {#if error || strike.error}<p class="notice" role="alert">{error || strike.error}</p>{/if}
  <ul>
    {#each attacks as attack (attack.id)}
      <li>
        <div class="min-w-0">
          <strong class="block break-words leading-tight">{nameOf(attack)}</strong>
          <span class="text-ink-soft">{about(attack)}</span>
        </div>
        <Check what={{ kind: 'attack', key: attack.name }} bonus={attack.toHit} author={canRoll && dice.campaignId ? character.name : null} onRoll={(result) => (strike.critical = result.natural === 20)} />
        <div class="harms">
          <DamageButton damage={attack.damage} type={attack.type} name={attack.name} shown={nameOf(attack)} author={character.name} {canRoll} bind:strike />
          {#if attack.twoHanded}<DamageButton damage={attack.twoHanded} type={attack.type} name={attack.name} shown={nameOf(attack)} author={character.name} twoHanded {canRoll} bind:strike />{/if}
          <span class="text-ink-soft">{damageLabel(attack.type).toLowerCase()}</span>
        </div>
      </li>
    {/each}
  </ul>
  {#if loading}<p class="text-ink-soft" role="status">{m.characters.attacks.loading}</p>
  {:else if attacks.length === 1}<p class="border-t border-ink/20 pt-2 text-ink-soft">{m.characters.attacks.none}</p>{/if}
  {#if canRoll && dice.campaignId}<StrikeFields bind:strike />{/if}
</section>
{/if}
{#if transforming}<TransformDialog {character} onClose={() => (transforming = false)} />{/if}

<style>
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.375rem 0.75rem; padding-block: 0.5rem; border-top: 1px solid var(--rule); }
  .harms { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 0.375rem 0.5rem; }
</style>
