<script lang="ts">
  import { page } from '$app/stores';
  import Icon from './Icon.svelte';

  interface Props {
    campaignId: string;
    isOpen?: boolean;
  }

  let { campaignId, isOpen = $bindable(false) }: Props = $props();

  let base = $derived(`/campaigns/${campaignId}`);
  let current = $derived($page.url.pathname.replace(/\/$/, ''));
  const SECTIONS = [
    { path: '', label: 'Inicio', icon: 'home' },
    { path: '/combat', label: 'Combate', icon: 'swords' },
    { path: '/characters', label: 'Personajes', icon: 'hero' },
    { path: '/library', label: 'Biblioteca', icon: 'book' },
    { path: '/notes', label: 'Notas', icon: 'quill' }
  ] as const;
  const close = () => (isOpen = false);
</script>

<svelte:window onkeydown={(event) => { if (event.key === 'Escape') close(); }} />

{#if isOpen}<div class="fixed inset-0 z-40 bg-black/60" onclick={close} aria-hidden="true"></div>{/if}

<!-- Cerrado queda «inert»: no se llega con el teclado a enlaces que no se ven. -->
<nav class:open={isOpen} inert={!isOpen} aria-label="Menú">
  <button type="button" class="btn-icon" onclick={close} aria-label="Cerrar menú"><Icon name="close" /></button>
  <a href="/dashboard" onclick={close}><Icon name="left" />Mis campañas</a>
  <hr />
  {#each SECTIONS as { path, label, icon }}
    <a href={base + path} aria-current={current === base + path ? 'page' : undefined} onclick={close}><Icon name={icon} />{label}</a>
  {/each}
  <hr />
  <a href={`/sources?campaign=${encodeURIComponent(campaignId)}`} aria-current={current === '/sources' ? 'page' : undefined} onclick={close}><Icon name="sheet" />Fuentes y licencias</a>
</nav>

<style>
  nav {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 50;
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    width: min(18rem, 85vw);
    padding: calc(0.375rem + env(safe-area-inset-top, 0px)) 0.5rem 1rem;
    background: var(--leather);
    color: var(--parchment);
    box-shadow: 0 0 40px rgba(0, 0, 0, 0.5);
    overflow-y: auto;
    transform: translateX(-105%);
    visibility: hidden;
    transition: transform 0.2s, visibility 0.2s;
  }
  .open { transform: none; visibility: visible; }
  a { display: flex; align-items: center; gap: 0.75rem; min-height: 2.75rem; padding: 0.375rem 0.75rem; border-radius: 0.5rem; font-size: 1.125rem; font-weight: 500; }
  a:hover { background: rgba(236, 220, 182, 0.12); }
  a:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  a[aria-current] { background: var(--gold); color: var(--ink); font-weight: 700; }
  hr { margin: 0.5rem 0.75rem; border-color: rgba(236, 220, 182, 0.25); }
  @media (prefers-reduced-motion: reduce) { nav { transition: none; } }
</style>
