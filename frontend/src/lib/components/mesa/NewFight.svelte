<script lang="ts">
  import { untrack } from 'svelte';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import { getCreature } from '$lib/api/creatures';
  import { isOwn } from '$lib/rules/creatures';
  import { validateEncounterName } from '$lib/utils/validation';
  import Dialog from '$lib/components/Dialog.svelte';
  import type { Token } from '$lib/mesa/scene';
  import type { Fight } from './fight.svelte';
  import type { LiveMap } from './live.svelte';
  import { fighterOf } from './onMap';
  interface Props { fight: Fight; /** El mapa abierto: se eligen las fichas que pelean. */ live?: LiveMap; /** La única ficha marcada, si se abrió desde ella. */ chosen?: string; onClose: () => void }
  let { fight, live, chosen = '', onClose }: Props = $props();

  /** Con un combate en curso, solo se suman fichas. */
  const joining = untrack(() => !!fight.encounter);
  let name = $state('');
  let touched = $state(false);
  let showName = $state(false);
  let playersRoll = $state(true);
  let hideStats = $state(true);
  let busy = $state(false);
  let error = $state('');
  let problem = $derived.by(() => { if (joining) return ''; const result = validateEncounterName(name); return result.valid ? '' : result.error || ''; });

  // Las que se ven en el mapa y todavía no pelean. Quien está muerto no entra.
  let tokens = $derived((live?.tokens ?? []).filter((token) => !fighterOf(token, fight.combatants) && (!token.characterId || fight.awake.some(({ id }) => id === token.characterId))));
  const slugOf = (token: Token) => live?.secret.creatures[token.id] ?? '';
  /** De una ficha sin criatura no se sabe nada: puede ser un barril. */
  let picked = $state<Record<string, boolean>>(untrack(() => Object.fromEntries(tokens.map((token) => [token.id, chosen ? token.id === chosen : !!token.characterId || !!slugOf(token)]))));
  let typed = $state<Record<string, { hp: number | null; ac: number | null }>>({});
  const put = (id: string, patch: { hp?: number | null; ac?: number | null }) => { typed[id] = { ...(typed[id] ?? { hp: null, ac: null }), ...patch }; };
  let going = $derived(tokens.filter(({ id }) => picked[id]));
  let creatures = $derived(going.filter(({ characterId }) => !characterId));
  const between = (value: number | null, most: number) => Number.isInteger(value) && value! >= 1 && value! <= most;
  let incomplete = $derived(creatures.some((token) => !slugOf(token) && !(between(typed[token.id]?.hp ?? null, 9999) && between(typed[token.id]?.ac ?? null, 99))));
  let heroes = $derived(live ? fight.awake.filter(({ id }) => going.some(({ characterId }) => characterId === id)) : fight.awake);
  let ready = $derived(!problem && !incomplete && (!joining || going.length > 0));
  /** Si algo falla a mitad de camino, reintentar sigue con el mismo combate. */
  let made = untrack(() => fight.encounter?.id ?? '');

  async function create() {
    touched = true;
    if (!ready || busy) return;
    busy = true;
    error = '';
    try {
      // Antes de crear nada: si una ficha no se puede leer, no queda un combate a medias.
      const entries = await Promise.all(creatures.map(async (token) => {
        const slug = slugOf(token), common = { name: token.name, initiative: 0, hidden: !!token.hidden, hideStats, notes: '' };
        if (!slug) return { tokenId: token.id, input: { ...common, maxHp: typed[token.id].hp, armorClass: typed[token.id].ac } };
        const sheet = await getCreature(slug);
        return { tokenId: token.id, input: { ...common, maxHp: sheet.hit_points, armorClass: sheet.armor_class, monsterSlug: slug, creatureSource: isOwn(slug) ? 'own' : 'open5e',
          // Con el modificador solo, la app busca el bono de la ficha.
          initiativeBonus: Math.floor((sheet.dexterity - 10) / 2) } };
      }));
      made ||= (await api.createEncounter(fight.campaignId, name, showName)).id;
      if (entries.length) await api.addFromMap(made, entries);
      if (playersRoll) await fight.askInitiative(made, heroes);
      onClose();
    } catch (cause) { error = errorText(cause); } finally { busy = false; }
  }
