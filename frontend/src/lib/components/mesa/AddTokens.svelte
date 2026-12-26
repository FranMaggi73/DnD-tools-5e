<script lang="ts">
  import { untrack } from 'svelte';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { creatureName } from '$lib/api/catalogText';
  import { api } from '$lib/api/api';
  import { catalogApi } from '$lib/api/catalog';
  import { getCreature } from '$lib/api/creatures';
  import { mapsApi } from '$lib/api/maps';
  import Dialog from '$lib/components/Dialog.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import { ownCreatures } from '$lib/stores/creatures.svelte';
  import debounce from 'lodash/debounce';
  import { SIZES, snap, toCell, type Point, type Size, type Token } from '$lib/mesa/scene';
  import { LIMITS } from '$lib/mesa/stored';
  import { creatureDarkvision, speciesDarkvision } from '$lib/rules/darkvision';
  import type { Character, Monster, MonsterSummary } from '$lib/types';
  import type { LiveMap } from './live.svelte';
  interface Props { live: LiveMap; /** El medio de lo que se está mirando, en medidas del mapa. */ center?: Point; /** Con lo que dice la ficha sobre su visión en la oscuridad, si algo dice. */ onAdded: (id: string, darkvision?: number | null) => void; onClose: () => void }
  let { live, center, onAdded, onClose }: Props = $props();

  let characters = $state.raw<Character[] | null>(null);
  let error = $state('');
  let search = $state('');
  let found = $state.raw<(Monster | MonsterSummary)[]>([]);
  let hidden = $state(true);
  let object = $state('');
  let busy = $state(false);
  let absent = $derived(characters?.filter(({ id }) => !live.tokens.some(({ characterId }) => characterId === id)) ?? []);
  let full = $derived(live.tokens.length >= LIMITS.tokens);

  $effect(() => ownCreatures.watch(live.uid));
  api.getCampaignCharacters(untrack(() => live.campaignId)).then((list) => (characters = list), (cause) => { characters = []; error = errorText(cause); });

  const HEROES = ['#1f6f8b', '#9a5b13', '#5b3f8c', '#2f6b2f', '#8c2f5f', '#3f5f8c'];
  /** El casillero libre más cercano a lo que se mira. */
  function free(size: Size): Point {
    const scene = live.scene!, middle = snap(toCell(scene.grid, center ?? { x: scene.width / 2, y: scene.height / 2 }), size);
    const taken = (at: Point) => scene.tokens.some((token) => Math.max(Math.abs(token.x - at.x), Math.abs(token.y - at.y)) < (SIZES[token.size] + SIZES[size]) / 2);
    const inside = (at: Point) => { const x = scene.grid.x + at.x * scene.grid.size, y = scene.grid.y + at.y * scene.grid.size; return x > 0 && y > 0 && x < scene.width && y < scene.height; };
    for (let ring = 0; ring < 12; ring++) for (let dy = -ring; dy <= ring; dy++) for (let dx = -ring; dx <= ring; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
      const at = { x: middle.x + dx, y: middle.y + dy };
      if (inside(at) && !taken(at)) return at;
    }
    return middle;
  }
  function add(token: Omit<Token, 'id' | 'x' | 'y'>, creature = '', checked?: number | null) {
    const id = mapsApi.newTokenId();
    live.change({ ...live.scene!, tokens: [...live.tokens, { ...token, id, ...free(token.size) }] });
    if (creature) live.setSecret({ creatures: { ...live.secret.creatures, [id]: creature } });
    onAdded(id, checked);
  }
  async function addCharacter(character: Character) {
    if (busy) return;
    busy = true;
    const index = characters!.indexOf(character), { species, variant, lineage = '' } = character.build ?? {};
    // Si el catálogo no carga, la ficha entra igual y se avisa que hay que revisarla.
    const checked = species?.key ? await Promise.all([species, variant].map((option) => (option?.key ? catalogApi.getOption(option.key) : null))).then((options) => speciesDarkvision(options, lineage), () => null) : null;
    add({ name: character.name, size: 'medium', color: HEROES[index % HEROES.length], darkvision: checked ?? 0, userId: character.userId, characterId: character.id }, '', checked);
    busy = false;
  }
  const lookup = debounce(async () => {
    const text = search.trim();
    if (!text) { found = []; return; }
    const own = ownCreatures.find(text);
    try {
      const { results } = await catalogApi.searchMonsters(text);
      if (search.trim() === text) { found = [...own, ...results]; error = ''; }
    } catch { if (search.trim() === text) { found = own; error = m.encounter.add.catalogFailed; } }
  }, 150);
  /** «Lobo», «Lobo 2», «Lobo 3»: para distinguirlas. */
  function numbered(name: string) {
    const used = new Set(live.tokens.map((token) => token.name));
    for (let count = 1; ; count++) { const label = count > 1 ? `${name.slice(0, 36)} ${count}` : name.slice(0, 40); if (!used.has(label)) return label; }
  }
  async function addCreature(slug: string) {
    if (busy) return;
    busy = true;
    try {
      const creature = await getCreature(slug);
      const size = creature.size.toLowerCase() as Size;
      add({ name: numbered(creatureName(creature.name, slug)), size: Object.hasOwn(SIZES, size) ? size : 'medium', color: '#6b2320', darkvision: creatureDarkvision(creature.senses), hidden }, slug);
      error = '';
    } catch (cause) { error = errorText(cause, m.encounter.add.sheetFailed); } finally { busy = false; }
  }
