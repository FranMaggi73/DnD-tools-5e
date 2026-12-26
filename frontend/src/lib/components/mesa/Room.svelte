<script lang="ts">
  import { untrack } from 'svelte';
  import { doc, onSnapshot } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import ActivityPanel from '$lib/components/ActivityPanel.svelte';
  import CalendarLine from '$lib/components/CalendarLine.svelte';
  import CharacterPlayModal from '$lib/components/CharacterPlayModal.svelte';
  import EncounterTemplates from '$lib/components/EncounterTemplates.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import OwnCreatures from '$lib/components/OwnCreatures.svelte';
  import { combatActions } from '$lib/stores/combatActions.svelte';
  import { ownCreatures } from '$lib/stores/creatures.svelte';
  import { headerTitle } from '$lib/stores/uiStore';
  import { Fight } from './fight.svelte';
  import FightPanel from './FightPanel.svelte';
  import FightTurn from './FightTurn.svelte';
  import NewFight from './NewFight.svelte';
  interface Props { campaignId: string; uid: string; isMaster: boolean }

  // La Mesa: con mapa o sin mapa, y con un combate en curso o sin él.
  let { campaignId, uid, isMaster }: Props = $props();
  const fight = untrack(() => new Fight(campaignId, uid, isMaster));

  // De los mapas, acá alcanza con saber si hay uno a la vista: lo demás se descarga al abrirlo.
  let shownMap = $state<string | null>(null);
  $effect(() => onSnapshot(doc(db, 'map_tables', campaignId), (entry) => { shownMap = entry.data()?.mapId || ''; }, (cause) => { shownMap = ''; fight.error = errorText(cause); }));
  /** Quien dirige puede trabajar en un mapa que todavía no muestra, o pelear sin mapa. Se recuerda en este dispositivo. */
  const CHOICE = untrack(() => `dnd-mesa-mapa-${campaignId}`);
  let choice = $state('');
  try { choice = untrack(() => isMaster) ? localStorage.getItem(CHOICE) || '' : ''; } catch { /* se decide por lo que haya */ }
  function useMap(on: boolean) {
    choice = on ? 'si' : 'no';
    try { localStorage.setItem(CHOICE, choice); } catch { /* solo por esta vez */ }
  }
  let withMap = $derived(isMaster ? choice === 'si' || (choice !== 'no' && !!shownMap) : !!shownMap);
  let loading = $derived(fight.loading || shownMap === null);

  let creating = $state(false);
  let sheet = $state(false);
  let logOpen = $state(false);
  // Al lanzar algo que sigue en el mapa, la ficha deja verlo.
  $effect(() => { if (combatActions.casts) sheet = false; });
  $effect(() => { if (isMaster) return ownCreatures.watch(uid); });
  $effect(() => {
    const mine = fight.myTurn;
    headerTitle.set(() => (mine ? m.combat.yourTurn : m.navigation.table));
  });
</script>

