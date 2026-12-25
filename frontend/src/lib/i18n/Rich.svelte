<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Part } from './types';
  interface Props {
    parts: Part[];
    /** Cómo se ve cada pedazo marcado. Si falta, va en negrita. */
    mark?: Snippet<[string, string]>;
  }

  // Frases con un enlace o algo destacado en el medio: cada idioma decide en qué orden va.
  let { parts, mark }: Props = $props();
</script>

{#each parts as part}{#if typeof part === 'string'}{part}{:else if mark}{@render mark(part.text, part.tag)}{:else}<strong>{part.text}</strong>{/if}{/each}
