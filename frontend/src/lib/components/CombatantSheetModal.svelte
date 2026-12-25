<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { doc, onSnapshot } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { fromDoc } from '$lib/api/firestore';
  import { open5eApi } from '$lib/api/api';
  import { getCreature } from '$lib/api/creatures';
  import { m } from '$lib/i18n';
  import { catalogName, fighterName } from '$lib/api/catalogText';
  import { isOwn } from '$lib/rules/creatures';
  import { CatalogMissing } from '$lib/rules/catalogMissing';
  import { ownCreatures } from '$lib/stores/creatures.svelte';
  import type { Character, Combatant, Monster, MonsterSummary } from '$lib/types';
  import { characterInCombat, isLinkedCharacter } from '$lib/utils/combatSheet';
  import CombatCharacterPanel from './CombatCharacterPanel.svelte';
  import MonsterSheet from './MonsterSheet.svelte';
  import Dialog from './Dialog.svelte';
  import StateChips from './StateChips.svelte';
  interface Props {
    combatant: Combatant;
    currentId?: string;
    round?: number;
    onClose?: () => void;
  }

  let { combatant, currentId = '', round = 0, onClose }: Props = $props();
  let character = $state<Character | null>(null);
  let monster = $state<Monster | null>(null);
  let loading = $state(true);
  let error = $state('');
  /** Ya no está en el catálogo: volver a pedirla no cambia nada. */
  let removed = $state(false);
  let query = $state('');
  let choices = $state<MonsterSummary[]>([]);
  let request = 0;
  let unsubscribe: (() => void) | undefined;
  onDestroy(() => {
    request++;
    unsubscribe?.();
  });
  function load() {
    request++;
    unsubscribe?.();
    unsubscribe = undefined;
    loading = true;
    error = '';
    removed = false;
    character = null;
    monster = null;
    choices = [];
    query = combatant.name;
    if (combatant.characterId) {
      const token = request;
      unsubscribe = onSnapshot(
        doc(db, 'characters', combatant.characterId),
        (snapshot) => {
          if (token !== request) return;
          character = snapshot.exists() ? fromDoc<Character>(snapshot) : null;
          error =
            !character || !isLinkedCharacter(combatant, character)
              ? m.combat.sheet.characterGone
              : '';
          loading = false;
        },
        () => {
          if (token === request) {
            error = m.combat.sheet.characterFailed;
            loading = false;
          }
        },
      );
    } else if (combatant.monsterSlug) loadMonster(combatant.monsterSlug);
    else search(true);
  }
  async function loadMonster(slug: string) {
    const token = ++request;
    loading = true;
    error = '';
    removed = false;
    monster = null;
    choices = [];
    try {
      const value = await getCreature(slug);
      if (token === request) monster = value;
    } catch (cause) {
      if (token !== request) return;
      removed = cause instanceof CatalogMissing;
      error = removed ? m.catalog.missingFighter : isOwn(slug) ? m.combat.sheet.ownGone : m.combat.sheet.referenceFailed;
    } finally {
      if (token === request) loading = false;
    }
  }
  async function search(auto = false) {
    if (!query.trim()) return;
    const token = ++request;
    loading = true;
    error = '';
    removed = false;
    monster = null;
    choices = [];
    try {
      const result = await open5eApi.searchMonsters(query);
      if (token !== request) return;
      const known: MonsterSummary[] = [...ownCreatures.find(query), ...result.results];
      const exact = known.filter((entry) => entry.name.toLowerCase() === query.trim().toLowerCase());
      if (auto && exact.length === 1) {
        await loadMonster(exact[0].slug);
        return;
      }
      choices = known;
      if (!choices.length) error = m.combat.sheet.notFound;
    } catch {
      if (token === request) error = m.combat.sheet.catalogFailed;
    } finally {
      if (token === request) loading = false;
    }
  }
  let sheetCharacter = $derived(character && isLinkedCharacter(combatant, character) ? characterInCombat(character, combatant) : null);
  let combatantId = $derived(combatant.id);
  $effect(() => {
    combatantId;
    untrack(load);
  });
</script>

<Dialog title={fighterName(combatant)} subtitle={sheetCharacter ? m.combat.sheet.classLevel(sheetCharacter.class, sheetCharacter.level) : m.combat.sheet.initiative(combatant.initiative)} size="lg" tall layer={60} closeOnBackdrop {onClose}>
  <div class="space-y-4">
    {#if error}<p role="status" class="notice">{error}{#if !removed}<button type="button" class="btn-quiet shrink-0" disabled={loading} onclick={load}>{m.common.retry}</button>{/if}</p>{/if}
    {#if loading}<p class="flex items-center gap-2 py-6 justify-center" role="status"><span class="loading loading-spinner loading-sm"></span> {m.combat.sheet.loading}</p>{/if}
    {#if !sheetCharacter}<StateChips conditions={combatant.conditions} rules={combatant.rules} />{/if}
    {#if sheetCharacter}
      <CombatCharacterPanel character={sheetCharacter} fighter={combatant} {currentId} {round} />
    {:else if monster}
      <MonsterSheet {monster} {combatant} />
    {:else if !loading}
      <div class="figures">
        <div><small>{m.combat.hp}</small><strong>{m.combat.currentOf(combatant.currentHp, combatant.maxHp)}</strong></div>
        <div><small>{m.combat.ac}</small><strong>{combatant.armorClass}</strong></div>
        <div><small>{m.combat.initiative}</small><strong>{combatant.initiative}</strong></div>
        {#if combatant.temporaryHp}<div><small>{m.combat.temporaryHp}</small><strong>{combatant.temporaryHp}</strong></div>{/if}
      </div>
    {/if}
    {#if !combatant.characterId}
      <details class="fold" open={!monster && !loading}>
        <summary>{monster ? m.combat.sheet.useAnother : m.combat.sheet.find}</summary>
        <form class="flex gap-2" onsubmit={(event) => {
          event.preventDefault();
          search();
        }}>
          <input bind:value={query} aria-label={m.combat.sheet.searchLabel} placeholder={m.combat.sheet.searchPlaceholder} class="input flex-1 min-w-0" />
          <button class="btn btn-primary" disabled={loading || !query.trim()}>{m.combat.sheet.search}</button>
        </form>
        <ul>
          {#each choices as choice}
            <li><button type="button" class="row-button" onclick={() => loadMonster(choice.slug)}><strong>{catalogName('monsters', choice.name, choice.slug)}</strong> <span class="text-ink-soft">{isOwn(choice.slug) ? m.rules.creatures.ownSource : choice.document__title || choice.document__slug || 'Open5e'}</span></button></li>
          {/each}
        </ul>
      </details>
    {/if}
  </div>
  {#snippet footer()}
    {#if sheetCharacter}<a class="btn" href={`/campaigns/${sheetCharacter.campaignId}/characters`}>{m.combat.sheet.openFull}</a>{/if}
    <button type="button" class="btn btn-primary" onclick={() => onClose?.()}>{m.common.close}</button>
  {/snippet}
</Dialog>
