<script lang="ts">
  import { onMount } from 'svelte';
  import { onAuthStateChanged, signOut } from 'firebase/auth';
  import { auth } from '$lib/firebase';
  import { ensureProfile } from '$lib/api/spark';
  import { userStore, loadingStore } from '$lib/stores/authStore';
  import { headerTitle } from '$lib/stores/uiStore';
  import { privateNotes } from '$lib/stores/privateNotes.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import InvitationsButton from '$lib/components/InvitationsButton.svelte';
  import CampaignNav from '$lib/components/CampaignNav.svelte';
  import DiceTray from '$lib/components/DiceTray.svelte';
  import RollRequests from '$lib/components/RollRequests.svelte';
  import CombatActions from '$lib/components/CombatActions.svelte';
  import Avatar from '$lib/components/Avatar.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import Menu from '$lib/components/Menu.svelte';
  import LanguageSelect from '$lib/components/LanguageSelect.svelte';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import '../app.css';
  interface Props {
    children?: import('svelte').Snippet;
  }

  let { children }: Props = $props();

  let authError = $state('');
  let lastCampaignId = $state('');
  let campaignId = $derived($page.params.id);
  let isCampaign = $derived($page.url.pathname.startsWith('/campaigns/'));
  let isSourcesPage = $derived($page.url.pathname === '/sources');
  $effect(() => {
    if (isCampaign && campaignId) lastCampaignId = campaignId;
  });
  let navigationCampaignId = $derived(isCampaign ? campaignId : isSourcesPage ? $page.url.searchParams.get('campaign') || lastCampaignId : '');
  // Lo que el DM le manda a un jugador se avisa en el menú, esté donde esté.
  $effect(() => {
    if (navigationCampaignId && $userStore) return privateNotes.watch(navigationCampaignId, $userStore.uid);
  });
  let isLoginPage = $derived($page.url.pathname === '/login');
  let isRootPage = $derived($page.url.pathname === '/');
  let title = $derived(typeof $headerTitle === 'function' ? $headerTitle() : $headerTitle);
  let documentTitle = $derived(title ? `${title} · ${m.common.appName}` : m.common.appName);

  onMount(() => onAuthStateChanged(auth, async (user) => {
    loadingStore.set(true);
    userStore.set(null);
    authError = '';
    try {
      if (user) await ensureProfile();
      userStore.set(user);
      const path = $page.url.pathname;
      if (!user && path !== '/login' && path !== '/' && path !== '/sources' && !path.startsWith('/join/')) {
        await goto('/login');
      }
    } catch (cause) {
      authError = errorText(cause, m.navigation.signInFailed);
    } finally { loadingStore.set(false); }
  }));

  function handleLogout() { signOut(auth).then(() => goto('/login')); }
  function handleInvitationResponded() { location.reload(); }
</script>

<svelte:head><title>{documentTitle}</title></svelte:head>

