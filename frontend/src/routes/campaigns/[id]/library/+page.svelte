<script lang="ts">
  import { m } from '$lib/i18n';
  import LibraryPanel from '$lib/components/LibraryPanel.svelte';
  import { headerTitle } from '$lib/stores/uiStore';
  headerTitle.set(() => m.library.title);
</script>

<main class="mx-auto max-w-4xl p-3 sm:p-6">
  <div class="page-head"><h1>{m.library.title}</h1></div>
  <div class="parchment-sheet p-3 sm:p-5"><LibraryPanel /></div>
</main>
