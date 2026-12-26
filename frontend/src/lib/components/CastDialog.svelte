<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { doc, onSnapshot } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { m } from '$lib/i18n';
  import { catalogName, translated } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import { catalogApi } from '$lib/api/catalog';
  import { CatalogMissing } from '$lib/rules/catalogMissing';
  import type { CatalogSpell, CharacterBuild } from '$lib/rules/characterBuilder';
  import { castSources, missingSlots, sourceLabel } from '$lib/rules/spellcasting';
  import { resourcePools, type ResourcePool } from '$lib/rules/tablePlay';
  import { spellAction } from '$lib/rules/mapActions';
  import { combatActions } from '$lib/stores/combatActions.svelte';
  import type { Character } from '$lib/types';
  import { spellAttack } from '$lib/utils/sheetLabels';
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
  let shown = $derived(detail && translated('spells', detail));
  let name = $derived(catalogName('spells', spell.name, spell.key));
  let gone = $state(false);
  let concentration = $state(false);
  // El contador elegido, «ritual» u «other»: esos dos no gastan ningún espacio.
  let picked = $state('');
  let sources = $derived(castSources(spell.level, pools));
  let choice = $derived(picked || sources.find((source) => source.left)?.id || '');
  let source = $derived(sources.find((entry) => entry.id === choice));
  let current = $derived(catalogName('spells', character.rules.concentration));
  let pending = $derived(character.rules.concentrationSaveDC !== null);
  let missing = $derived(missingSlots(character, pools));
  let ready = $derived(!busy && !loading && (spell.level === 0 || !!choice) && !(concentration && pending));

  onMount(() => {
    const { key } = untrack(() => spell);
    if (key) catalogApi.getSpell(key).then((found) => { detail = found; concentration = found.concentration; }).catch((cause) => { gone = cause instanceof CatalogMissing; });
    return onSnapshot(
      doc(db, 'character_resources', untrack(() => character.id)),
      (snapshot) => {
        const data = snapshot.data();
        pools = data?.instanceId === (character.instanceId || '') ? resourcePools(data.poolsJson) : [];
        loading = false;
      },
      () => { error = m.builder.cast.slotsFailed; loading = false; }
    );
  });
  async function run(action: () => Promise<unknown>, close = false) {
    if (busy) return;
    busy = true; error = '';
    try { await action(); if (close) onClose(); }
    catch (cause) { error = errorText(cause, m.builder.cast.failed); }
    finally { busy = false; }
  }
  // El segundo toque de un doble toque puede caer sobre «Lanzar» apenas se abre: gastaría un espacio sin confirmarlo.
  const opened = performance.now();
  const cast = () => performance.now() - opened > 400 && run(async () => { await api.castSpell(character.id, {
    name: spell.name, level: spell.level, concentration, poolId: source?.id || '',
    ...(choice === 'ritual' || choice === 'other' ? { free: choice } : {})
  });
    // Con un mapa abierto, sigue ahí: se elige a quién o se acomoda el área.
    if (detail) combatActions.launch(character.id, spellAction(detail, name, spellAttack(character, spell.from), character.level, Math.max(spell.level, source?.level ?? spell.level)));
  }, true);
  const addSlots = () => run(() => api.changeResource(character.id, { kind: 'add', pools: missing.map((pool) => ({ ...pool, id: api.newResourceId() })) }));
</script>

<Dialog title={m.builder.cast.title(name)} subtitle={spell.level ? m.builder.cast.spellLevel(spell.level) : m.builder.cast.cantrip} size="sm" layer={70} {busy} {onClose}>
  <div class="space-y-4">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    {#if shown}
      <p class="text-ink-soft">{[shown.castingTime, shown.range, shown.duration].join(m.rules.items.separator)}.</p>
    {:else if gone}
      <p class="notice">{m.catalog.missingRules}</p>
    {/if}
    {#if spell.level > 0}
      <fieldset class="space-y-1" disabled={busy}>
        <legend class="group-title">{m.builder.cast.with}</legend>
        {#if loading}<p role="status">{m.builder.cast.loadingSlots}</p>
        {:else}
          {#each sources as option (option.id)}
            <label class={['option', !option.left && 'spent']}>
              <input type="radio" class="radio" name="cast-source" value={option.id} checked={choice === option.id} disabled={!option.left} onchange={() => (picked = option.id)} />
              <span class="min-w-0 flex-1">{sourceLabel(option)}</span><span>{option.left ? m.builder.cast.left(option.left, option.max) : m.builder.cast.noneLeft}</span>
            </label>
          {/each}
          {#if missing.length}
            <p>{sources.length ? m.builder.cast.missingSome : m.builder.cast.missingAll} <button type="button" class="btn btn-xs mt-1" onclick={addSlots}>{m.builder.cast.addCounters}</button></p>
          {:else if !sources.length}<p>{m.builder.cast.noSlots(spell.level)}</p>{/if}
          {#if detail?.ritual}
            <label class="option"><input type="radio" class="radio" name="cast-source" checked={choice === 'ritual'} onchange={() => (picked = 'ritual')} /><span>{m.builder.cast.ritual}</span></label>
          {/if}
          <label class="option"><input type="radio" class="radio" name="cast-source" checked={choice === 'other'} onchange={() => (picked = 'other')} /><span>{m.builder.cast.free}</span></label>
        {/if}
      </fieldset>
    {/if}
    {#if source && source.level > spell.level && shown?.higherLevel}<p class="whitespace-pre-wrap break-words"><RollText text={shown.higherLevel} label={spell.name} shown={name} author={character.name} /></p>{/if}
    <label class="flex min-h-11 items-center gap-2.5"><input type="checkbox" class="checkbox" bind:checked={concentration} />{m.builder.cast.needsConcentration}</label>
    {#if concentration && pending}<p class="notice">{m.builder.cast.pendingSave(current)}</p>
    {:else if concentration && current}<p class="notice" role="status">{m.builder.cast.replaces(current)}</p>{/if}
  </div>
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={onClose}>{m.common.cancel}</button>
    <button type="button" class="btn btn-primary" disabled={!ready} onclick={cast}>{busy ? m.builder.cast.casting : m.builder.cast.cast}</button>
  {/snippet}
</Dialog>

<style>
  .option { display: flex; align-items: center; gap: 0.75rem; min-height: 2.75rem; padding-block: 0.25rem; border-top: 1px solid var(--rule); }
  .spent { color: var(--ink-soft); }
</style>
