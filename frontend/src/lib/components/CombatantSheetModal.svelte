<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { doc, onSnapshot } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { fromDoc } from '$lib/api/firestore';
  import { open5eApi } from '$lib/api/api';
  import { getCreature } from '$lib/api/creatures';
  import { isOwn, OWN_SOURCE } from '$lib/rules/creatures';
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
              ? 'El personaje original ya no está disponible. Se muestra el estado guardado en el combate.'
              : '';
          loading = false;
        },
        () => {
          if (token === request) {
            error = 'No se pudo cargar la ficha del personaje.';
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
    monster = null;
    choices = [];
    try {
      const value = await getCreature(slug);
      if (token === request) monster = value;
    } catch {
      if (token === request) error = isOwn(slug) ? 'La ficha de esta criatura ya no está entre las tuyas. Podés usar la de otra.' : 'No se pudo cargar la referencia del catálogo. Podés volver a buscarla.';
    } finally {
      if (token === request) loading = false;
    }
  }
  async function search(auto = false) {
    if (!query.trim()) return;
    const token = ++request;
    loading = true;
    error = '';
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
      if (!choices.length) error = 'No se encontró una ficha de referencia. Se muestran los datos registrados en el combate.';
    } catch {
      if (token === request) error = 'No se pudo cargar el catálogo. Se muestran los datos registrados en el combate.';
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

<Dialog title={combatant.name} subtitle={sheetCharacter ? `${sheetCharacter.class}, nivel ${sheetCharacter.level}` : `Iniciativa ${combatant.initiative}`} size="lg" tall layer={60} closeOnBackdrop {onClose}>
  <div class="space-y-4">
    {#if error}<p role="status" class="notice">{error}<button type="button" class="btn-quiet" disabled={loading} onclick={load}>Reintentar</button></p>{/if}
    {#if loading}<p class="flex items-center gap-2 py-6 justify-center" role="status"><span class="loading loading-spinner loading-sm"></span> Cargando la ficha…</p>{/if}
    {#if !sheetCharacter}<StateChips conditions={combatant.conditions} rules={combatant.rules} />{/if}
    {#if sheetCharacter}
      <CombatCharacterPanel character={sheetCharacter} fighter={combatant} {currentId} {round} />
    {:else if monster}
      <MonsterSheet {monster} {combatant} />
    {:else if !loading}
      <div class="figures">
        <div><small>Vida</small><strong>{combatant.currentHp} de {combatant.maxHp}</strong></div>
        <div><small>CA</small><strong>{combatant.armorClass}</strong></div>
        <div><small>Iniciativa</small><strong>{combatant.initiative}</strong></div>
        {#if combatant.temporaryHp}<div><small>Vida temporal</small><strong>{combatant.temporaryHp}</strong></div>{/if}
      </div>
    {/if}
    {#if !combatant.characterId}
      <details class="fold" open={!monster && !loading}>
        <summary>{monster ? 'Usar la ficha de otra criatura' : 'Buscar su ficha'}</summary>
        <form class="flex gap-2" onsubmit={(event) => {
          event.preventDefault();
          search();
        }}>
          <input bind:value={query} aria-label="Buscar ficha de monstruo" placeholder="Nombre en inglés" class="input flex-1 min-w-0" />
          <button class="btn btn-primary" disabled={loading || !query.trim()}>Buscar</button>
        </form>
        <ul>
          {#each choices as choice}
            <li><button type="button" class="row-button" onclick={() => loadMonster(choice.slug)}><strong>{choice.name}</strong> <span class="text-ink-soft">{isOwn(choice.slug) ? OWN_SOURCE : choice.document__title || choice.document__slug || 'Open5e'}</span></button></li>
          {/each}
        </ul>
      </details>
    {/if}
  </div>
  {#snippet footer()}
    {#if sheetCharacter}<a class="btn" href={`/campaigns/${sheetCharacter.campaignId}/characters`}>Abrir la ficha completa</a>{/if}
    <button type="button" class="btn btn-primary" onclick={() => onClose?.()}>Cerrar</button>
  {/snippet}
</Dialog>
