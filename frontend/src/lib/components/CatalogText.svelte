<script lang="ts">
  import { catalogBlocks, type Inline } from '$lib/utils/catalogBlocks';
  /** Un texto del catálogo, con sus tablas y su énfasis. */
  let { text }: { text: string } = $props();
  let blocks = $derived(catalogBlocks(text));
</script>

{#snippet words(parts: Inline[])}{#each parts as part}{#if part.bold || part.italic}<span class={[part.bold && 'font-bold', part.italic && 'italic']}>{part.text}</span>{:else}{part.text}{/if}{/each}{/snippet}

<div class="space-y-2">
  {#each blocks as block}
    {#if block.kind === 'table'}
      <div class="scroll">
        <table>
          {#if block.head.length}<thead><tr>{#each block.head as cell}<th scope="col">{@render words(cell)}</th>{/each}</tr></thead>{/if}
          <tbody>{#each block.rows as row}<tr>{#each row as cell}<td>{@render words(cell)}</td>{/each}</tr>{/each}</tbody>
        </table>
      </div>
    {:else}<p class="whitespace-pre-wrap break-words">{@render words(block.parts)}</p>{/if}
  {/each}
</div>

<style>
  .scroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  @media (max-width: 480px) { th, td { padding-inline: 0.25rem !important; hyphens: auto; } }
  th, td { padding: 0.25rem 0.5rem; border: 1px solid var(--rule); text-align: left; vertical-align: top; overflow-wrap: break-word; }
</style>
