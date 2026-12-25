<script lang="ts">
  import { m } from '$lib/i18n';
  import { itemName } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
  import { compareText } from '$lib/i18n/format';
  import { api } from '$lib/api/api';
  import { inventoryApi, type InventoryItem } from '$lib/api/inventory';
  import { armorClass, armorClassText, isShield } from '$lib/rules/armorClass';
  import type { Character } from '$lib/types';
  import Icon from './Icon.svelte';
  interface Props {
    character: Character;
    items: InventoryItem[];
    editable?: boolean;
  }

  let { character, items, editable = false }: Props = $props();
  let busy = $state(false);
  let error = $state('');
  let notice = $state('');
  let editing = $state(false);
  let draft = $state<number | null>(0);
  let extra = $derived(character.build?.armorExtra || 0);
  let wearable = $derived(items.filter((item) => item.armorData).sort((a, b) => Number(!!b.equipped) - Number(!!a.equipped) || Number(isShield(a)) - Number(isShield(b)) || compareText(itemName(a), itemName(b))));
  let result = $derived(armorClass(character, wearable, extra));
  let dressed = $derived(wearable.some((item) => item.equipped));

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    busy = true;
    error = notice = '';
    try {
      await action();
    } catch (cause) {
      error = errorText(cause, m.inventory.armor.saveFailed);
    } finally {
      busy = false;
    }
  }
  const equip = (item: InventoryItem) => run(async () => {
    const { pending } = await inventoryApi.equipItem(item.id, !item.equipped);
    if (pending) notice = m.inventory.armor.inCombat;
  });
  const saveExtra = () => run(async () => {
    await api.setArmorClass(character.id, armorClass(character, wearable, draft!).value, draft!);
    editing = false;
  });
</script>

{#if wearable.length || extra}
  <section class="panel" aria-label={m.inventory.armor.label}>
    <div class="flex items-center gap-2">
      <h3 class="group-title mb-0 grow">{m.inventory.armor.title(result.value)}</h3>
      {#if editable}<button type="button" class="btn-icon -my-2 -mr-1" aria-label={m.inventory.armor.addBonus} title={m.inventory.armor.otherBonusesTitle} aria-expanded={editing} onclick={() => { draft = extra; editing = !editing; }}><Icon name="edit" /></button>{/if}
    </div>
    <p class="text-ink-soft">{armorClassText(result)}</p>
    {#each result.notes as note}<p>{note}</p>{/each}
    {#if error}<p class="notice my-2" role="alert">{error}</p>{/if}
    {#if notice}<p class="notice my-2" role="status">{notice}</p>{/if}
    {#if character.armorClass !== result.value && (dressed || extra)}
      <p class="my-2 flex flex-wrap items-center gap-2">{m.inventory.armor.sheetSays(character.armorClass)}{#if editable}<button type="button" class="btn btn-xs" disabled={busy} onclick={() => run(() => api.setArmorClass(character.id, result.value, extra))}>{m.inventory.armor.use(result.value)}</button>{/if}</p>
    {/if}
    {#if editing}
      <form class="my-2 flex flex-wrap items-end gap-2" onsubmit={(event) => { event.preventDefault(); saveExtra(); }}>
        <label class="field w-40">{m.inventory.armor.otherBonuses}<input type="number" inputmode="numeric" min="-10" max="20" class="input" bind:value={draft} /></label>
        <button type="submit" class="btn btn-primary" disabled={busy || !Number.isInteger(draft) || draft! < -10 || draft! > 20}>{m.inventory.save}</button>
        <p class="basis-full text-ink-soft">{m.inventory.armor.hint}</p>
      </form>
    {/if}
    <ul class="mt-1">
      {#each wearable as item (item.id)}
        <li class="flex items-center justify-between gap-2 border-t border-ink/20 py-1">
          <span class={['min-w-0 break-words', item.equipped && 'font-bold']}>{itemName(item)}</span>
          {#if editable}<button type="button" class="btn btn-xs shrink-0" aria-pressed={!!item.equipped} aria-label={item.equipped ? m.inventory.armor.takeOffItem(itemName(item)) : m.inventory.armor.putOnItem(itemName(item))} disabled={busy} onclick={() => equip(item)}>{item.equipped ? m.inventory.armor.takeOff : m.inventory.armor.putOn}</button>
          {:else}<span class="shrink-0 text-ink-soft">{item.equipped ? m.inventory.armor.worn : m.inventory.armor.stored}</span>{/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
