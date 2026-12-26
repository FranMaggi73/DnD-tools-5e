<script lang="ts">
  import { page } from '$app/stores';
  import { privateNotes } from '$lib/stores/privateNotes.svelte';
  import { m } from '$lib/i18n';
  import Icon, { type IconName } from './Icon.svelte';
  interface Props {
    campaignId: string;
    /** Abajo y fija en el celular; en línea dentro del encabezado en escritorio. */
    placement: 'bottom' | 'header';
  }
  interface Section { path: string; label: string; icon: IconName }

  let { campaignId, placement }: Props = $props();
  const SECTIONS: Section[] = $derived([
    { path: '', label: m.navigation.home, icon: 'home' },
    { path: '/combat', label: m.navigation.combat, icon: 'swords' },
    { path: '/characters', label: m.navigation.characters, icon: 'hero' },
    { path: '/calendar', label: m.navigation.calendar, icon: 'calendar' },
    { path: '/library', label: m.navigation.library, icon: 'book' },
    { path: '/notes', label: m.navigation.notes, icon: 'quill' }
  ]);
  /** En el celular entran cinco: estas dos se abren desde «Más». */
  const FOLDED = ['/calendar', '/library'];
  let base = $derived(`/campaigns/${campaignId}`);
  let current = $derived($page.url.pathname.replace(/\/$/, ''));
  let folded = $derived(placement === 'bottom' ? SECTIONS.filter(({ path }) => FOLDED.includes(path)) : []);
  let direct = $derived(SECTIONS.filter((section) => !folded.includes(section)));
  let inFolded = $derived(folded.some(({ path }) => current === base + path));
  let open = $state(false);
  let more = $state<HTMLElement>();
  let button = $state<HTMLButtonElement>();
</script>

<svelte:window
  onclick={(event) => { if (open && !more?.contains(event.target as Node)) open = false; }}
  onkeydown={(event) => { if (open && event.key === 'Escape') { open = false; button?.focus(); } }}
/>

{#snippet link({ path, label, icon }: Section)}
  <a href={base + path} aria-current={current === base + path ? 'page' : undefined} onclick={() => (open = false)}>
    <span class="mark"><Icon name={icon} />{#if path === '/notes' && privateNotes.unread}<span class="dot"></span>{/if}</span>{label}{#if path === '/notes' && privateNotes.unread}<span class="sr-only">, {m.navigation.newNotes(privateNotes.unread)}</span>{/if}
  </a>
{/snippet}

<nav class={placement} class:open aria-label={m.navigation.campaignSections}>
  {#each direct as section (section.path)}{@render link(section)}{/each}
  {#if folded.length}
    <div class="more" bind:this={more}>
      <button type="button" class:active={inFolded} aria-expanded={open} aria-controls="more-sections" aria-current={inFolded ? 'true' : undefined} bind:this={button} onclick={() => (open = !open)}><span class="mark"><Icon name="dots" /></span>{m.navigation.more}</button>
      <div id="more-sections" class="folded" hidden={!open}>{#each folded as section (section.path)}{@render link(section)}{/each}</div>
    </div>
  {/if}
</nav>

<style>
  nav { display: flex; font-family: 'Alegreya Sans', sans-serif; }
  a, .more > button { color: var(--parchment); font-weight: 500; text-decoration: none; }
  :is(a, .more > button):focus-visible { outline: 2px solid #f5e9d0; outline-offset: -2px; }

  .mark { position: relative; display: inline-flex; }
  .dot { position: absolute; top: -0.2rem; right: -0.3rem; width: 0.7rem; height: 0.7rem; border: 2px solid var(--leather); border-radius: 999px; background: #e8533f; }

  /* Entre 1024 y 1279 px las seis secciones entran un poco más apretadas. */
  .header { gap: 0.125rem; }
  .header a {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.5rem 0.4375rem;
    border-radius: 0.5rem;
    font-size: 1rem;
    white-space: nowrap;
  }
  @media (min-width: 1280px) {
    .header { gap: 0.25rem; }
    .header a { gap: 0.5rem; padding-inline: 0.75rem; font-size: 1.125rem; }
  }
  .header a:hover { background: rgba(236, 220, 182, 0.12); }
  a[aria-current], .header a[aria-current]:hover, .more > button.active { background: var(--gold); color: var(--ink); font-weight: 700; }

  .bottom {
    position: fixed;
    inset: auto 0 0;
    z-index: 30;
    height: calc(3.75rem + env(safe-area-inset-bottom, 0px));
    padding-bottom: env(safe-area-inset-bottom, 0px);
    background: var(--leather);
    border-top: 1px solid rgba(236, 220, 182, 0.25);
  }
  /* El menú abierto pasa por encima del botón de dados. */
  .bottom.open { z-index: 45; }
  .bottom > a, .more { flex: 1 1 0; min-width: 0; }
  .bottom > a, .more > button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.125rem;
    font-size: 0.8125rem;
  }
  .more > button { width: 100%; height: 100%; }
  .bottom :global(.icon) { width: 1.5rem; height: 1.5rem; }
  .folded { position: absolute; right: 0.5rem; bottom: calc(100% + 0.5rem); min-width: 12rem; padding: 0.375rem; border: 1px solid rgba(236, 220, 182, 0.35); border-radius: 0.625rem; background: var(--leather); box-shadow: 0 12px 28px rgba(0, 0, 0, 0.5); }
  .folded a { display: flex; align-items: center; gap: 0.75rem; min-height: 3rem; padding: 0.375rem 0.75rem; border-radius: 0.375rem; font-size: 1.0625rem; }
  .folded[hidden] { display: none; }
  @media (max-width: 359px) { .bottom > a, .more > button { letter-spacing: -0.03em; } }
  @media (min-width: 1024px) { .bottom { display: none; } }
</style>