<div class="min-h-screen relative safe-top safe-bottom {navigationCampaignId ? 'with-campaign-nav' : ''}" data-theme="dnd">
  {#if authError}
    <div class="mx-auto max-w-lg p-4 pt-16" role="alert">
      <div class="parchment-sheet space-y-4 p-6"><h1 class="text-2xl">{m.navigation.signInFailedTitle}</h1><p>{authError}</p><button type="button" class="btn-ink" onclick={() => location.reload()}>{m.common.retry}</button></div>
    </div>
  {:else if $loadingStore}
    <div class="flex h-dvh flex-col items-center justify-center gap-4 text-[#ecdcb6]" role="status">
      <Icon name="d20" class="text-6xl text-[#daa520] motion-safe:animate-pulse" />
      <p>{m.navigation.opening}</p>
    </div>
  {:else}
    <header class="navbar-medieval sticky top-0 z-30 flex h-14 w-full items-center justify-between gap-2 px-2 text-[#ecdcb6] safe-left safe-right sm:h-16 sm:px-4 lg:px-6">
      <div class="flex min-w-0 flex-1 items-center gap-1">
        {#if navigationCampaignId}
          <a href="/dashboard" class="back"><Icon name="left" class="text-xl" /><span class="max-sm:sr-only">{m.navigation.myCampaigns}</span></a>
          <p class="truncate text-lg font-bold lg:hidden">{title || m.common.appName}</p>
        {:else}
          <a href={$userStore ? '/dashboard' : '/login'} class="brand" aria-label={m.common.appName}><Icon name="d20" class="text-2xl text-[#daa520]" /><span class={['truncate', !$userStore && 'max-sm:hidden']}>{m.common.appName}</span></a>
        {/if}
      </div>
      {#if navigationCampaignId}<div class="hidden justify-center lg:flex"><CampaignNav campaignId={navigationCampaignId} placement="header" /></div>{/if}
      <div class="flex shrink-0 items-center justify-end gap-1 lg:flex-1">
        {#if $userStore && !isLoginPage && !isRootPage}
          <InvitationsButton onInvitationResponded={handleInvitationResponded} />
          <Menu label={m.navigation.account}>
            {#snippet trigger()}<span class="block h-9 w-9 overflow-hidden rounded-full"><Avatar src={$userStore?.photoURL} name={$userStore?.displayName} /></span>{/snippet}
            <p class="px-3 pb-1 pt-1.5 leading-tight"><strong class="block">{$userStore.displayName}</strong><span class="break-all">{$userStore.email}</span></p>
            <a href="/dashboard"><Icon name="book" />{m.navigation.myCampaigns}</a>
            <!-- La consulta de fuentes conserva la navegación de la campaña. -->
            <a href={navigationCampaignId ? `/sources?campaign=${encodeURIComponent(navigationCampaignId)}` : '/sources'}><Icon name="sheet" />{m.navigation.sources}</a>
            <LanguageSelect inMenu />
            <button type="button" onclick={handleLogout}><Icon name="exit" />{m.navigation.signOut}</button>
          </Menu>
        {:else}<LanguageSelect />{/if}
      </div>
    </header>

    <!-- Main Content -->
    <div class="campaign-content relative min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)]">
      {@render children?.()}
    </div>
    {#if navigationCampaignId}
      <CampaignNav campaignId={navigationCampaignId} placement="bottom" />
    {/if}
    {#if isCampaign && campaignId && $userStore}
      <DiceTray {campaignId} />
      <RollRequests {campaignId} />
      <CombatActions {campaignId} />
    {/if}
  {/if}
</div>

<style>
  .brand { display: flex; align-items: center; gap: 0.625rem; min-width: 0; min-height: 2.75rem; padding-inline: 0.5rem; border-radius: 0.5rem; font-family: Cinzel, serif; font-size: 1.125rem; font-weight: 600; }
  .back { display: flex; flex-shrink: 0; align-items: center; justify-content: center; gap: 0.375rem; min-width: 2.75rem; min-height: 2.75rem; padding-inline: 0.5rem; border-radius: 0.5rem; font-size: 1.125rem; font-weight: 500; white-space: nowrap; }
  .back:hover { background: rgba(236, 220, 182, 0.12); }
  :is(.brand, .back):focus-visible { outline: 2px solid currentColor; }

  /* Prevenir scroll horizontal. «clip» no crea un contenedor de scroll, así el encabezado fijo sigue funcionando. */
  :global(body) {
    overflow-x: hidden;
    overflow-x: clip;
  }

  /* Lugar para la barra inferior y para el botón de dados, que no tapen el final de la página. */
  .with-campaign-nav { --campaign-nav: calc(3.75rem + env(safe-area-inset-bottom, 0px)); }
  .with-campaign-nav .campaign-content { padding-bottom: calc(var(--campaign-nav) + 5rem); }
  @media (min-width: 1024px) {
    .with-campaign-nav { --campaign-nav: 0px; }
  }
</style>
