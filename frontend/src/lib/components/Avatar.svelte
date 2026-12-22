<script lang="ts">
  interface Props {
    src?: string | null;
    name?: string | null;
    class?: string;
  }

  let { src = '', name = '', class: className = '' }: Props = $props();
  // Las fotos de Google pueden faltar o no cargar: en ese caso quedan las iniciales.
  let failed = $state('');
  let initials = $derived(
    (name || '?').trim().split(/\s+/).slice(0, 2).map((word) => [...word][0]?.toUpperCase() || '').join('') || '?'
  );
</script>

{#if src && failed !== src}
  <img {src} alt={name || 'Usuario'} referrerpolicy="no-referrer" class="object-cover w-full h-full {className}" onerror={() => (failed = src || '')} />
{:else}
  <span class="flex items-center justify-center w-full h-full bg-primary text-white font-medieval font-bold {className}" role="img" aria-label={name || 'Usuario'}>{initials}</span>
{/if}