</script>

<Dialog title={joining ? m.table.joinTitle : m.combat.start} size={live ? 'md' : 'sm'} {busy} {onClose}>
  {#if error}<p class="notice mb-3" role="alert">{error}</p>{/if}
  {#if !joining}
    <label class="field">{m.combat.create.name}
      <input type="text" data-autofocus bind:value={name} oninput={() => (touched = true)} placeholder={m.combat.create.placeholder} class="input" aria-invalid={!!problem && touched} onkeydown={(event) => { if (event.key === 'Enter') create(); }} />
      {#if problem && touched}<span class="field-error">{problem}</span>{:else}<small>{m.combat.create.hint}</small>{/if}
    </label>
    <label class="mt-4 flex items-start gap-2.5"><input type="checkbox" class="checkbox" bind:checked={showName} /><span>{m.combat.create.show}<span class="block text-ink-soft">{showName ? m.combat.create.shown : m.combat.create.hidden(m.combat.hiddenTitle)}</span></span></label>
  {/if}
  {#if live}
    <h3 class="group-title mt-4">{m.table.who}</h3>
    {#if !tokens.length}<p class="text-ink-soft">{joining ? m.table.allIn : m.table.noTokens}</p>
    {:else}
      <p class="text-ink-soft">{m.table.whoHint}</p>
      <ul>
        {#each tokens as token (token.id)}
          <li>
            <label class="who"><input type="checkbox" class="checkbox" bind:checked={picked[token.id]} /><span>{token.name}{#if token.hidden}<small> · {m.mesa.tokens.hidden}</small>{/if}</span></label>
            {#if picked[token.id] && !token.characterId && !slugOf(token)}
              <span class="numbers">
                <label>{m.encounter.add.maxHp}<input class="input" type="number" inputmode="numeric" min="1" max="9999" bind:value={() => typed[token.id]?.hp ?? null, (hp) => put(token.id, { hp })} /></label>
                <label>{m.combat.ac}<input class="input" type="number" inputmode="numeric" min="1" max="99" bind:value={() => typed[token.id]?.ac ?? null, (ac) => put(token.id, { ac })} /></label>
              </span>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if creatures.length}<label class="mt-3 flex items-start gap-2.5"><input type="checkbox" class="checkbox" bind:checked={hideStats} /><span>{m.encounter.hideStats}<span class="block text-ink-soft">{hideStats ? m.encounter.add.statsHidden : m.encounter.add.statsShown}</span></span></label>{/if}
  {/if}
  {#if heroes.length}<label class="mt-4 flex items-start gap-2.5"><input type="checkbox" class="checkbox" bind:checked={playersRoll} /><span>{m.combat.create.playersRoll}<span class="block text-ink-soft">{playersRoll ? m.combat.create.playersRollOn : m.combat.create.playersRollOff}</span></span></label>{/if}
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={onClose}>{m.common.cancel}</button>
    <button type="button" class="btn btn-primary" onclick={create} disabled={!ready || busy}>{joining ? m.table.join : m.combat.create.submit}</button>
  {/snippet}
</Dialog>

<style>
  li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 0.75rem; border-top: 1px solid var(--rule); }
  .who { display: flex; flex: 1 1 10rem; align-items: center; gap: 0.625rem; min-width: 0; min-height: 2.75rem; overflow-wrap: anywhere; }
  .numbers { display: flex; gap: 0.5rem; padding-bottom: 0.5rem; }
  .numbers label { display: grid; }
  .numbers input { width: 6rem; }
</style>
