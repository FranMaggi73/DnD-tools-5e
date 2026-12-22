<script lang="ts">
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { userStore } from '$lib/stores/authStore';
  import { api } from '$lib/api/api';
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
      error = cause instanceof Error ? cause.message : 'No se pudo aceptar la invitación.';
    } finally { joining = false; }
  }
</script>

<div class="mx-auto flex min-h-[70dvh] max-w-lg items-center p-4">
  <div class="parchment-sheet w-full space-y-5 p-6 text-center sm:p-10">
    <Icon name="mail" class="mx-auto text-5xl" />
    <h1 class="text-2xl sm:text-3xl">Te invitaron a una campaña</h1>
    {#if error}<p role="alert" class="notice text-left">{error}</p>{/if}
    {#if $userStore}
      <p>Vas a entrar como <strong>{$userStore.displayName || $userStore.email}</strong>.</p>
      <button type="button" class="btn-ink w-full" disabled={joining} onclick={join}>{joining ? 'Uniéndote…' : 'Unirme a la campaña'}</button>
    {:else}
      <p>Entrá con tu cuenta de Google para aceptarla.</p>
      <a class="btn-ink w-full" href={`/login?next=${encodeURIComponent($page.url.pathname)}`}>Entrar</a>
    {/if}
  </div>
</div>
