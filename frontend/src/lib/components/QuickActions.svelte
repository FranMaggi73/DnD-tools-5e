<script lang="ts">
  import { untrack } from 'svelte';
  import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { m } from '$lib/i18n';
  import { compareText } from '$lib/i18n/format';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import { catalogApi } from '$lib/api/catalog';
  import { catalogName, itemName, translated } from '$lib/api/catalogText';
  import { fromDoc } from '$lib/api/firestore';
  import type { InventoryItem } from '$lib/api/inventory';
  import { isIncapacitated } from '$lib/rules/2024';
  import { attacksOf } from '$lib/rules/attacks';
  import { cantripRules } from '$lib/rules/cantrips';
  import { spellAction, weaponAction, type MapAction } from '$lib/rules/mapActions';
  import { CatalogMissing } from '$lib/rules/catalogMissing';
  import type { CatalogSpell, LearnedSpell } from '$lib/rules/characterBuilder';
  import { poolLabel } from '$lib/rules/classResources';
  import { canCastInForm } from '$lib/rules/forms';
  import { initialQuick, isReady, quickTargets, resolveQuick, type QuickTarget } from '$lib/rules/quickActions';
  import { castSources } from '$lib/rules/spellcasting';
  import { resourcePools, type ResourcePool } from '$lib/rules/tablePlay';
  import { userStore } from '$lib/stores/authStore';
  import { dice } from '$lib/stores/dice.svelte';
  import type { Character } from '$lib/types';
  import { damageLabel } from '$lib/utils/itemLabels';
  import { ABILITY_NAMES, spellAttack } from '$lib/utils/sheetLabels';
  import { singleTap } from '$lib/utils/singleTap';
  import CastDialog from './CastDialog.svelte';
  import Check from './Check.svelte';
  import DamageButton, { type Strike } from './DamageButton.svelte';
  import Icon from './Icon.svelte';
  import QuickActionsEditor from './QuickActionsEditor.svelte';
  import RollText from './RollText.svelte';
  import SpellDetail from './SpellDetail.svelte';
  import StrikeFields from './StrikeFields.svelte';

  /** `onAim`: sobre un mapa, en vez de tirar suelto se elige a quién. */
  let { character, onAim }: { character: Character; onAim?: (action: MapAction) => void } = $props();
  let items = $state<InventoryItem[]>([]);
  let pools = $state<ResourcePool[]>([]);
  let waiting = $state({ items: true, pools: true });
  let error = $state('');
  let strike = $state<Strike>({ extra: '', critical: false, error: '' });
  let editing = $state(false);
  let toCast = $state<LearnedSpell | null>(null);
  let busy = $state(false);

  // La ficha llega como objeto nuevo en cada cambio: solo se vuelve a escuchar si es otro personaje.
  let source = $derived(`${character.id}:${character.instanceId || ''}`);
  $effect(() => {
    source;
    const { id, instanceId = '' } = untrack(() => character);
    items = [];
    pools = [];
    waiting = { items: true, pools: true };
    error = '';
    const stop = [
      onSnapshot(query(collection(db, 'inventory_items'), where('characterId', '==', id)),
        (snapshot) => {
          items = snapshot.docs.map((entry) => fromDoc<InventoryItem>(entry)).sort((a, b) => compareText(itemName(a), itemName(b)));
          waiting.items = false;
        },
        () => { error = m.characters.attacks.itemsFailed; waiting.items = false; }),
      onSnapshot(doc(db, 'character_resources', id),
        (snapshot) => {
          const data = snapshot.data();
          pools = data?.instanceId === instanceId ? resourcePools(data.poolsJson) : [];
          waiting.pools = false;
        },
        () => { error = m.activity.counters.loadFailed; waiting.pools = false; })
    ];
    return () => stop.forEach((end) => end());
  });
  let loading = $derived(waiting.items || waiting.pools);

  let targets = $derived(quickTargets({ attacks: attacksOf(character, items), spells: character.build?.spells || [], pools }));
  let chosen = $derived(resolveQuick(character.build?.quick ?? initialQuick(targets), targets));
  // Con la forma de una bestia no usa sus armas y, casi siempre, tampoco sus conjuros.
  let shown = $derived(chosen.filter((target) => isReady(target) && (!character.build?.form || target.kind === 'pool' || (target.kind === 'spell' && canCastInForm(character)))));
  let itemNames = $derived(new Map(items.map((item) => [item.id, itemName(item)])));
  function nameOf(target: QuickTarget) {
    if (target.kind === 'pool') return poolLabel(target.pool);
    if (target.kind === 'attack') return itemNames.get(target.attack.id) || target.attack.name;
    return target.spell.key ? catalogName('spells', target.spell.name, target.spell.key) : target.spell.name;
  }
  const keyOf = ({ kind, action }: QuickTarget) => `${kind}:${action.id || action.name}`;

  // ----- Trucos -----

  /** Los datos de cada truco a la vista. Salen del catálogo, que se descarga una sola vez. */
  let details = $state.raw<Record<string, CatalogSpell | 'missing' | 'failed'>>({});
  let open = $state('');
  let wanted = $derived([...new Set(shown.flatMap((target) => (target.kind === 'spell' && target.spell.key && (!target.spell.level || open === keyOf(target)) ? [target.spell.key] : [])))].join('\n'));
  async function load(key: string) {
    const found = await catalogApi.getSpell(key).catch((cause) => (cause instanceof CatalogMissing ? 'missing' as const : 'failed' as const));
    details = { ...details, [key]: found };
  }
  $effect(() => {
    const keys = wanted.split('\n').filter(Boolean);
    untrack(() => keys.filter((key) => !(key in details)).forEach(load));
  });
  const detailOf = (spell: LearnedSpell) => { const found = details[spell.key]; return typeof found === 'object' ? found : null; };
  /** Lo que se tira con un truco, o `null` si no se sabe con certeza. */
  function rollsOf(spell: LearnedSpell) {
    const detail = detailOf(spell);
    const rules = detail && cantripRules(detail, character.level);
    const power = rules && spellAttack(character, spell.from);
    return rules && power ? { ...rules, ...power } : null;
  }
  /** Un truco que se puede apuntar: con ataque, con salvación o con área. */
  function aimed(spell: LearnedSpell, name: string): MapAction | null {
    const detail = detailOf(spell);
    if (!onAim || spell.level || !detail || detail.concentration) return null;
    const action = spellAction(detail, name, spellAttack(character, spell.from), character.level);
    return action.bonus !== null || action.save ? action : null;
  }
  function toggle(target: QuickTarget & { kind: 'spell' }) {
    const key = keyOf(target);
    open = open === key ? '' : key;
    // Si no se pudo descargar, abrirlo otra vez lo vuelve a pedir.
    if (open && details[target.spell.key] === 'failed') {
      const { [target.spell.key]: _, ...rest } = details;
      details = rest;
      load(target.spell.key);
    }
  }
  function spellNote(spell: LearnedSpell) {
    if (spell.level) return castSources(spell.level, pools).some((entry) => entry.left) ? m.builder.spells.level(spell.level) : m.characters.quick.noSlots(spell.level);
    const [detail, rolls] = [detailOf(spell), rollsOf(spell)];
    return [rolls && damageLabel(rolls.type).toLowerCase(), rolls && rolls.beams > 1 && m.characters.quick.beams(rolls.beams), detail && translated('spells', detail).range].filter(Boolean).join(m.rules.items.separator) || m.builder.spells.cantrip;
  }

  // ----- Contadores -----

  const tap = singleTap(700);
  async function spend(pool: ResourcePool, delta: 1 | -1) {
    if (busy || !tap(`${pool.id}${delta}`)) return;
    busy = true;
    error = '';
    try { await api.changeResource(character.id, { kind: 'adjust', id: pool.id, delta }); }
    catch (cause) { error = errorText(cause, m.activity.counters.saveFailed); }
    finally { busy = false; }
  }
  let strikes = $derived(!onAim && dice.campaignId && shown.some((target) => target.kind === 'attack' || (target.kind === 'spell' && rollsOf(target.spell))));
