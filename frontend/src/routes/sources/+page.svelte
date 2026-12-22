<script lang="ts">
  import { statusLabel } from '$lib/utils/catalogLabels';
  import { onMount } from 'svelte';
  import { headerTitle } from '$lib/stores/uiStore';
  import { catalogApi, type CatalogCredits, type CatalogManifest } from '$lib/api/catalog';
  let credits = $state<CatalogCredits | null>(null);
  let manifest = $state<CatalogManifest | null>(null);
  let error = $state('');
  headerTitle.set('Fuentes y licencias');
  function safeLink(value = '') {
    try {
      const url = new URL(/^https?:/i.test(value) ? value : `https://${value}`);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
    } catch {
      return undefined;
    }
  }
  async function load() {
    error = '';
    try {
      [manifest, credits] = await Promise.all([catalogApi.manifest(), catalogApi.credits()]);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudieron cargar las fuentes.';
    }
  }
  onMount(load);
</script>

<main class="mx-auto max-w-4xl space-y-4 p-3 pb-8 sm:p-6">
  <div class="page-head mb-0"><h1>Fuentes y licencias</h1></div>
  {#if error}<p class="notice" role="alert">{error}<button type="button" class="btn-quiet" onclick={load}>Reintentar</button></p>
  {:else if !credits || !manifest}<p class="flex items-center gap-3 px-1" role="status"><span class="loading loading-spinner loading-sm"></span>Cargando fuentes…</p>
  {:else}
    <section class="parchment-sheet space-y-3 p-4 sm:p-6">
      <p>El catálogo tiene {manifest.monsters.count.toLocaleString('es-AR')} monstruos, {manifest.items.count.toLocaleString('es-AR')} objetos, {(manifest.options?.count || 0).toLocaleString('es-AR')} opciones de personaje y {(manifest.spells?.count || 0).toLocaleString('es-AR')} hechizos. Cada resultado dice de qué publicación y edición sale.</p>
      <p>Los textos vienen de <a class="link" href="https://open5e.com">Open5e</a> y sus fuentes. Los derechos sobre el contenido son de sus autores. El catálogo y sus licencias se distribuyen por separado del código de la aplicación.</p>
      <p>{credits.modifications}</p>
      {#if credits.referenceRevision}<p class="break-all text-ink-soft">Revisión de referencias: {credits.referenceRevision}</p>{/if}
      <a class="link font-bold" href={manifest.notice}>Leer o descargar todos los avisos y licencias</a>
    </section>
    {#if manifest.audit}
      <section class="parchment-sheet space-y-2 p-4 sm:p-6">
        <h2 class="text-xl">Verificación de datos</h2>
        <p>Se hicieron {manifest.audit.mechanicalChecks} comparaciones de dados de golpe, progresiones y niveles de hechizos, y quedan {manifest.audit.conflicts.length} discrepancias pendientes. Esto no revisa el texto ni todas las interacciones de rasgos.</p>
        <p>Se apartaron {manifest.audit.excludedReferences} referencias por clasificación, compatibilidad o datos insuficientes.</p>
        {#each manifest.audit.corrections as correction}<p>{correction.key}: corrección de {correction.field}. <a class="link" href={correction.source} target="_blank" rel="noreferrer">Reglas oficiales</a></p>{/each}
      </section>
    {/if}
    <section class="parchment-sheet px-4 pb-2 pt-4 sm:px-6">
      <h2 class="mb-2 text-xl">Publicaciones</h2>
      {#each credits.sources as source}
        <article id={source.key} class="scroll-mt-24 space-y-1 border-t border-ink/20 py-4">
          <h3 class="text-lg">{source.display_name || source.name}</h3>
          <p>{[statusLabel(source.status), source.gamesystem?.name || '5e', source.published, source.author].filter(Boolean).join(', ')}. {source.contentMode === 'mechanics' ? 'Datos mecánicos y referencias.' : 'Texto abierto.'}</p>
          <p class="flex flex-wrap gap-x-4">
            {#if safeLink(source.permalink)}<a class="link py-2" href={safeLink(source.permalink)}>Publicación original</a>{/if}
            {#each source.licenses as license}<a href={`#license-${license.key}`} class="link py-2">Licencia {license.name}</a>{/each}
          </p>
          {#if source.attribution}<details class="fold border-t-0"><summary>Atribución y avisos de copyright</summary><p class="whitespace-pre-wrap break-words">{source.attribution}</p></details>{/if}
        </article>
      {/each}
    </section>
    <section class="parchment-sheet px-4 pb-2 pt-4 sm:px-6">
      <h2 class="mb-2 text-xl">Avisos de copyright adicionales</h2>
      {#each credits.legacyCopyrightNotices as notice}<details class="fold"><summary>{notice.title}</summary><p class="whitespace-pre-wrap break-words">{notice.copyright}</p></details>{/each}
    </section>
    <section class="parchment-sheet px-4 pb-2 pt-4 sm:px-6">
      <h2 class="mb-2 text-xl">Licencias completas</h2>
      {#each credits.licenses as license}<details class="fold scroll-mt-24" id={`license-${license.key}`}><summary>{license.name}</summary><p class="whitespace-pre-wrap break-words">{license.desc}</p></details>{/each}
    </section>
  {/if}
</main>
