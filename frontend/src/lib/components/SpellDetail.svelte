<script lang="ts">
  import type { Snippet } from 'svelte';
  import { m } from '$lib/i18n';
  import { translated } from '$lib/api/catalogText';
  import type { CatalogSpell } from '$lib/rules/characterBuilder';
  import CatalogText from './CatalogText.svelte';
  import EnglishOnly from './EnglishOnly.svelte';
  import RollText from './RollText.svelte';
  interface Props {
    spell: CatalogSpell;
    /** Quién tira los dados que nombra el texto. Sin esto, es solo de lectura. */
    author?: string;
    /** Lo que se puede hacer con el conjuro. */
    children?: Snippet;
  }

  let { spell, author = '', children }: Props = $props();
  let shown = $derived(translated('spells', spell));
  let schools = $derived(m.library.filters.schools as Record<string, string>);
</script>

<p>{schools[spell.school.toLowerCase()] || spell.school}. {shown.castingTime}, {shown.range}, {shown.duration}. {shown.components}{spell.concentration ? `. ${m.builder.spells.concentration}` : ''}{spell.ritual ? `. ${m.builder.spells.ritual}` : ''}</p>
{#snippet rules(text: string)}
  <!-- Las tablas necesitan su propio dibujo; ahí los dados quedan como texto. -->
  {#if author && !text.includes('|')}<p class="whitespace-pre-wrap break-words"><RollText {text} label={spell.name} shown={shown.name} {author} large /></p>{:else}<CatalogText {text} />{/if}
{/snippet}
{@render rules(shown.desc)}
{#if shown.higherLevel}{@render rules(shown.higherLevel)}{/if}
<p class="text-ink-soft"><a class="link" href={`/sources#${spell.catalogSource.key}`} target="_blank" rel="noreferrer">{spell.catalogSource.name}, {spell.catalogSource.edition}</a>{#if spell.contentMode}. {m.builder.spells.dataOnlyNote}{/if}</p>
<EnglishOnly kind="spells" entryKey={spell.slug} />
{#each spell.references || [] as ref}<a class="link block" href={ref.url} target="_blank" rel="noreferrer">{ref.page ? m.builder.spells.seeInPage(ref.provider, String(ref.page)) : m.builder.spells.seeIn(ref.provider)}</a>{/each}
{@render children?.()}
