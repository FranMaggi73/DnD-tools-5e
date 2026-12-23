<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { doc, onSnapshot } from 'firebase/firestore';
  import debounce from 'lodash/debounce';
  import { db } from '$lib/firebase';
  import { api } from '$lib/api/api';
  import { catalogApi } from '$lib/api/catalog';
  import { getCreature } from '$lib/api/creatures';
  import { normalizeBuild } from '$lib/rules/characterBuilder';
  import { beyondLimits, challengeText, formHp, makeForm, wildShapeLimits, wildShapePool, type Form } from '$lib/rules/forms';
  import { resourcePools, type ResourcePool } from '$lib/rules/tablePlay';
  import type { Character, Monster, MonsterSummary } from '$lib/types';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';
  interface Props {
    character: Character;
    onClose: () => void;
  }

  let { character, onClose }: Props = $props();
  let limits = $derived(wildShapeLimits(character));
  let kind = $state<Form['kind']>(untrack(() => (wildShapeLimits(character) ? 'wild' : 'spell')));
  let known = $derived(normalizeBuild(character.build).knownForms);
  /** Con un conjuro como Polymorph, el tope es el nivel del personaje. */
  let ceiling = $derived(kind === 'wild' && limits ? limits.challenge : character.level);
  let query = $state('');
  let found = $state.raw<MonsterSummary[]>([]);
  let beast = $state.raw<Monster | null>(null);
  let temporaryHp = $state<number | null>(0);
  let spend = $state(true);
  let remember = $state(true);
  let busy = $state(false);
  let error = $state('');

  let pools = $state.raw<ResourcePool[]>([]);
  $effect(() => onSnapshot(doc(db, 'character_resources', character.id), (snapshot) => {
    const data = snapshot.data();
    pools = data?.instanceId === (character.instanceId || '') ? resourcePools(data.poolsJson) : [];
  }, () => {}));
  let pool = $derived(wildShapePool(character, pools));

  async function look(text: string, max: number) {
    try {
      const results = await catalogApi.searchBeasts(text, max);
      if (text === query.trim() && max === ceiling) found = results;
    } catch {
      error = 'No se pudo cargar el catálogo. Reintentá en un momento.';
    }
  }
  const search = debounce(() => look(query.trim(), ceiling), 150);
  onDestroy(() => search.cancel());
  $effect(() => { const max = ceiling; untrack(() => look(query.trim(), max)); });

  async function pick(slug: string) {
    error = '';
    try {
      beast = await getCreature(slug);
    } catch {
      error = 'No se pudo cargar esa ficha. Volvé a elegirla.';
    }
  }
  let hp = $derived(beast && formHp(beast, kind, limits));
  $effect(() => { temporaryHp = hp?.amount ?? 0; });
  let preview = $derived(beast && makeForm(character, beast, kind));
  let warnings = $derived(beast && kind === 'wild' && limits ? beyondLimits(beast, limits) : []);
  let isKnown = $derived(!!beast && known.some((entry) => entry.key === beast!.slug));
  let validHp = $derived(Number.isInteger(temporaryHp) && temporaryHp! >= 0 && temporaryHp! <= 999);
  let spending = $derived(kind === 'wild' && !!pool && spend);

  async function transform() {
    if (busy || !beast || !validHp) return;
    busy = true;
    error = '';
    try {
      await api.takeForm(character.id, beast, { kind, temporaryHp: temporaryHp!, spend: spending, remember: kind === 'wild' && !isKnown && remember });
      onClose();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo guardar.';
    } finally {
      busy = false;
    }
  }
  async function forget(key: string) {
    error = '';
    try {
      await api.forgetForm(character.id, key);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo guardar.';
    }
  }
</script>