</script>

<Dialog title={m.mesa.tokens.add} {onClose}>
  {#if error}<p class="notice mb-3" role="alert">{error}</p>{/if}
  {#if full}<p class="notice mb-3">{m.mesa.tokens.tooMany(LIMITS.tokens)}</p>{/if}
  <section>
    <h3 class="group-title">{m.mesa.tokens.characters}</h3>
    {#if !characters}<p role="status">{m.common.loading}…</p>
    {:else if !absent.length}<p class="text-ink-soft">{characters.length ? m.mesa.tokens.allHere : m.mesa.tokens.noCharacters}</p>
    {:else}<div class="flex flex-wrap gap-2">{#each absent as character (character.id)}<button type="button" class="btn-quiet" disabled={full || busy} onclick={() => addCharacter(character)}><Icon name="plus" />{character.name}</button>{/each}</div>{/if}
  </section>
  <label class="tick"><input type="checkbox" class="checkbox" bind:checked={hidden} /><span>{m.mesa.tokens.addHidden}</span></label>
  <section>
    <h3 class="group-title">{m.mesa.tokens.creatures}</h3>
    <input class="field-ink w-full" type="search" placeholder={m.mesa.tokens.searchCreature} aria-label={m.mesa.tokens.searchCreature} bind:value={search} oninput={lookup} />
    {#if found.length}
      <ul>{#each found.slice(0, 12) as creature (creature.slug)}<li><button type="button" class="row-button" disabled={full || busy} onclick={() => addCreature(creature.slug)}><strong>{creatureName(creature.name, creature.slug)}</strong> <span class="text-ink-soft">{m.encounter.add.challengeOf(creature.challenge_rating)}</span></button></li>{/each}</ul>
    {/if}
  </section>
  <section>
    <h3 class="group-title">{m.mesa.tokens.objects}</h3>
    <form class="flex gap-2" onsubmit={(event) => { event.preventDefault(); if (object.trim() && !full) { add({ name: object.trim(), size: 'medium', color: '#4a4640', darkvision: 0, hidden }); object = ''; } }}>
      <input class="field-ink min-w-0 flex-1" maxlength="40" placeholder={m.mesa.tokens.objectName} aria-label={m.mesa.tokens.objectName} bind:value={object} />
      <button class="btn-quiet" disabled={!object.trim() || full}><Icon name="plus" />{m.mesa.tokens.addOne}</button>
    </form>
  </section>
  {#snippet footer()}<button type="button" class="btn-ink" onclick={onClose}>{m.mesa.tokens.done}</button>{/snippet}
</Dialog>

<style>
  section { padding-block: 0.625rem; }
  .tick { display: flex; align-items: center; gap: 0.625rem; min-height: 2.75rem; padding-top: 0.5rem; border-top: 1px solid var(--rule); }
  ul { max-height: 16rem; overflow-y: auto; }
</style>
