<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { m } from '$lib/i18n';
  import { userStore, loadingStore } from '$lib/stores/authStore';

  onMount(() => {
    if ($loadingStore ?? true) return;

    if ($userStore) {
      goto('/dashboard');
    } else {
      goto('/login');
    }
  });
</script>

<div class="flex items-center justify-center h-screen">
  <span class="loading loading-spinner loading-lg text-[#ecdcb6]" role="status" aria-label={m.common.loading}></span>
</div>
