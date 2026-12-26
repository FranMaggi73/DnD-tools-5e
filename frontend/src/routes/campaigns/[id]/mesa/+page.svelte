<script lang="ts">
  import { page } from '$app/stores';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import MapTable from '$lib/components/mesa/MapTable.svelte';
  import { headerTitle } from '$lib/stores/uiStore';
  import { userStore } from '$lib/stores/authStore';
  import type { Campaign } from '$lib/types';

  headerTitle.set(() => m.mesa.title);
  let campaignId = $derived($page.params.id!);
  let campaign = $state.raw<Campaign | null>(null);
  let failure = $state.raw<unknown>(null);
  function load() {
    const id = campaignId;
    failure = null;
    api.getCampaign(id).then((found) => { if (id === campaignId) campaign = found; }, (cause) => { if (id === campaignId) failure = cause ?? new Error(); });
  }
  $effect(() => { campaign = null; load(); });
</script>

<div class="ui-text p-2 sm:p-3">
  {#if failure}
    <div class="notice mx-auto max-w-xl" role="alert"><span>{errorText(failure, m.mesa.loadFailed)}</span><button type="button" class="btn-quiet shrink-0" onclick={load}>{m.common.retry}</button></div>
  {:else if campaign && $userStore}
    {#key campaign.id}<MapTable campaignId={campaign.id} uid={$userStore.uid} isMaster={campaign.dmId === $userStore.uid} />{/key}
  {:else}
    <p class="flex items-center justify-center gap-2 py-16 text-[#ecdcb6]" role="status"><span class="loading loading-spinner"></span>{m.mesa.opening}</p>
  {/if}
</div>
