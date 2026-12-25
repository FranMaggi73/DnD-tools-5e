<script lang="ts">
  import { signInWithPopup } from 'firebase/auth';
  import { auth, googleProvider } from '$lib/firebase';
  import { userStore } from '$lib/stores/authStore';
  import { goto } from '$app/navigation';

  import { page } from '$app/stores';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import Icon from '$lib/components/Icon.svelte';
  // Se guarda la falla y no el texto: así el aviso también cambia de idioma.
  let failure = $state.raw<any>(null);
  let error = $derived(!failure ? '' : failure.code === 'auth/popup-blocked' ? m.login.popupBlocked : errorText(failure));
  let entering = $state(false);
  let requestedNext = $derived($page.url.searchParams.get('next') || '');
  let destination = $derived(/^\/join\/[a-f0-9]{48}$/.test(requestedNext) ? requestedNext : '/dashboard');

  async function handleGoogleLogin() {
    entering = true;
    failure = null;
    try {
      await signInWithPopup(auth, googleProvider);
      goto(destination);
    } catch (err: any) {
      // Cerrar la ventana de Google no es un error.
      if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(err.code)) return;
      failure = err;
    } finally {
      entering = false;
    }
  }

  $effect(() => {
    if ($userStore && typeof window !== 'undefined') {
      goto(destination);
    }
  });
</script>

<div class="mx-auto flex min-h-[80dvh] max-w-md flex-col justify-center gap-6 p-4 text-center">
  <div class="text-[#ecdcb6]">
    <Icon name="d20" class="mx-auto mb-3 text-7xl text-[#daa520]" />
    <h1 class="text-[clamp(1.75rem,8vw,2.5rem)] leading-tight">{m.common.appName}</h1>
    <p class="mt-3 text-lg">{m.login.tagline}</p>
  </div>
  <div class="parchment-sheet space-y-4 p-6">
    {#if error}<p class="notice text-left" role="alert">{error}</p>{/if}
    {#if $userStore}
      <p role="status">{m.login.opening}</p>
    {:else}
      <button type="button" onclick={handleGoogleLogin} class="btn-ink w-full text-lg" disabled={entering}>
        <svg class="h-6 w-6" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
          <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
          <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
          <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
        </svg>
        {entering ? m.login.waiting : m.login.signIn}
      </button>
      <p class="text-ink-soft">{m.login.noAccountNeeded}</p>
    {/if}
  </div>
  <a class="link text-[#ecdcb6]" href="/sources">{m.login.catalogSources}</a>
</div>
