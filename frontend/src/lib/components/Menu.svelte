<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon, { type IconName } from './Icon.svelte';
  interface Props {
    label: string;
    icon?: IconName;
    /** Reemplaza al ícono, por ejemplo por la foto de la cuenta. */
    trigger?: Snippet;
    children: Snippet;
  }

  let { label, icon = 'dots', trigger, children }: Props = $props();
  let open = $state(false);
  let up = $state(false);
  let box = $state<HTMLDetailsElement>();
</script>

<svelte:window
  onclick={(event) => { if (open && !box?.contains(event.target as Node)) open = false; }}
  onkeydown={(event) => { if (event.key === 'Escape') open = false; }}
/>

<!-- Se cierra al elegir una opción, al tocar afuera o con Escape. Un campo adentro no la cierra. -->
<details class="menu-box" bind:open bind:this={box}>
  <summary class="btn-icon" aria-label={label} title={label} onclick={(event) => (up = event.currentTarget.getBoundingClientRect().bottom + 180 > innerHeight)}>{#if trigger}{@render trigger()}{:else}<Icon name={icon} />{/if}</summary>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="popover" class:up onclick={(event) => { if (!(event.target as Element).closest('label')) open = false; }}>{@render children()}</div>
</details>

<style>
  .menu-box { position: relative; flex-shrink: 0; }
  summary { list-style: none; cursor: pointer; }
  summary::-webkit-details-marker { display: none; }
  .popover { position: absolute; right: 0; top: calc(100% + 0.25rem); z-index: 20; }
  .popover.up { top: auto; bottom: calc(100% + 0.25rem); }
</style>
