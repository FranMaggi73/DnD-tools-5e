<script lang="ts">
  import { m } from '$lib/i18n';
  import { englishOnly } from '$lib/api/catalogText';
  import type { CatalogKind } from '$lib/api/catalogFiles';
  import Icon from './Icon.svelte';
  interface Props {
    kind: CatalogKind;
    entryKey: string;
  }

  let { kind, entryKey }: Props = $props();
</script>

{#if englishOnly(kind, entryKey)}<p class="flex items-center gap-2 text-ink-soft"><Icon name="globe" />{m.catalog.englishOnly}</p>{/if}
