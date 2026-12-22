<script lang="ts">
  import { page } from '$app/stores';
  interface Props {
    campaignId: string;
    /** Abajo y fija en el celular; en línea dentro del encabezado en escritorio. */
    placement: 'bottom' | 'header';
  }

  let { campaignId, placement }: Props = $props();
  const SECTIONS = [
    { path: '', label: 'Inicio', icon: '🏠' },
    { path: '/combat', label: 'Combate', icon: '⚔️' },
    { path: '/characters', label: 'Personajes', icon: '🧙‍♂️' },
    { path: '/library', label: 'Biblioteca', icon: '📚' },
    { path: '/notes', label: 'Notas', icon: '📝' }
  ];
  let base = $derived(`/campaigns/${campaignId}`);
  let current = $derived($page.url.pathname.replace(/\/$/, ''));
</script>

<nav class={placement} aria-label="Secciones de la campaña">
  {#each SECTIONS as { path, label, icon }}
    <a href={base + path} aria-current={current === base + path ? 'page' : undefined}>
      <span aria-hidden="true">{icon}</span>{label}
    </a>
  {/each}
</nav>

<style>
  nav { display: flex; font-family: 'Cinzel', serif; }
  a { color: #daa520; font-weight: 600; text-decoration: none; }
  a:focus-visible { outline: 2px solid #f5e9d0; outline-offset: -2px; }

  .header { gap: 0.25rem; }
  .header a {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
    border-radius: 0.5rem;
    font-size: 0.875rem;
  }
  .header a:hover { background: rgba(218, 165, 32, 0.15); }
  .header a[aria-current] { background: #daa520; color: #2c1810; }

  .bottom {
    position: fixed;
    inset: auto 0 0;
    z-index: 30;
    height: calc(3.75rem + env(safe-area-inset-bottom, 0px));
    padding-bottom: env(safe-area-inset-bottom, 0px);
    background: #2c1810;
    border-top: 2px solid #daa520;
  }
  .bottom a {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.125rem;
    font-size: 0.6875rem;
    letter-spacing: -0.01em;
  }
  .bottom a span { font-size: 1.25rem; line-height: 1.2; }
  .bottom a[aria-current] { background: #daa520; color: #2c1810; }
  @media (min-width: 1024px) { .bottom { display: none; } }
</style>
