<script lang="ts">
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import Rich from '$lib/i18n/Rich.svelte';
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
    }, (cause) => (error = errorText(cause, m.inventory.pass.partyFailed)));
  });
  async function split() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await api.splitFund(campaignId, people.map(({ id, name }) => ({ id, name })));
      onClose();
    } catch (cause) {
      error = errorText(cause, m.inventory.split.failed);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={m.inventory.split.title} subtitle={m.inventory.split.available(coinText(purse))} size="sm" {busy} {onClose}>
  <div class="space-y-4">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    <fieldset>
      <legend class="group-title">{m.inventory.split.among}</legend>
      {#each companions ?? [] as { id, name } (id)}
        <label class="flex items-center gap-3 border-t border-ink/20 py-2"><input type="checkbox" class="checkbox" bind:checked={chosen[id]} disabled={busy} /><span class="min-w-0 break-words">{name}</span></label>
      {:else}<p class="text-ink-soft">{companions ? m.inventory.split.noCharacters : m.inventory.loadingShort}</p>{/each}
    </fieldset>
    {#if people.length}
      <p role="status">{#if hasCoins(share.each)}<Rich parts={people.length > 1 ? m.inventory.split.each(coinText(share.each)) : m.inventory.split.one(people[0].name, coinText(share.each))} />{#if hasCoins(share.left)}{' '}{m.inventory.split.left(coinText(share.left))}{/if}{:else}{m.inventory.split.notEnough}{/if}</p>
    {/if}
  </div>
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={onClose}>{m.common.cancel}</button>
    <button type="button" class="btn btn-primary" disabled={busy || !people.length || !hasCoins(share.each)} onclick={split}>{m.inventory.split.submit}</button>
  {/snippet}
</Dialog>
