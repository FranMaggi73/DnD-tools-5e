<script lang="ts">
  import { chooseLocale, locale, LOCALES, m, type Locale } from '$lib/i18n';
  import Icon from './Icon.svelte';
  interface Props {
    /** Dentro del menú de la cuenta ocupa un renglón; suelto va en el encabezado. */
    inMenu?: boolean;
  }

  let { inMenu = false }: Props = $props();
  let failed = $state(false);

  async function choose(event: Event & { currentTarget: HTMLSelectElement }) {
    const select = event.currentTarget;
    failed = false;
    try {
      await chooseLocale(select.value as Locale);
    } catch {
      failed = true;
    }
    // Si no se pudo cambiar, vuelve a mostrar el idioma que quedó.
    select.value = locale();
  }
</script>

<div class="language" class:inMenu>
  <label title={m.common.language}>
    <Icon name="globe" class={inMenu ? '' : 'text-xl'} />
    <span class={inMenu ? '' : 'sr-only'}>{m.common.language}</span>
    <select value={locale()} onchange={choose}>
      {#each Object.entries(LOCALES) as [code, { name }] (code)}<option value={code} lang={code}>{name}</option>{/each}
    </select>
  </label>
  {#if failed}<p class="notice" role="alert">{m.common.languageFailed}</p>{/if}
</div>

<style>
  .language { position: relative; }
  label { display: flex; align-items: center; gap: 0.5rem; min-height: 2.75rem; padding-inline: 0.5rem; }
  select { min-height: 2.25rem; padding: 0.25rem 0.375rem; border: 1px solid color-mix(in srgb, currentColor 45%, transparent); border-radius: 0.5rem; background: transparent; color: inherit; font: inherit; }
  select:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  /* La lista desplegada la dibuja el sistema: sin esto quedaría clara sobre claro. */
  option { background: var(--parchment-light); color: var(--ink); }
  .notice { position: absolute; top: 100%; right: 0; z-index: 60; width: min(18rem, 90vw); }
  .inMenu label { gap: 0.625rem; padding-inline: 0.75rem; }
  .inMenu select { flex: 1; min-width: 0; }
  .inMenu .notice { position: static; width: auto; }
</style>
