<script lang="ts" generics="T extends string">
  import Icon, { type IconName } from './Icon.svelte';
  interface Props {
    tabs: { id: T; label: string; icon?: IconName }[];
    selected: T;
    label: string;
    /** El panel que cambia: lleva este `id`, `role="tabpanel"` y `aria-labelledby={`${panel}-tab`}`. */
    panel: string;
    onSelect: (id: T) => void;
    class?: string;
  }

  let { tabs, selected, label, panel, onSelect, class: extra = '' }: Props = $props();

  // Con Tab se entra a la pestaña elegida; entre ellas se pasa con las flechas, Inicio y Fin.
  function onkeydown(event: KeyboardEvent & { currentTarget: HTMLElement }) {
    const index = tabs.findIndex(({ id }) => id === selected);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = (next + tabs.length) % tabs.length;
    onSelect(tabs[target].id);
    (event.currentTarget.children[target] as HTMLElement).focus();
  }
</script>

<!-- svelte-ignore a11y_interactive_supports_focus -->
<div class="segmented {extra}" role="tablist" aria-label={label} {onkeydown}>
  {#each tabs as { id, label, icon } (id)}
    <button type="button" role="tab" id={selected === id ? `${panel}-tab` : undefined} aria-selected={selected === id} aria-controls={selected === id ? panel : undefined} tabindex={selected === id ? 0 : -1} onclick={() => onSelect(id)}>{#if icon}<Icon name={icon} />{/if}{label}</button>
  {/each}
</div>
