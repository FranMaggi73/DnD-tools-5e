<script lang="ts">
  import { api } from '$lib/api/api';
  import { fundId, isFund } from '$lib/api/holders';
  import type { Currency, InventoryItem } from '$lib/api/inventory';
  import { COINS, hasCoins, noCoins } from '$lib/rules/coins';
  import type { PublicCharacter } from '$lib/rules/tablePlay';
  import { userStore } from '$lib/stores/authStore';
  import { isAttuned } from '$lib/utils/itemLabels';
  import Dialog from './Dialog.svelte';
  interface Props {
    /** De quién sale: un personaje o el fondo del grupo. */
    from: string;
    campaignId: string;
    /** El objeto que se pasa. Sin objeto, se pasan monedas de la bolsa. */
    item?: InventoryItem | null;
    purse: Currency;
    onClose: () => void;
  }

  let { from, campaignId, item = null, purse, onClose }: Props = $props();
  let companions = $state.raw<PublicCharacter[] | null>(null);
  let to = $state('');
  let quantity = $state(1);
  let coins = $state<Currency>(noCoins());
  let busy = $state(false);
  let error = $state('');

  let options = $derived([
    ...(isFund(from) ? [] : [{ id: fundId(campaignId), name: 'El fondo del grupo' }]),
    ...(companions ?? []).filter((entry) => entry.id !== from).map(({ id, name, userId }) => ({ id, name: userId === $userStore?.uid ? `${name} (tu personaje)` : name }))
  ]);
  // Sin saber qué es, no se separa: lo que esconde vale para todo el montón.
  let whole = $derived(!!item && (item.quantity === 1 || !!item.unidentified));
  let amount = $derived(whole ? item!.quantity : quantity);
  let ready = $derived(!!to && (item ? Number.isInteger(amount) && amount >= 1 && amount <= item.quantity : hasCoins(coins) && COINS.every(([key]) => Number.isInteger(coins[key]) && coins[key] >= 0 && coins[key] <= purse[key])));

  $effect(() => {
    api.companions(campaignId).then((list) => {
      companions = list;
      const mine = list.find((entry) => entry.userId === $userStore?.uid && entry.id !== from);
      // Del fondo, lo más común es llevárselo uno.
      if (isFund(from) && mine) to = mine.id;
      else if (options.length === 1) to = options[0].id;
    }, (cause) => (error = cause instanceof Error ? cause.message : 'No se pudo cargar el grupo.'));
  });
  async function pass(event: Event) {
    event.preventDefault();
    if (busy || !ready) return;
    busy = true;
    error = '';
    try {
      if (item) await api.giveItem(item.id, to, amount);
      else await api.giveCoins(from, to, $state.snapshot(coins));
      onClose();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo pasar.';
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={item ? `Pasar ${item.name}` : 'Pasar monedas'} size="sm" {busy} {onClose}>
  <form id="pass" class="space-y-4" onsubmit={pass}>
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    <label class="field">A quién
      <select class="select" bind:value={to} disabled={!companions}>
        <option value="" disabled>{companions ? 'Elegí' : 'Cargando…'}</option>
        {#each options as { id, name } (id)}<option value={id}>{name}</option>{/each}
      </select>
    </label>
    {#if item}
      {#if whole}{#if item.quantity > 1}<p>Van las {item.quantity} unidades juntas: todavía no se sabe qué son.</p>{/if}
      {:else}
        <label class="field">Cuántas
          <input type="number" inputmode="numeric" min="1" max={item.quantity} class="input" bind:value={quantity} />
          <small>Hay {item.quantity}.</small>
        </label>
      {/if}
      {#if isAttuned(item)}<p>Al pasarlo se suelta la sintonización.</p>{/if}
    {:else}
      <div class="grid grid-cols-2 gap-3">
        {#each COINS.filter(([key]) => purse[key] > 0) as [key, label] (key)}
          <label class="field"><span class="first-letter:uppercase">{label}</span>
            <input type="number" inputmode="numeric" min="0" max={purse[key]} class="input" bind:value={coins[key]} aria-invalid={coins[key] > purse[key]} />
            <small>{coins[key] > purse[key] ? 'No alcanza: hay' : 'Hay'} {purse[key]}.</small>
          </label>
        {/each}
      </div>
    {/if}
  </form>
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={onClose}>Cancelar</button>
    <button type="submit" form="pass" class="btn btn-primary" disabled={busy || !ready}>Pasar</button>
  {/snippet}
</Dialog>
