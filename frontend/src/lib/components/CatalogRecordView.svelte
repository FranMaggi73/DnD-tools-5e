<script lang="ts">
  import { catalogApi } from '$lib/api/catalog';
  import type { LibraryKind } from '$lib/rules/library';
  import { rarityLabel, weaponDamage } from '$lib/utils/itemLabels';
  import MonsterSheet from './MonsterSheet.svelte';
  import OptionReference from './OptionReference.svelte';
  interface Props {
    kind: LibraryKind;
    entryKey: string;
    /** Solo se abren las fichas de bestias: el resto de los monstruos los reservó el DM. */
    beastsOnly?: boolean;
  }

  let { kind, entryKey, beastsOnly = false }: Props = $props();
  let record = $state<any>(null);
  let error = $state('');
  let current = '';
  let level = $state(1);
  async function load(k: LibraryKind, key: string) {
    const id = (current = `${k}:${key}`);
    record = null;
    error = '';
    try {
      const data =
        k === 'monsters'
          ? await catalogApi.getMonster(key)
          : k === 'items'
            ? await catalogApi.getItem(key)
            : k === 'spells'
              ? await catalogApi.getSpell(key)
              : await catalogApi.getOption(key);
      if (id === current) record = data;
    } catch (cause) {
      if (id === current) error = cause instanceof Error ? cause.message : 'No se pudo cargar.';
    }
  }
  $effect(() => {
    load(kind, entryKey);
  });
</script>

<section class="space-y-3">
  {#if error}
    <p role="alert" class="notice">{error}<button type="button" class="btn-quiet" onclick={() => load(kind, entryKey)}>Reintentar</button></p>
  {:else if !record}<p role="status">Cargando ficha…</p>
  {:else if kind === 'monsters' && beastsOnly && record.type !== 'Beast'}<p>En esta campaña, el DM reservó las fichas de los monstruos. Podés consultar las de las bestias.</p>
  {:else if kind === 'monsters'}<MonsterSheet monster={record} />
  {:else if kind === 'options'}
    {#if ['class', 'subclass'].includes(record.type)}
      <label class="field max-w-48">Mostrar hasta el nivel<select class="select" bind:value={level}>{#each Array.from({ length: 20 }, (_, i) => i + 1) as n}<option value={n}>{n}</option>{/each}</select></label>
    {/if}
    <OptionReference optionKey={entryKey} {level} open />
  {:else}
    <div>
      <h3 class="text-xl">{record.name}</h3>
      {#if kind === 'spells'}
        <p>{record.level === 0 ? 'Truco' : `Nivel ${record.level}`}, {record.school}. {record.castingTime}, {record.range}, {record.duration}. {record.components}{record.concentration ? '. Concentración' : ''}{record.ritual ? '. Ritual' : ''}</p>
      {:else}
        <p>{[record.rarity && rarityLabel(record.rarity), ['string', 'number'].includes(typeof record.cost) && `${record.cost} po`, record.weight && `${record.weight} ${record.weight_unit || ''}`].filter(Boolean).join(', ')}</p>
        {#if record.catalogData?.weaponData}<p><strong>Daño:</strong> {weaponDamage(record.catalogData.weaponData)}{record.catalogData.weaponData.properties.versatile ? `, ${record.catalogData.weaponData.properties.versatile} a dos manos` : ''}</p>{/if}
      {/if}
      <p class="text-ink-soft"><a class="link" href={`/sources#${record.catalogSource.key}`} target="_blank" rel="noreferrer">{record.catalogSource.name}, {record.catalogSource.edition}</a>{#if record.contentMode}. Trae solo los datos; las reglas completas están en la publicación.{/if}</p>
    </div>
    <p class="whitespace-pre-wrap break-words">{record.desc}</p>
    {#if record.higherLevel}<p class="whitespace-pre-wrap">{record.higherLevel}</p>{/if}
    {#each record.references || [] as ref}<a class="link block" href={ref.url} target="_blank" rel="noreferrer">Consultar en {ref.provider}</a>{/each}
  {/if}
</section>
