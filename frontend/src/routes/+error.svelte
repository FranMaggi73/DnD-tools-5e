<script lang="ts">
  import { page } from '$app/stores';
  import Icon from '$lib/components/Icon.svelte';

  let error = $derived($page.error);
  let status = $derived($page.status);
</script>

<div class="mx-auto flex min-h-[80dvh] max-w-xl items-center p-4">
  <div class="parchment-sheet w-full p-6 text-center sm:p-10">
    <Icon name={status === 404 ? 'map' : status === 403 ? 'lock' : 'warning'} class="mx-auto mb-4 text-6xl" />
    <h1 class="mb-3 text-3xl">{status === 404 ? 'Esta página no existe' : status === 403 ? 'No tenés permiso para entrar' : 'Algo salió mal'}</h1>
    <p class="mb-6 text-lg">{status === 404 ? 'Puede que el enlace esté mal escrito o que la hayan borrado.' : status === 403 ? 'Pedile a quien dirige la campaña que te invite.' : error?.message || 'Hubo un error inesperado. Probá recargar la página.'}</p>
    <div class="flex flex-wrap justify-center gap-3">
      <a href="/dashboard" class="btn-ink">Ir a mis campañas</a>
      <button type="button" onclick={() => window.location.reload()} class="btn-quiet"><Icon name="restart" />Recargar</button>
    </div>
  </div>
</div>
