<script lang="ts">
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { userStore } from '$lib/stores/authStore';
  import { api } from '$lib/api/api';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import Rich from '$lib/i18n/Rich.svelte';
  import Icon from '$lib/components/Icon.svelte';

  let joining = $state(false);
  let error = $state('');
  async function join() {
    joining = true;
    error = '';
    try {
      const result = await api.invitationLinks.join($page.params.code || '');
      await goto(`/campaigns/${result.campaign.id}`);
    } catch (cause) {
      error = errorText(cause, m.invitations.linkFailed);
    } finally { joining = false; }
  }
</script>

<div class="mx-auto flex min-h-[70dvh] max-w-lg items-center p-4">
  <div class="parchment-sheet w-full space-y-5 p-6 text-center sm:p-10">
    <Icon name="mail" class="mx-auto text-5xl" />
    <h1 class="text-2xl sm:text-3xl">{m.invitations.linkTitle}</h1>
    {#if error}<p role="alert" class="notice text-left">{error}</p>{/if}
    {#if $userStore}
      <p><Rich parts={m.invitations.linkAs($userStore.displayName || $userStore.email || '')} /></p>
      <button type="button" class="btn-ink w-full" disabled={joining} onclick={join}>{joining ? m.invitations.joining : m.invitations.linkJoin}</button>
    {:else}
      <p>{m.invitations.linkSignIn}</p>
      <a class="btn-ink w-full" href={`/login?next=${encodeURIComponent($page.url.pathname)}`}>{m.invitations.signIn}</a>
    {/if}
  </div>
</div>