{#snippet mapButton()}{#if isMaster}<button type="button" class="btn-quiet" onclick={() => useMap(true)}><Icon name="map" />{m.table.openMap}</button>{/if}{/snippet}
{#snippet turns()}<FightPanel {fight} narrow onSheet={() => (sheet = true)} />{/snippet}

{#if fight.error}
  <div class="fixed inset-x-3 top-16 lg:top-24 z-40 mx-auto max-w-xl" role="alert">
    <div class="notice shadow-xl">
      <span>{fight.error}</span>
      <button type="button" class="btn-icon -my-1.5 -mr-2 shrink-0" aria-label={m.combat.dismiss} onclick={() => (fight.error = '')}><Icon name="close" /></button>
    </div>
  </div>
{/if}

{#if loading}
  <p class="flex items-center justify-center gap-2 py-16 text-[#ecdcb6]" role="status"><span class="loading loading-spinner"></span>{m.table.opening}</p>
{:else}
  <div class={['room', !withMap && 'mx-auto max-w-6xl']}>
    <div class="top">
      <CalendarLine {campaignId} isDM={isMaster} compact />
      {#if withMap && !fight.encounter}
        <span class="ml-auto flex flex-wrap gap-1">
          {#if fight.mine}<button type="button" class="btn-quiet" onclick={() => (sheet = true)}><Icon name="sheet" />{m.combat.mySheet}</button>{/if}
          {#if isMaster}<button type="button" class="btn-quiet" onclick={() => (creating = true)}><Icon name="swords" />{m.combat.start}</button>{/if}
        </span>
      {/if}
    </div>
    {#if withMap}
      {#if fight.encounter}<FightTurn {fight} slim />{/if}
      {#await import('./MapTable.svelte')}
        <p class="flex items-center justify-center gap-2 py-16 text-[#ecdcb6]" role="status"><span class="loading loading-spinner"></span>{m.mesa.opening}</p>
      {:then { default: MapTable }}
        <MapTable {fight} bind:starting={creating} turns={fight.encounter ? turns : undefined} onLeave={isMaster ? () => useMap(false) : undefined} />
      {:catch}
        <!-- Sin el mapa se puede seguir peleando igual. -->
        <p class="notice mb-3" role="alert">{m.table.mapFailed}<button type="button" class="btn-quiet shrink-0" onclick={() => location.reload()}>{m.common.retry}</button></p>
        {#if fight.encounter}{@render turns()}{/if}
      {/await}
    {:else if fight.encounter}
      <FightPanel {fight} onSheet={() => (sheet = true)} more={mapButton} />
    {:else if isMaster}
      <h1>{m.table.empty}</h1>
      <div class="ways">
        <div class="parchment-sheet way">
          <Icon name="map" class="text-4xl" /><h2>{m.table.wayMap}</h2><p>{m.table.wayMapHint}</p>
          <button type="button" class="btn-ink" onclick={() => useMap(true)}>{m.table.openMap}</button>
        </div>
        <div class="parchment-sheet way">
          <Icon name="swords" class="text-4xl" /><h2>{m.table.wayFight}</h2><p>{m.table.wayFightHint}</p>
          <button type="button" class="btn-ink" onclick={() => (creating = true)}>{m.combat.start}</button>
        </div>
      </div>
      {#if fight.mine}<button type="button" class="btn-quiet mb-2 text-[#ecdcb6]" onclick={() => (sheet = true)}><Icon name="sheet" />{m.combat.mySheet}</button>{/if}
    {:else}
      <div class="parchment-sheet mx-auto mt-6 max-w-xl p-6 text-center sm:p-10">
        <Icon name="map" class="mx-auto mb-3 text-5xl" />
        <h1 class="mb-3 text-2xl">{m.table.nothingYet}</h1>
        <p>{m.table.nothingYetHint}</p>
        {#if fight.mine}<button type="button" class="btn-quiet mt-4" onclick={() => (sheet = true)}><Icon name="sheet" />{m.combat.mySheet}</button>{/if}
      </div>
    {/if}

    <!-- Lo que se usa en cada turno va arriba; las plantillas, abajo. -->
    {#if isMaster}<div class="pt-3"><EncounterTemplates {campaignId} encounter={fight.encounter} combatants={fight.combatants} onStart={fight.encounter ? undefined : (id) => fight.askInitiative(id)} /><OwnCreatures /></div>{/if}
    <details class="py-3" ontoggle={(event) => (logOpen = event.currentTarget.open)}>
      <summary class="cursor-pointer px-1 py-2.5 font-bold text-[#ecdcb6]">{m.combat.log}</summary>
      {#if logOpen}<ActivityPanel {campaignId} isDM={isMaster} />{/if}
    </details>
  </div>
{/if}

{#if creating && !withMap}<NewFight {fight} onClose={() => (creating = false)} />{/if}
{#if sheet && fight.mine}<CharacterPlayModal character={fight.mine} fighter={fight.myFighter} currentId={fight.turnId} round={fight.round} onClose={() => (sheet = false)} />{/if}

<style>
  .top { display: flex; flex-wrap: wrap; align-items: center; gap: 0 0.5rem; color: var(--parchment); }
  h1 { padding: 0.75rem 0.25rem; color: var(--parchment); font-size: clamp(1.375rem, 5vw, 2rem); }
  .parchment-sheet h1 { padding: 0; color: inherit; }
  .ways { display: grid; gap: 0.75rem; margin-bottom: 0.75rem; }
  .way { display: grid; justify-items: start; align-content: start; gap: 0.5rem; padding: 1.25rem; }
  .way h2 { font-size: 1.375rem; }
  .way .btn-ink { margin-top: 0.5rem; }
  @media (min-width: 768px) { .ways { grid-template-columns: repeat(2, minmax(0, 1fr)); } .way { grid-template-rows: auto auto 1fr auto; padding: 1.75rem; } }
</style>
