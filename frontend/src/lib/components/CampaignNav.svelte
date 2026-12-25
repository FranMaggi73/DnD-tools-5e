<script lang="ts">
  import { page } from '$app/stores';
  import { privateNotes } from '$lib/stores/privateNotes.svelte';
  import { m } from '$lib/i18n';
  import Icon from './Icon.svelte';
  interface Props {
    campaignId: string;
    /** Abajo y fija en el celular; en línea dentro del encabezado en escritorio. */
    placement: 'bottom' | 'header';
  }

  let { campaignId, placement }: Props = $props();
  const SECTIONS = $derived([
    { path: '', label: m.navigation.home, icon: 'home' },
    { path: '/combat', label: m.navigation.combat, icon: 'swords' },
    { path: '/characters', label: m.navigation.characters, icon: 'hero' },
    { path: '/library', label: m.navigation.library, icon: 'book' },
    { path: '/notes', label: m.navigation.notes, icon: 'quill' }
  ] as const);
  let base = $derived(`/campaigns/${campaignId}`);
  let current = $derived($page.url.pathname.replace(/\/$/, ''));
</script>

<nav class={placement} aria-label={m.navigation.campaignSections}>
  {#each SECTIONS as { path, label, icon }}
    <a href={base + path} aria-current={current === base + path ? 'page' : undefined}>
      <span class="mark"><Icon name={icon} />{#if path === '/notes' && privateNotes.unread}<span class="dot"></span>{/if}</span>{label}{#if path === '/notes' && privateNotes.unread}<span class="sr-only">, {m.navigation.newNotes(privateNotes.unread)}</span>{/if}
    </a>
  {/each}
</nav>

<style>
  nav { display: flex; font-family: 'Alegreya Sans', sans-serif; }
  a { color: var(--parchment); font-weight: 500; text-decoration: none; }
  a:focus-visible { outline: 2px solid #f5e9d0; outline-offset: -2px; }

  .mark { position: relative; display: inline-flex; }
  .dot { position: absolute; top: -0.2rem; right: -0.3rem; width: 0.7rem; height: 0.7rem; border: 2px solid var(--leather); border-radius: 999px; background: #e8533f; }

  .header { gap: 0.25rem; }
  .header a {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
    border-radius: 0.5rem;
    font-size: 1.125rem;
  }
  .header a:hover { background: rgba(236, 220, 182, 0.12); }
  a[aria-current], .header a[aria-current]:hover { background: var(--gold); color: var(--ink); font-weight: 700; }

  .bottom {
    position: fixed;
    inset: auto 0 0;
    z-index: 30;
    height: calc(3.75rem + env(safe-area-inset-bottom, 0px));
    padding-bottom: env(safe-area-inset-bottom, 0px);
    background: var(--leather);
    border-top: 1px solid rgba(236, 220, 182, 0.25);
  }
  .bottom a {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.125rem;
    font-size: 0.8125rem;
  }
  .bottom :global(.icon) { width: 1.5rem; height: 1.5rem; }
  @media (max-width: 359px) { .bottom a { letter-spacing: -0.03em; } }
  @media (min-width: 1024px) { .bottom { display: none; } }
</style>
