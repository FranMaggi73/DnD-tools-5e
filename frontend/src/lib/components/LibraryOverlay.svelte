<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import LibraryPanel from './LibraryPanel.svelte';
  const dispatch = createEventDispatcher();
</script>

<div class="modal modal-open z-[90]" role="dialog" aria-modal="true" aria-label="Biblioteca de consulta">
  <div class="card-parchment w-full max-w-3xl max-h-[92dvh] min-h-0 flex flex-col border-2 border-secondary">
    <header class="flex gap-2 items-center p-3 border-b border-secondary text-neutral">
      <h2 class="font-medieval text-lg flex-1">Biblioteca de consulta</h2>
      <button class="btn btn-sm" on:click={() => dispatch('close')}>Volver a la ficha</button>
    </header>
    <div class="overflow-y-auto min-h-0 p-3"><LibraryPanel /></div>
  </div>
</div>
