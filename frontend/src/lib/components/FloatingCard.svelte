<script lang="ts">
  import { m } from '$lib/i18n';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  interface Props {
    title: string;
    subtitle?: string;
    /** Lo que se lee cuando está achicada. */
    short: string;
    open?: boolean;
    /** Por encima de una ficha abierta: para lo que el jugador tiene que contestar. */
    urgent?: boolean;
    /** Del lado izquierdo, donde no tapa a otra. */
    side?: boolean;
    children: Snippet;
    /** Queda a la vista aunque el contenido sea largo. */
    footer?: Snippet;
  }

  let { title, subtitle = '', short, open = $bindable(true), urgent = false, side = false, children, footer }: Props = $props();
  const id = $props.id();
</script>

{#if open}
  <section class={['card parchment-sheet ui-text', { urgent, side }]} aria-labelledby={id}>
    <header>
      <div class="min-w-0 flex-1">
        <h2 {id}>{title}</h2>
        {#if subtitle}<p class="text-ink-soft break-words">{subtitle}</p>{/if}
      </div>
      <button type="button" class="btn-icon shrink-0" aria-label={m.rolls.minimize} title={m.rolls.minimize} onclick={() => (open = false)}><Icon name="minus" /></button>
    </header>
    <div class="body">{@render children()}</div>
    {#if footer}<footer>{@render footer()}</footer>{/if}
  </section>
{:else}
  <button type="button" class={['pill ui-text', { urgent, side }]} onclick={() => (open = true)}><Icon name="d20" /><span class="truncate">{short}</span></button>
{/if}

<style>
  /* Arriba del botón de dados, sin tapar la barra de abajo. */
  .card, .pill { position: fixed; right: 1rem; bottom: calc(var(--campaign-nav, 0px) + 5rem); z-index: 34; }
  .urgent { z-index: 70; }
  .side { z-index: 35; }
  @media (min-width: 1024px) { .side { right: auto; left: 1rem; bottom: 1rem; } }
  .card { display: flex; flex-direction: column; width: min(24rem, calc(100vw - 2rem)); max-height: min(30rem, calc(100dvh - var(--campaign-nav, 0px) - 10rem)); box-shadow: 0 0 0 2px var(--gold), 0 20px 40px rgba(0, 0, 0, 0.55); animation: rise 0.18s ease-out; }
  header { display: flex; align-items: flex-start; gap: 0.5rem; padding: 0.5rem 0.375rem 0.25rem 1rem; }
  h2 { padding-top: 0.4rem; font-family: inherit; font-size: 1.25rem; font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; }
  .body { min-height: 0; padding: 0.25rem 1rem 1rem; overflow-y: auto; overscroll-behavior: contain; }
  footer { display: flex; flex-wrap: wrap; gap: 0.5rem; padding: 0.75rem 1rem; border-top: 1px solid var(--rule); }
  .pill { display: inline-flex; align-items: center; gap: 0.5rem; max-width: calc(100vw - 2rem); min-height: 2.75rem; padding: 0.375rem 1rem; border-radius: 999px; background: var(--gold); color: var(--ink); font-weight: 700; box-shadow: 0 8px 20px rgba(0, 0, 0, 0.5); }
  .pill:focus-visible { outline: 3px solid #f5e9d0; outline-offset: 2px; }
  @keyframes rise { from { opacity: 0; transform: translateY(0.75rem); } }
  @media (prefers-reduced-motion: reduce) { .card { animation: none; } }
</style>
