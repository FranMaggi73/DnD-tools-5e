<script lang="ts">
  import { onMount } from 'svelte';
  import { onAuthStateChanged, signOut } from 'firebase/auth';
  import { auth } from '$lib/firebase';
  import { ensureProfile } from '$lib/api/spark';
  import { userStore, loadingStore } from '$lib/stores/authStore';
  import { headerTitle } from '$lib/stores/uiStore';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import Sidebar from '$lib/components/Sidebar.svelte';
  import InvitationsButton from '$lib/components/InvitationsButton.svelte';
  import CampaignNav from '$lib/components/CampaignNav.svelte';
  import DiceTray from '$lib/components/DiceTray.svelte';
  import Avatar from '$lib/components/Avatar.svelte';
  import '../app.css';
  interface Props {
    children?: import('svelte').Snippet;
  }

  let { children }: Props = $props();

  let sidebarOpen = $state(false);
  let authError = $state('');
  let lastCampaignId = $state('');
  let campaignId = $derived($page.params.id);
  let isCampaign = $derived($page.url.pathname.startsWith('/campaigns/'));
  let isSourcesPage = $derived($page.url.pathname === '/sources');
  $effect(() => {
    if (isCampaign && campaignId) lastCampaignId = campaignId;
  });
  let navigationCampaignId = $derived(isCampaign ? campaignId : isSourcesPage ? $page.url.searchParams.get('campaign') || lastCampaignId : '');
  let isLoginPage = $derived($page.url.pathname === '/login');
  let isRootPage = $derived($page.url.pathname === '/');
  // Los títulos de cada pantalla llevan íconos; en la pestaña alcanza con el texto.
  let pageTitle = $derived($headerTitle.replace(/^[^\p{L}¡¿]+/u, ''));
  let documentTitle = $derived(!pageTitle || pageTitle === 'Grimorio de Aventuras' ? 'Grimorio de Aventuras' : `${pageTitle} · Grimorio de Aventuras`);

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
      authError = cause instanceof Error ? cause.message : 'No se pudo iniciar la sesión.';
    } finally { loadingStore.set(false); }
  }));

  function handleLogout() { signOut(auth).then(() => goto('/login')); }
  function handleInvitationResponded() { location.reload(); }
  function toggleSidebar() { sidebarOpen = !sidebarOpen; }
</script>

<svelte:head><title>{documentTitle}</title></svelte:head>

<div class="min-h-screen relative safe-top safe-bottom {navigationCampaignId ? 'with-campaign-nav' : ''}" data-theme="dnd">
  {#if authError}
    <div class="max-w-lg mx-auto p-8" role="alert">
      <p>{authError}</p>
      <button class="btn btn-dnd mt-4" onclick={() => location.reload()}>Reintentar</button>
    </div>
  {:else if $loadingStore}
    <!-- Loading Screen -->
    <div class="flex flex-col items-center justify-center h-screen gap-4 px-4">
      <div class="text-4xl sm:text-5xl md:text-6xl">🎲</div>
      <span class="loading loading-spinner loading-md sm:loading-lg text-secondary"></span>
      <p class="font-medieval text-secondary text-sm sm:text-base text-center">Cargando grimorio...</p>
    </div>
  {:else}
    <!-- La consulta de fuentes conserva la navegación de la campaña. -->
    {#if navigationCampaignId}
      <Sidebar campaignId={navigationCampaignId} bind:isOpen={sidebarOpen} />
    {/if}

    <!-- Header -->
    <div 
      class="navbar-medieval sticky top-0 z-30 w-full flex items-center justify-between 
             px-3 sm:px-4 lg:px-6 h-14 sm:h-16 lg:h-20
             safe-left safe-right py-0" 
    >
      <!-- LEFT SECTION -->
      <div class="flex items-center gap-2 flex-1 min-w-0">
        <!-- Hamburguesa de la campaña y su consulta de fuentes. -->
        {#if navigationCampaignId}
          <button
            class="btn btn-ghost btn-sm btn-circle flex-shrink-0"
            onclick={toggleSidebar}
            aria-label="Abrir menú"
            aria-expanded={sidebarOpen}
          >
            <svg 
              xmlns="http://www.w3.org/2000/svg" 
              class="h-5 w-5 sm:h-6 sm:w-6" 
              fill="none" 
              viewBox="0 0 24 24" 
              stroke="currentColor"
            >
              <path 
                stroke-linecap="round" 
                stroke-linejoin="round" 
                stroke-width="2" 
                d="M4 6h16M4 12h16M4 18h16" 
              />
            </svg>
          </button>
        {/if}

        <!-- Title - Solo visible en móvil -->
        <h1 class="lg:hidden truncate min-w-0 text-sm sm:text-lg font-medieval text-secondary hover:text-accent sm:max-w-xs">
          {$headerTitle}
        </h1>
      </div>

      <!-- CENTER SECTION - Title centrado en desktop -->
      <div class="hidden lg:flex justify-center {navigationCampaignId ? '' : 'flex-1'}">
        {#if navigationCampaignId}
          <CampaignNav campaignId={navigationCampaignId} placement="header" />
        {:else}
          <h1 class="text-xl font-medieval font-bold text-secondary max-w-md">{$headerTitle}</h1>
        {/if}
      </div>

      <!-- RIGHT SECTION -->
      <div class="flex items-center gap-2 sm:gap-3 md:gap-4 shrink-0 lg:flex-1 justify-end">
        <!-- Invitaciones + Avatar (solo si hay usuario y no es login) -->
        {#if $userStore && !isLoginPage && !isRootPage}
          <InvitationsButton onInvitationResponded={handleInvitationResponded} />
          
          <div class="dropdown dropdown-end">
            <label 
              tabindex="0" 
              class="btn btn-ghost btn-circle avatar ring-2 ring-secondary ring-offset-2 ring-offset-neutral"
            >
              <div class="w-8 h-8 sm:w-9 sm:h-9 lg:w-10 lg:h-10 rounded-full">
                <Avatar src={$userStore?.photoURL} name={$userStore?.displayName} />
              </div>
            </label>
            <ul 
              tabindex="0" 
              class="mt-3 z-[50] p-2 shadow-xl menu menu-sm dropdown-content bg-neutral rounded-box w-48 sm:w-52 border-2 border-secondary"
            >
              <li>
                <a 
                  onclick={handleLogout} 
                  class="text-base-content hover:text-secondary font-medieval text-sm sm:text-base"
                >
                  🚪 Cerrar Sesión
                </a>
              </li>
            </ul>
          </div>
        {/if}
      </div>
    </div>

    <!-- Main Content -->
    <div class="campaign-content relative min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-4rem)] lg:min-h-[calc(100vh-5rem)]">
      {@render children?.()}
    </div>
    {#if navigationCampaignId}
      <CampaignNav campaignId={navigationCampaignId} placement="bottom" />
    {/if}
    {#if isCampaign && campaignId && $userStore}
      <DiceTray {campaignId} />
    {/if}
  {/if}
</div>

<style>
  /* Asegurar que el header no se rompa en móvil */
  .navbar-medieval {
    display: flex;
    flex-wrap: nowrap;
  }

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

  /* Mejorar el tap target en móvil */
  .btn-circle {
    min-width: 2.5rem;
    min-height: 2.5rem;
  }

  @media (min-width: 640px) {
    .btn-circle {
      min-width: 2.75rem;
      min-height: 2.75rem;
    }
  }

  /* Asegurar que los dropdowns estén sobre el sidebar */
  .dropdown-content {
    z-index: 60 !important;
  }
</style>