<Dialog title={beast ? beast.name : 'Transformarse'} size="md" tall layer={60} {busy} {onClose}>
  <div class="space-y-4">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    {#if beast && preview}
      <div class="figures">
        <div><small>CA</small><strong>{preview.armorClass}</strong></div>
        <div><small>Desafío</small><strong>{beast.challenge_rating}</strong></div>
        {#each [['Camina', beast.speed.walk], ['Vuela', beast.speed.fly], ['Nada', beast.speed.swim], ['Trepa', beast.speed.climb]] as [label, feet]}{#if feet}<div><small>{label}</small><strong>{feet}</strong></div>{/if}{/each}
      </div>
      {#if warnings.length}<p class="notice"><Icon name="warning" class="mt-0.5" /><span>Pasa lo que permite su nivel de druida: {warnings.join(', y ')}. Consultalo con el DM.</span></p>{/if}
      <ul>{#each beast.actions || [] as { name, desc }}<li class="border-t border-ink/20 py-2"><strong>{name}.</strong> {desc}</li>{/each}</ul>
      <label class="field">Vida temporal que gana
        <input type="number" inputmode="numeric" min="0" max="999" class="input" bind:value={temporaryHp} aria-invalid={!validHp} />
        <small>{hp?.bound ? 'Es la vida de la bestia. Al llegar a 0, vuelve a su forma.' : `Con las reglas de 2024 conserva su propia vida y suma ${limits?.moon ? 'tres veces su nivel' : 'su nivel'} de druida como vida temporal.`} No se suma a la que ya tenga: queda la más alta.</small>
      </label>
      {#if kind === 'wild'}
        {#if pool}<label class="flex items-center gap-2.5"><input type="checkbox" class="checkbox" bind:checked={spend} />Gastar un uso de Forma salvaje ({pool.current === 1 ? 'queda 1' : `quedan ${pool.current}`})</label>
        {:else}<p class="text-ink-soft">No lleva el contador de Forma salvaje. Se agrega en Recursos.</p>{/if}
        {#if !isKnown}<label class="flex items-center gap-2.5"><input type="checkbox" class="checkbox" bind:checked={remember} />Guardarla entre las formas conocidas</label>{/if}
      {/if}
    {:else}
      {#if limits}
        <div class="segmented" role="tablist" aria-label="Cómo se transforma">
          <button type="button" role="tab" aria-selected={kind === 'wild'} onclick={() => (kind = 'wild')}>Forma salvaje</button>
          <button type="button" role="tab" aria-selected={kind === 'spell'} onclick={() => (kind = 'spell')}>Por un conjuro</button>
        </div>
      {/if}
      <p>{#if kind === 'wild' && limits}Con nivel {limits.level} de druida, bestias de hasta desafío {challengeText(limits.challenge)}{limits.fly ? '' : ', que no vuelen'}{limits.swim ? '' : ' ni naden'}.{:else}Para Polymorph y conjuros parecidos: bestias de hasta desafío {ceiling}, que es su nivel.{/if}</p>
      {#if kind === 'wild' && (known.length || limits?.known)}
        <div>
          <h3 class="group-title">Formas conocidas{limits?.known ? ` (${known.length} de ${limits.known})` : ''}</h3>
          <ul>
            {#each known as { key, name } (key)}
              <li class="flex items-center gap-1 border-t border-ink/20"><button type="button" class="row-button min-w-0 flex-1" onclick={() => pick(key)}><strong>{name}</strong></button><button type="button" class="btn-icon shrink-0" aria-label={`Sacar ${name} de las formas conocidas`} onclick={() => forget(key)}><Icon name="trash" /></button></li>
            {:else}<li class="text-ink-soft">Elegí una abajo y queda guardada para la próxima.</li>{/each}
          </ul>
        </div>
      {/if}
      <div>
        <label class="field">Buscar una bestia<input type="search" class="input" placeholder="wolf, bear, spider…" bind:value={query} oninput={search} /><small>El catálogo está en inglés.</small></label>
        <ul class="mt-2">
          {#each found as { slug, name, challenge_rating, catalogSource } (slug)}
            <li class="border-t border-ink/20"><button type="button" class="row-button flex items-center justify-between gap-3" onclick={() => pick(slug)}><span class="min-w-0"><strong class="block">{name}</strong><span class="text-ink-soft">{catalogSource?.name || 'Catálogo'}</span></span><span class="shrink-0 text-ink-soft">Desafío {challenge_rating}</span></button></li>
          {:else}{#if query.trim()}<li>No hay bestias con ese nombre que pueda tomar.</li>{/if}{/each}
        </ul>
      </div>
    {/if}
  </div>
  {#snippet footer()}
    {#if beast}
      <button type="button" class="btn" disabled={busy} onclick={() => (beast = null)}>Elegir otra</button>
      <button type="button" class="btn btn-primary" disabled={busy || !validHp || (spending && !pool?.current)} onclick={transform}>{busy ? 'Guardando…' : 'Transformarse'}</button>
    {:else}<button type="button" class="btn" onclick={onClose}>Cancelar</button>{/if}
  {/snippet}
</Dialog>
