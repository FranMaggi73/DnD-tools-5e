<script lang="ts">
  import { page } from '$app/stores';
  import { m } from '$lib/i18n';
  import Icon from '$lib/components/Icon.svelte';

  let error = $derived($page.error);
  let status = $derived($page.status);
</script>

<div class="mx-auto flex min-h-[80dvh] max-w-xl items-center p-4">
  <div class="parchment-sheet w-full p-6 text-center sm:p-10">
    <Icon name={status === 404 ? 'map' : status === 403 ? 'lock' : 'warning'} class="mx-auto mb-4 text-6xl" />
    <h1 class="mb-3 text-3xl">{status === 404 ? m.navigation.notFoundTitle : status === 403 ? m.navigation.forbiddenTitle : m.navigation.brokenTitle}</h1>
    <p class="mb-6 text-lg">{status === 404 ? m.navigation.notFound : status === 403 ? m.navigation.forbidden : error?.message || m.navigation.broken}</p>
    <div class="flex flex-wrap justify-center gap-3">
      <a href="/dashboard" class="btn-ink">{m.navigation.goToCampaigns}</a>
      <button type="button" onclick={() => window.location.reload()} class="btn-quiet"><Icon name="restart" />{m.common.reload}</button>
    </div>
  </div>
</div>
