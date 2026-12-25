<script lang="ts">
  import { statusLabel } from '$lib/utils/catalogLabels';
  import { onMount } from 'svelte';
  import { headerTitle } from '$lib/stores/uiStore';
  import { catalogApi, type CatalogCredits, type CatalogManifest } from '$lib/api/catalog';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import Rich from '$lib/i18n/Rich.svelte';
  import { readOpenGameContent } from '$lib/utils/openGameContent';
  let credits = $state<CatalogCredits | null>(null);
  let manifest = $state<CatalogManifest | null>(null);
  let error = $state('');
  let openContent = $derived(credits?.openGameContent ? readOpenGameContent(credits.openGameContent) : null);
  headerTitle.set(() => m.navigation.sources);
  // El catálogo trae escrito en español qué dato se corrigió. Lo que no se reconoce queda como está.
  function correctedField(field: string) {
    const slots = field.match(/^Espacios de conjuro de nivel (\d+)$/)?.[1];
    if (slots) return m.sources.spellSlots(Number(slots));
    const feature = field.match(/^Niveles de (.+)$/)?.[1];
    if (feature) return m.sources.featureLevels(feature);
    return field === 'Salvaciones' ? m.sources.savingThrows : field === 'Nombre del rasgo' ? m.sources.featureName : field;
  }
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
      error = errorText(cause, m.sources.loadFailed);
    }
  }
  onMount(load);
</script>

<main class="mx-auto max-w-4xl space-y-4 p-3 pb-8 sm:p-6">
  <div class="page-head mb-0"><h1>{m.navigation.sources}</h1></div>
  {#if error}<p class="notice" role="alert">{error}<button type="button" class="btn-quiet" onclick={load}>{m.common.retry}</button></p>
  {:else if !credits || !manifest}<p class="flex items-center gap-3 px-1" role="status"><span class="loading loading-spinner loading-sm"></span>{m.sources.loading}</p>
  {:else}
    <section class="parchment-sheet space-y-3 p-4 sm:p-6">
      <p>{m.sources.counts(manifest.monsters.count, manifest.items.count, manifest.options?.count || 0, manifest.spells?.count || 0)}</p>
      <p><Rich parts={m.sources.texts()}>{#snippet mark(text)}<a class="link" href="https://open5e.com">{text}</a>{/snippet}</Rich></p>
      <p>{m.sources.modifications}</p>
      {#if credits.referenceRevision}<p class="break-all text-ink-soft">{m.sources.revision(credits.referenceRevision)}</p>{/if}
      <a class="link font-bold" href={manifest.notice}>{m.sources.notice}</a>
    </section>
    {#if manifest.audit}
      <section class="parchment-sheet space-y-2 p-4 sm:p-6">
        <h2 class="text-xl">{m.sources.auditTitle}</h2>
        <p>{m.sources.checks(manifest.audit.mechanicalChecks, manifest.audit.conflicts.length)}</p>
        <p>{m.sources.excluded(manifest.audit.excludedReferences)}</p>
        {#each manifest.audit.corrections as correction}<p>{m.sources.correction(correction.key, correctedField(correction.field))} <a class="link" href={correction.source} target="_blank" rel="noreferrer">{m.sources.officialRules}</a></p>{/each}
      </section>
    {/if}
    <section class="parchment-sheet px-4 pb-2 pt-4 sm:px-6">
      <h2 class="mb-2 text-xl">{m.sources.publications}</h2>
      {#each credits.sources as source}
        <article id={source.key} class="scroll-mt-24 space-y-1 border-t border-ink/20 py-4">
          <h3 class="text-lg">{source.display_name || source.name}</h3>
          <p>{[statusLabel(source.status), source.gamesystem?.name || '5e', source.published, source.author].filter(Boolean).join(', ')}. {source.contentMode === 'mechanics' ? m.sources.mechanicsOnly : m.sources.openText}</p>
          <p class="flex flex-wrap gap-x-4">
            {#if safeLink(source.permalink)}<a class="link py-2" href={safeLink(source.permalink)}>{m.sources.original}</a>{/if}
            {#each source.licenses as license}<a href={`#license-${license.key}`} class="link py-2">{m.sources.license(license.name)}</a>{/each}
          </p>
          {#if source.attribution}<details class="fold border-t-0"><summary>{m.sources.attribution}</summary>{#if source.contentMode === 'mechanics'}<p>{m.sources.mechanicsNotice}</p>{:else}<p class="whitespace-pre-wrap break-words" lang="en">{source.attribution}</p>{/if}</details>{/if}
        </article>
      {/each}
    </section>
    {#if credits.openGameContent}
      <section class="parchment-sheet space-y-2 px-4 pb-2 pt-4 sm:px-6">
        <h2 class="text-xl">{m.sources.openContentTitle}</h2>
        {#if openContent}
          <p>{m.sources.openContent(openContent.publications)}</p>
          <p>{m.sources.productIdentity}</p>
          <div>
            {#each openContent.declarations as declaration (declaration.name)}<details class="fold"><summary>{m.sources.declaration(declaration.name)}</summary><p class="whitespace-pre-wrap break-words" lang="en">{declaration.text}</p><a class="link inline-block py-2" href={declaration.url} target="_blank" rel="noreferrer">{m.sources.declarationSource}</a></details>{/each}
          </div>
        {:else}<p class="whitespace-pre-wrap break-words">{credits.openGameContent}</p>{/if}
      </section>
    {/if}
    <section class="parchment-sheet px-4 pb-2 pt-4 sm:px-6">
      <h2 class="mb-2 text-xl">{m.sources.extraNotices}</h2>
      {#each credits.legacyCopyrightNotices as notice}<details class="fold"><summary>{notice.title}</summary><p class="whitespace-pre-wrap break-words" lang="en">{notice.copyright}</p></details>{/each}
    </section>
    <section class="parchment-sheet px-4 pb-2 pt-4 sm:px-6">
      <h2 class="mb-2 text-xl">{m.sources.fullLicenses}</h2>
      {#each credits.licenses as license}<details class="fold scroll-mt-24" id={`license-${license.key}`}><summary>{license.name}</summary><p class="whitespace-pre-wrap break-words" lang="en">{license.desc}</p></details>{/each}
    </section>
  {/if}
</main>
