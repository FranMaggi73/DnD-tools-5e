<script lang="ts">
  import type { Snippet } from 'svelte';
  import { m } from '$lib/i18n';
  import Icon from './Icon.svelte';
  interface Props {
    title: string;
    subtitle?: string;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    /** Alto fijo: evita que la ventana salte cuando cambia la lista de adentro. */
    tall?: boolean;
    /** Mientras guarda no se puede cerrar. */
    busy?: boolean;
    /** En un formulario, tocar afuera por error haría perder lo escrito. */
    closeOnBackdrop?: boolean;
    closeOnEscape?: boolean;
    layer?: number;
    onClose?: () => void;
    /** Queda fijo debajo del título. */
    top?: Snippet;
    children: Snippet;
    footer?: Snippet;
  }

  let { title, subtitle, size = 'md', tall = false, busy = false, closeOnBackdrop = false, closeOnEscape = true, layer = 50, onClose, top, children, footer }: Props = $props();

  const id = $props.id();
  let shell = $state<HTMLElement>();
  let pressedOutside = false;

  function close() {
    if (!busy) onClose?.();
  }
  // El foco entra a la ventana al abrirla y vuelve a donde estaba al cerrarla.
  function hold(sheet: HTMLElement) {
    const before = document.activeElement as HTMLElement | null;
    if (!sheet.contains(before)) (sheet.querySelector<HTMLElement>('[data-autofocus]') ?? sheet).focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }
  function onkeydown(event: KeyboardEvent) {
    // Con una ventana sobre otra, solo responde la de adelante.
    if (!shell || [...document.querySelectorAll('.dialog-shell')].at(-1) !== shell) return;
    if (event.key === 'Escape' && closeOnEscape) return close();
    if (event.key !== 'Tab') return;
    const stops = [...shell.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex="0"]')].filter(
      (element) => element.checkVisibility() && !element.matches(':disabled')
    );
    const active = document.activeElement;
    const leaving = event.shiftKey ? active === stops[0] || active === shell.firstElementChild : active === stops.at(-1);
    if (!stops.length || (shell.contains(active) && !leaving)) return;
    event.preventDefault();
    (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
  }
</script>

<svelte:window {onkeydown} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
  class="dialog-shell modal-open"
  style:z-index={layer}
  bind:this={shell}
  onpointerdown={(event) => (pressedOutside = event.target === event.currentTarget)}
  onclick={(event) => { if (closeOnBackdrop && pressedOutside && event.target === event.currentTarget) close(); }}
>
  <div class="dialog parchment-sheet {size}" class:tall role="dialog" aria-modal="true" aria-labelledby={id} tabindex="-1" {@attach hold}>
    <header>
      <div class="min-w-0 flex-1">
        <h2 {id}>{title}</h2>
        {#if subtitle}<p>{subtitle}</p>{/if}
      </div>
      <button type="button" class="btn-icon" aria-label={m.common.close} disabled={busy} onclick={close}><Icon name="close" /></button>
    </header>
    {#if top}<div class="top">{@render top()}</div>{/if}
    <div class="body">{@render children()}</div>
    {#if footer}<footer>{@render footer()}</footer>{/if}
  </div>
</div>

<style>
  .dialog-shell { position: fixed; inset: 0; display: grid; place-items: center; padding: 0.5rem; }
  .dialog { display: flex; flex-direction: column; width: 100%; max-height: calc(100dvh - 1rem); overflow: hidden; font-size: 1.0625rem; text-align: left; outline: none; }
  .sm { max-width: 28rem; }
  .md { max-width: 40rem; }
  .lg { max-width: 58rem; }
  .xl { max-width: 76rem; }
  .tall { height: 100%; }
  header { display: flex; align-items: flex-start; gap: 0.75rem; padding: 0.625rem 0.5rem 0.625rem 1rem; }
  h2 { padding-top: 0.5rem; font-size: clamp(1.25rem, 4.5vw, 1.5rem); line-height: 1.2; overflow-wrap: anywhere; }
  header p { margin-top: 0.125rem; color: var(--ink-soft); }
  .top { padding: 0 1rem 0.75rem; }
  .body { flex: 1 1 auto; min-height: 0; padding: 1rem; border-top: 1px solid var(--rule); overflow-y: auto; overscroll-behavior: contain; }
  /* Un error se ve siempre, aunque la ventana esté desplazada. */
  .body :global(.notice[role='alert']) { position: sticky; top: 0; bottom: 0; z-index: 2; }
  footer { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; padding: 0.75rem 1rem; border-top: 1px solid var(--rule); }
  @media (min-width: 640px) {
    .dialog-shell { padding: 1.5rem; }
    .dialog { max-height: calc(100dvh - 3rem); }
    .tall { max-height: min(calc(100dvh - 3rem), 48rem); }
  }
  /* En el celular los botones ocupan todo el ancho: se alcanzan con el pulgar. */
  @media (max-width: 639px) { footer > :global(*) { flex: 1 1 8rem; } }
</style>
