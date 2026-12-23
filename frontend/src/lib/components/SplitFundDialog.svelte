<script lang="ts">
  import { api } from '$lib/api/api';
  import type { Currency } from '$lib/api/inventory';
  import { coinText, hasCoins, splitCoins } from '$lib/rules/coins';
  import type { PublicCharacter } from '$lib/rules/tablePlay';
  import Dialog from './Dialog.svelte';
  interface Props {
    campaignId: string;
    purse: Currency;
    onClose: () => void;
  }

  let { campaignId, purse, onClose }: Props = $props();
  let companions = $state.raw<PublicCharacter[] | null>(null);
  let chosen = $state<Record<string, boolean>>({});
  let busy = $state(false);
  let error = $state('');
  let people = $derived((companions ?? []).filter((entry) => chosen[entry.id]));
  let share = $derived(splitCoins(purse, people.length));

  $effect(() => {
    api.companions(campaignId).then((list) => {
      companions = list;
      chosen = Object.fromEntries(list.map((entry) => [entry.id, entry.lifeState !== 'dead']));
    }, (cause) => (error = cause instanceof Error ? cause.message : 'No se pudo cargar el grupo.'));
  });
  async function split() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await api.splitFund(campaignId, people.map(({ id, name }) => ({ id, name })));
      onClose();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo repartir.';
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title="Repartir el oro" subtitle={`Hay ${coinText(purse)}.`} size="sm" {busy} {onClose}>
  <div class="space-y-4">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    <fieldset>
      <legend class="group-title">Entre quiénes</legend>
      {#each companions ?? [] as { id, name } (id)}
        <label class="flex items-center gap-3 border-t border-ink/20 py-2"><input type="checkbox" class="checkbox" bind:checked={chosen[id]} disabled={busy} /><span class="min-w-0 break-words">{name}</span></label>
      {:else}<p class="text-ink-soft">{companions ? 'Todavía no hay personajes en la campaña.' : 'Cargando…'}</p>{/each}
    </fieldset>
    {#if people.length}
      <p role="status">{#if hasCoins(share.each)}Le tocan <strong>{coinText(share.each)}</strong>{people.length > 1 ? ' a cada uno' : ` a ${people[0].name}`}.{#if hasCoins(share.left)}{' '}En el fondo queda {coinText(share.left)}.{/if}{:else}No alcanza para darle una moneda a cada uno.{/if}</p>
    {/if}
  </div>
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={onClose}>Cancelar</button>
    <button type="button" class="btn btn-primary" disabled={busy || !people.length || !hasCoins(share.each)} onclick={split}>Repartir</button>
  {/snippet}
</Dialog>
