<script lang="ts">
  import LibraryPanel from '$lib/components/LibraryPanel.svelte';
  import { headerTitle } from '$lib/stores/uiStore';
  headerTitle.set('Biblioteca');
</script>

<main class="p-3 sm:p-6 max-w-4xl mx-auto">
  <div class="card-parchment p-3 sm:p-5">
    <h1 class="font-medieval text-2xl text-neutral mb-3">Biblioteca</h1>
    <LibraryPanel />
  </div>
</main>
