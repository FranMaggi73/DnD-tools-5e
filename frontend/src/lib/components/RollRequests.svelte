<script lang="ts">
  import { userStore } from '$lib/stores/authStore';
  import { dice } from '$lib/stores/dice.svelte';
  import { rollRequests } from '$lib/stores/rollRequests.svelte';
  import AskRollDialog from './AskRollDialog.svelte';
  import RollPrompt from './RollPrompt.svelte';
  import RollResults from './RollResults.svelte';
  interface Props {
    campaignId: string;
  }

  // El tirador ya averiguó si quien mira es el DM: hasta entonces no se escucha nada.
  let { campaignId }: Props = $props();
  let uid = $derived($userStore?.uid || '');
  let known = $derived(dice.campaignId === campaignId && !!uid);
  let isDM = $derived(dice.isDM);
  let needsSheets = $derived(known && (!!rollRequests.request || !!rollRequests.asking));
  $effect(() => {
    if (known) return rollRequests.watchRequest(campaignId, uid, isDM);
  });
  $effect(() => {
    if (needsSheets) return rollRequests.watchSheets(campaignId, uid, isDM);
  });
  let request = $derived(rollRequests.request);
  let mine = $derived(rollRequests.characters[0]);
</script>

{#if rollRequests.asking && isDM}<AskRollDialog {campaignId} preset={rollRequests.asking} onClose={() => (rollRequests.asking = null)} />{/if}
{#if request && known && rollRequests.ready}
  {#key request.requestId}
    {#if isDM}
      {#if !rollRequests.asking}<RollResults {request} />{/if}
    {:else if mine}<RollPrompt {request} character={mine} answer={rollRequests.current[0]} />{/if}
  {/key}
{/if}
