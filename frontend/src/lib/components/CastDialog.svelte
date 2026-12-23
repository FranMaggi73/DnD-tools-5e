<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { doc, onSnapshot } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { api } from '$lib/api/api';
  import { catalogApi } from '$lib/api/catalog';
  import type { CatalogSpell, CharacterBuild } from '$lib/rules/characterBuilder';
  import { suggestedPools, toPool } from '$lib/rules/classResources';
  import { castSource, castSources, sourceLabel } from '$lib/rules/spellcasting';
  import { resourcePools, type ResourcePool } from '$lib/rules/tablePlay';
  import type { Character } from '$lib/types';
  import Dialog from './Dialog.svelte';
  import RollText from './RollText.svelte';
  interface Props {
    character: Character;
    spell: CharacterBuild['spells'][number];
    onClose: () => void;
  }

  let { character, spell, onClose }: Props = $props();
  let pools = $state<ResourcePool[]>([]);
  let loading = $state(true);
  let busy = $state(false);
  let error = $state('');
  let detail = $state<CatalogSpell | null>(null);
  let concentration = $state(false);
  // El contador elegido, «ritual» u «other»: esos dos no gastan ningún espacio.
  let picked = $state('');
  let sources = $derived(castSources(spell.level, pools));
  let choice = $derived(picked || sources.find((source) => source.left)?.id || '');
  let source = $derived(sources.find((entry) => entry.id === choice));
  let current = $derived(character.rules.concentration);
  let pending = $derived(character.rules.concentrationSaveDC !== null);
  let missing = $derived(suggestedPools(character).map((pool) => toPool(pool, '')).filter((pool) => castSource(pool) && !pools.some((entry) => entry.name === pool.name)));
  let ready = $derived(!busy && !loading && (spell.level === 0 || !!choice) && !(concentration && pending));

  onMount(() => {
    const { key } = untrack(() => spell);
    if (key) catalogApi.getSpell(key).then((found) => { detail = found; concentration = found.concentration; }).catch(() => {});
    return onSnapshot(
      doc(db, 'character_resources', untrack(() => character.id)),
      (snapshot) => {
        const data = snapshot.data();
        pools = data?.instanceId === (character.instanceId || '') ? resourcePools(data.poolsJson) : [];
        loading = false;
      },
      () => { error = 'No se pudieron leer los espacios.'; loading = false; }
    );
  });
  async function run(action: () => Promise<unknown>, close = false) {
    if (busy) return;
    busy = true; error = '';
    try { await action(); if (close) onClose(); }
    catch (cause) { error = cause instanceof Error ? cause.message : 'No se pudo lanzar.'; }
    finally { busy = false; }
  }
  const cast = () => run(() => api.castSpell(character.id, {
    name: spell.name, level: spell.level, concentration, poolId: source?.id || '',
    ...(choice === 'ritual' || choice === 'other' ? { free: choice } : {})
  }), true);
  const addSlots = () => run(() => api.changeResource(character.id, { kind: 'add', pools: missing.map((pool) => ({ ...pool, id: api.newResourceId() })) }));
</script>

<Dialog title={`Lanzar ${spell.name}`} subtitle={spell.level ? `Hechizo de nivel ${spell.level}` : 'Truco'} size="sm" layer={70} {busy} {onClose}>
  <div class="space-y-4">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    {#if detail}
      <p class="text-ink-soft">{detail.castingTime}, {detail.range}, {detail.duration}.</p>
    {/if}
    {#if spell.level > 0}
      <fieldset class="space-y-1" disabled={busy}>
        <legend class="group-title">Con qué lo lanza</legend>
        {#if loading}<p role="status">Buscando los espacios…</p>
        {:else}
          {#each sources as option (option.id)}
            <label class={['option', !option.left && 'spent']}>
              <input type="radio" class="radio" name="cast-source" value={option.id} checked={choice === option.id} disabled={!option.left} onchange={() => (picked = option.id)} />
              <span class="min-w-0 flex-1">{sourceLabel(option)}</span><span>{option.left ? `quedan ${option.left} de ${option.max}` : 'no quedan'}</span>
            </label>
          {/each}
          {#if missing.length}
            <p>{sources.length ? 'Faltan contadores de espacios que le corresponden a la ficha.' : 'La ficha todavía no lleva la cuenta de los espacios.'} <button type="button" class="btn btn-xs mt-1" onclick={addSlots}>Agregar los contadores</button></p>
          {:else if !sources.length}<p>No tiene espacios para un hechizo de nivel {spell.level}.</p>{/if}
          {#if detail?.ritual}
            <label class="option"><input type="radio" class="radio" name="cast-source" checked={choice === 'ritual'} onchange={() => (picked = 'ritual')} /><span>Como ritual: tarda 10 minutos más y no gasta espacio</span></label>
          {/if}
          <label class="option"><input type="radio" class="radio" name="cast-source" checked={choice === 'other'} onchange={() => (picked = 'other')} /><span>Sin gastar un espacio, por un rasgo o un objeto</span></label>
        {/if}
      </fieldset>
    {/if}
    {#if source && source.level > spell.level && detail?.higherLevel}<p class="whitespace-pre-wrap break-words"><RollText text={detail.higherLevel} label={spell.name} author={character.name} /></p>{/if}
    <label class="flex min-h-11 items-center gap-2.5"><input type="checkbox" class="checkbox" bind:checked={concentration} />Necesita concentración</label>
    {#if concentration && pending}<p class="notice">Primero hay que resolver la salvación de concentración en {current}.</p>
    {:else if concentration && current}<p class="notice" role="status">Se está concentrando en {current}. Al lanzar este, {current} termina.</p>{/if}
  </div>
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={onClose}>Cancelar</button>
    <button type="button" class="btn btn-primary" disabled={!ready} onclick={cast}>{busy ? 'Lanzando…' : 'Lanzar'}</button>
  {/snippet}
</Dialog>

<style>
  .option { display: flex; align-items: center; gap: 0.75rem; min-height: 2.75rem; padding-block: 0.25rem; border-top: 1px solid var(--rule); }
  .spent { color: var(--ink-soft); }
</style>