</script>

<section aria-label={m.characters.quick.title}>
  <div class="flex items-center justify-between gap-2">
    <h3 class="group-title mb-0">{m.characters.quick.title}</h3>
    {#if character.userId === $userStore?.uid}<button type="button" class="btn-quiet" disabled={loading} onclick={() => (editing = true)}><Icon name="edit" />{m.characters.quick.customize}</button>{/if}
  </div>
  {#if error || strike.error}<p class="notice mt-2" role="alert">{error || strike.error}</p>{/if}
  {#if isIncapacitated(character)}<p class="mt-1 text-ink-soft">{m.characters.quick.incapacitated}</p>
  {:else if loading}<p class="mt-1 text-ink-soft" role="status">{m.characters.quick.loading}</p>
  {:else}
    <ul class="mt-2">
      {#each shown as target (keyOf(target))}
        {const name = $derived(nameOf(target))}
        <li>
          {#if target.kind === 'attack'}
            {const attack = $derived(target.attack)}
            <div class="who"><strong>{name}</strong><span>{damageLabel(attack.type).toLowerCase()}</span></div>
            <div class="do">
              {#if onAim}
                <button type="button" class="btn use" aria-label={m.table.useOf(name)} onclick={() => onAim(weaponAction(attack, name))}>{m.table.use}</button>
                {#if attack.twoHanded}<button type="button" class="btn" aria-label={m.table.useTwoOf(name)} onclick={() => onAim(weaponAction(attack, name, true))}>{m.characters.attacks.twoHanded}</button>{/if}
              {:else}
              <Check what={{ kind: 'attack', key: attack.name }} bonus={attack.toHit} author={dice.campaignId ? character.name : null} onRoll={(result) => (strike.critical = result.natural === 20)} />
              <DamageButton damage={attack.damage} type={attack.type} name={attack.name} shown={name} author={character.name} bind:strike />
              {#if attack.twoHanded}<DamageButton damage={attack.twoHanded} type={attack.type} name={attack.name} shown={name} author={character.name} twoHanded bind:strike />{/if}
              {/if}
            </div>
          {:else if target.kind === 'pool'}
            {const pool = $derived(target.pool)}
            <div class="who"><strong>{name}</strong><span><b>{pool.current}</b> {m.activity.counters.ofMax(pool.max)}</span></div>
            <div class="do">
              {#if pool.current < pool.max}<button type="button" class="btn-icon" aria-label={m.characters.quick.giveBack(name)} title={m.characters.quick.giveBack(name)} disabled={busy} onclick={() => spend(pool, 1)}><Icon name="undo" /></button>{/if}
              <button type="button" class="btn use" aria-label={m.characters.quick.useOf(name)} disabled={busy || !pool.current} onclick={() => spend(pool, -1)}>{m.characters.quick.use}</button>
            </div>
          {:else}
            {const spell = $derived(target.spell)}
            {const detail = $derived(detailOf(spell))}
            {const rolls = $derived(spell.level ? null : rollsOf(spell))}
            {const expanded = $derived(open === keyOf(target))}
            {const aim = $derived(aimed(spell, name))}
            <button type="button" class="who" aria-expanded={expanded} onclick={() => toggle(target)}><strong>{name}</strong><span>{spellNote(spell)}</span></button>
            <div class="do">
              {#if aim}<button type="button" class="btn use" aria-label={m.table.useOf(name)} onclick={() => onAim?.(aim)}>{m.table.use}</button>
              {:else if rolls}
                {#if rolls.save}<span class="save">{m.characters.quick.save(String(rolls.dc), ABILITY_NAMES[rolls.save])}</span>
                {:else}<Check what={{ kind: 'attack', key: spell.name }} bonus={rolls.bonus} author={dice.campaignId ? character.name : null} onRoll={(result) => (strike.critical = result.natural === 20)} />{/if}
                <DamageButton damage={{ dice: rolls.dice, bonus: 0 }} type={rolls.type} name={spell.name} shown={name} author={character.name} canCrit={!rolls.save} bind:strike />
              {/if}
              {#if spell.level || detail?.concentration}<button type="button" class="btn use" aria-label={m.builder.spells.castOf(name)} onclick={() => (toCast = spell)}>{m.builder.spells.cast}</button>
              {:else if !rolls && !aim}<button type="button" class="btn use" aria-label={m.characters.quick.seeOf(name)} aria-expanded={expanded} onclick={() => toggle(target)}>{m.characters.quick.see}</button>{/if}
            </div>
            {#if expanded}
              <div class="panel w-full space-y-2 bg-parchment-light">
                {#if !spell.key}<p class="whitespace-pre-wrap break-words"><RollText text={spell.desc || '—'} label={spell.name} author={character.name} large /></p>
                {:else if detail}<SpellDetail spell={detail} author={character.name} />
                {:else if details[spell.key]}<p class="notice" role="alert">{details[spell.key] === 'missing' ? m.catalog.missingSpell : m.builder.spells.loadFailed}</p>
                {:else}<p role="status">{m.builder.loading}</p>{/if}
                {#if !spell.level && !detail?.concentration}<button type="button" class="btn" onclick={() => (toCast = spell)}>{m.builder.spells.castOf(name)}</button>{/if}
              </div>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
    {#if !shown.length}<p class="text-ink-soft">{character.build?.form ? m.characters.quick.inForm : m.characters.quick.empty}</p>{/if}
    {#if strikes}<StrikeFields bind:strike compact />{/if}
  {/if}
</section>

{#if toCast}<CastDialog {character} spell={toCast} onClose={() => (toCast = null)} />{/if}
{#if editing}<QuickActionsEditor {character} {targets} {chosen} {nameOf} {keyOf} onClose={() => (editing = false)} />{/if}

<style>
  li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; padding-block: 0.25rem; border-top: 1px solid var(--rule); }
  .who { display: flex; flex: 1 1 6.5rem; flex-direction: column; justify-content: center; min-width: 0; min-height: 2.75rem; border-radius: 0.375rem; line-height: 1.2; text-align: left; }
  .who strong { overflow-wrap: anywhere; }
  .who span { color: var(--ink-soft); }
  .who b { color: var(--ink); font-size: 1.125rem; }
  button.who:hover strong { text-decoration: underline; text-underline-offset: 0.2em; }
  button.who:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .do { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.375rem; margin-left: auto; }
  .save { padding-inline: 0.25rem; font-weight: 700; line-height: 1.15; }
  .use { min-width: 4.75rem; }
</style>
