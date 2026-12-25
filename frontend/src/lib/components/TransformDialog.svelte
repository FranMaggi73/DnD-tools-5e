<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName, translated } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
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
  /** La que se lee. La forma que se guarda sale de `beast`. */
  let shown = $derived(beast && translated('monsters', beast));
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
      error = m.characters.forms.catalogFailed;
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
      error = m.characters.forms.sheetFailed;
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
      error = errorText(cause, m.characters.saveFailed);
    } finally {
      busy = false;
    }
  }
  async function forget(key: string) {
    error = '';
    try {
      await api.forgetForm(character.id, key);
    } catch (cause) {
      error = errorText(cause, m.characters.saveFailed);
    }
  }
</script>

<Dialog title={shown ? shown.name : m.characters.forms.transform} size="md" tall layer={60} {busy} {onClose}>
  <div class="space-y-4">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    {#if beast && shown && preview}
      <div class="figures">
        <div><small>{m.characters.armorClass}</small><strong>{preview.armorClass}</strong></div>
        <div><small>{m.characters.forms.challenge}</small><strong>{beast.challenge_rating}</strong></div>
        {#each [[m.characters.forms.walks, beast.speed.walk], [m.characters.forms.flies, beast.speed.fly], [m.characters.forms.swims, beast.speed.swim], [m.characters.forms.climbs, beast.speed.climb]] as [label, feet]}{#if feet}<div><small>{label}</small><strong>{feet}</strong></div>{/if}{/each}
      </div>
      {#if warnings.length}<p class="notice"><Icon name="warning" class="mt-0.5" /><span>{m.characters.forms.beyond(warnings.join(m.characters.forms.reasonSeparator))}</span></p>{/if}
      <ul>{#each shown.actions || [] as { name, desc }}<li class="border-t border-ink/20 py-2"><strong>{name}.</strong> {desc}</li>{/each}</ul>
      <label class="field">{m.characters.forms.temporaryHp}
        <input type="number" inputmode="numeric" min="0" max="999" class="input" bind:value={temporaryHp} aria-invalid={!validHp} />
        <small>{hp?.bound ? m.characters.forms.temporaryBound : limits?.moon ? m.characters.forms.temporaryMoon : m.characters.forms.temporaryLevel}</small>
      </label>
      {#if kind === 'wild'}
        {#if pool}<label class="flex items-center gap-2.5"><input type="checkbox" class="checkbox" bind:checked={spend} />{m.characters.forms.spend(pool.current)}</label>
        {:else}<p class="text-ink-soft">{m.characters.forms.noPool}</p>{/if}
        {#if !isKnown}<label class="flex items-center gap-2.5"><input type="checkbox" class="checkbox" bind:checked={remember} />{m.characters.forms.remember}</label>{/if}
      {/if}
    {:else}
      {#if limits}
        <div class="segmented" role="tablist" aria-label={m.characters.forms.how}>
          <button type="button" role="tab" aria-selected={kind === 'wild'} onclick={() => (kind = 'wild')}>{m.characters.forms.wildShape}</button>
          <button type="button" role="tab" aria-selected={kind === 'spell'} onclick={() => (kind = 'spell')}>{m.characters.forms.bySpell}</button>
        </div>
      {/if}
      <p>{#if kind === 'wild' && limits}{(limits.fly ? m.characters.forms.limits : limits.swim ? m.characters.forms.limitsNoFly : m.characters.forms.limitsNoFlySwim)(limits.level, challengeText(limits.challenge))}{:else}{m.characters.forms.spellLimits(ceiling)}{/if}</p>
      {#if kind === 'wild' && (known.length || limits?.known)}
        <div>
          <h3 class="group-title">{limits?.known ? m.characters.forms.knownOf(known.length, limits.known) : m.characters.forms.known}</h3>
          <ul>
            {#each known as { key, name } (key)}
              <li class="flex items-center gap-1 border-t border-ink/20"><button type="button" class="row-button min-w-0 flex-1" onclick={() => pick(key)}><strong>{catalogName('monsters', name, key)}</strong></button><button type="button" class="btn-icon shrink-0" aria-label={m.characters.forms.forget(catalogName('monsters', name, key))} onclick={() => forget(key)}><Icon name="trash" /></button></li>
            {:else}<li class="text-ink-soft">{m.characters.forms.noneKnown}</li>{/each}
          </ul>
        </div>
      {/if}
      <div>
        <label class="field">{m.characters.forms.search}<input type="search" class="input" placeholder={m.catalog.examples.beasts} bind:value={query} oninput={search} /><small>{m.characters.forms.searchHint}</small></label>
        <ul class="mt-2">
          {#each found as { slug, name, challenge_rating, catalogSource } (slug)}
            <li class="border-t border-ink/20"><button type="button" class="row-button flex items-center justify-between gap-3" onclick={() => pick(slug)}><span class="min-w-0"><strong class="block">{catalogName('monsters', name, slug)}</strong><span class="text-ink-soft">{catalogSource?.name || m.characters.forms.catalog}</span></span><span class="shrink-0 text-ink-soft">{m.characters.forms.challengeOf(challenge_rating)}</span></button></li>
          {:else}{#if query.trim()}<li>{m.characters.forms.noMatches}</li>{/if}{/each}
        </ul>
      </div>
    {/if}
  </div>
  {#snippet footer()}
    {#if beast}
      <button type="button" class="btn" disabled={busy} onclick={() => (beast = null)}>{m.characters.forms.chooseOther}</button>
      <button type="button" class="btn btn-primary" disabled={busy || !validHp || (spending && !pool?.current)} onclick={transform}>{busy ? m.characters.forms.saving : m.characters.forms.transform}</button>
    {:else}<button type="button" class="btn" onclick={onClose}>{m.common.cancel}</button>{/if}
  {/snippet}
</Dialog>
