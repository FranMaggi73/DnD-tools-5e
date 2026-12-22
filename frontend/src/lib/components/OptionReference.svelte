<script lang="ts">
  import { catalogApi } from '$lib/api/catalog';
  import { featuresAtLevel, tableAtLevel, type CharacterOption } from '$lib/rules/characterBuilder';
  import { mechanicalLines, statusLabel } from '$lib/utils/catalogLabels';
  const columnLabel = (name: string) => (/^[1-9](st|nd|rd|th)?$/.test(name) ? `Espacios nivel ${parseInt(name)}` : name);
  interface Props {
    optionKey?: string;
    level?: number;
    /** En la biblioteca la ficha es lo que se fue a ver: arranca abierta. */
    open?: boolean;
  }

  let { optionKey = '', level = 1, open = false }: Props = $props();
  let option = $state<CharacterOption | null>(null);
  let error = $state('');
  let current = '';
  async function load(key: string) {
    current = key;
    option = null;
    error = '';
    if (!key) return;
    try {
      const result = await catalogApi.getOption(key);
      if (current === key) option = result;
    } catch {
      if (current === key) error = 'No se pudo cargar la referencia.';
    }
  }
  $effect(() => {
    load(optionKey);
  });
</script>

{#if error}<p class="notice">{error} <button type="button" class="btn-quiet" onclick={() => load(optionKey)}>Reintentar</button></p>{/if}
{#if option}
  <details class="fold" {open}>
    <summary>{option.name}: rasgos y reglas</summary>
    <div class="space-y-2">
      <p class="text-ink-soft">
        <a class="link" href={`/sources#${option.catalogSource.key}`} target="_blank" rel="noreferrer">{option.catalogSource.name}, {option.catalogSource.edition}</a>.
        {statusLabel(option.catalogSource.status)}{#if option.contentMode}. Trae los datos y la referencia; la descripción completa está en la publicación.{/if}
      </p>
      {#each option.references || [] as ref}<a class="link block" href={ref.url} target="_blank" rel="noreferrer">Consultar en {ref.provider}{ref.page ? `, página ${ref.page}` : ''}</a>{/each}
      {#each mechanicalLines(option) as line}<p>{line}</p>{/each}
      {#if option.desc}<p class="whitespace-pre-wrap break-words">{option.desc}</p>{/if}
      {#if option.prerequisite}<p>Requisitos: {option.prerequisite}</p>{/if}
      {#if tableAtLevel(option, level).length}
        <dl class="grid grid-cols-[1fr_auto] gap-x-4 sm:grid-cols-[1fr_auto_1fr_auto]">
          {#each tableAtLevel(option, level) as cell}<dt>{columnLabel(cell.name)}</dt><dd class="font-bold text-right">{cell.value}</dd>{/each}
        </dl>
      {/if}
      <div>
        {#each featuresAtLevel(option, level) as feature}
          {const levels = feature.levels.filter((n) => n <= level).join(', ')}
          {#if feature.desc}
            <details class="fold">
              <summary><span>{feature.name}{#if levels}<span class="font-normal text-ink-soft"> nivel {levels}</span>{/if}</span></summary>
              <p class="whitespace-pre-wrap break-words">{feature.desc}</p>
            </details>
          {:else}<p class="border-t border-ink/20 py-2">{feature.name}{#if levels}<span class="text-ink-soft"> nivel {levels}</span>{/if}</p>{/if}
        {/each}
      </div>
    </div>
  </details>
{/if}
