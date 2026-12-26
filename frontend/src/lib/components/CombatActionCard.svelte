<script lang="ts">
  import { untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { m } from '$lib/i18n';
  import { formatList } from '$lib/i18n/format';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import { catalogName, fighterName } from '$lib/api/catalogText';
  import type { CombatAction } from '$lib/api/combatActions';
  import { takes } from '$lib/rules/mapActions';
  import { automaticFail } from '$lib/rules/rollRequest';
  import { combatActions } from '$lib/stores/combatActions.svelte';
  import { rollRequests } from '$lib/stores/rollRequests.svelte';
  import type { Combatant } from '$lib/types';
  import { damageLabel } from '$lib/utils/itemLabels';
  import { ABILITY_NAMES } from '$lib/utils/sheetLabels';
  import FloatingCard from './FloatingCard.svelte';
  import Icon from './Icon.svelte';
  import { rollCreatureSaves } from './mesa/saves';
  let { action, fighters, left }: { action: CombatAction; fighters: Combatant[]; /** Cuántos esperan detrás. */ left: number } = $props();

  // Lo que hizo alguien y tiene que confirmar quien dirige. Nada se aplica sin tocar el botón.
  let open = $state(true);
  let busy = $state(false);
  let error = $state('');
  let name = $derived(action.shown || (action.spell ? catalogName('spells', action.action, action.spell) : catalogName('items', action.action)));
  let who = $derived(fighterName(fighters.find(({ id }) => id === action.fighterId) ?? { name: action.name }));
  let target = $derived(fighters.find(({ id }) => id === action.targets[0]));
  let taken = $derived(target && action.damage ? takes(target, action.damage) : []);
  let total = $derived(taken.reduce((sum, { final }) => sum + final, 0));
  /** Lo que se va a aplicar. Mientras no lo cambien, es la cuenta. */
  let typed = $state<number | null>(null);
  let touched = $state(false);
  let amount = $derived(touched ? typed : action.damage ? total : null);
  let valid = $derived(Number.isInteger(amount) && amount! >= 0 && amount! <= 9999);
  const typeName = (type: string) => (type ? damageLabel(type).toLowerCase() : m.combat.noType.toLowerCase());
  const WHY = $derived({ immune: m.table.immune, resists: m.table.resists, vulnerable: m.table.vulnerable, both: m.table.both, '': '' });

  // Quien dirige suma a los que el jugador no ve, y puede sacar a cualquiera.
  let extra = $derived(action.kind === 'save' && action.area && !action.id.startsWith('own-') ? (combatActions.reach?.(action.area) ?? []).filter((id) => !action.targets.includes(id)) : []);
  let all = $derived([...new Set([...action.targets, ...extra])].flatMap((id) => fighters.find((fighter) => fighter.id === id && fighter.rules.lifeState !== 'dead') ?? []));
  /** Los que se tocaron. Un oculto entra solo; a quien está a la vista y no se marcó, quizás lo dejaron afuera a propósito. */
  let changed = $state.raw<string[]>([]);
  const starts = ({ id, hidden }: Combatant) => hidden || !extra.includes(id);
  let chosen = $derived(all.filter((fighter) => starts(fighter) !== changed.includes(fighter.id)));
  let secret = $derived(chosen.filter(({ id, hidden }) => hidden && !action.targets.includes(id)));
  let unmarked = $derived(all.filter((fighter) => !starts(fighter) && !chosen.includes(fighter)));

  async function run(work: () => Promise<unknown>) {
    if (busy) return;
    busy = true;
    error = '';
    try { await work(); } catch (cause) { error = errorText(cause, m.combat.saveFailed); } finally { busy = false; }
  }
  const drop = () => run(() => combatActions.remove(action));
  const apply = () => run(async () => {
    if (!valid || !target) return;
    const types = [...new Set(taken.map(({ type }) => type))];
    if (amount) await api.applyCombatantHealth(target.id, { type: 'damage', amount, final: true, critical: action.critical, ...(types.length === 1 && types[0] ? { damageType: types[0] } : {}) });
    await combatActions.remove(action);
  });
  const askSaves = () => run(async () => {
    const ability = action.save || 'dexterity', { campaignId, encounterId, dc } = action;
    const heroes = chosen.filter(({ characterId }) => characterId), rolls = await rollCreatureSaves(chosen.filter(({ characterId }) => !characterId), ability);
    const types = [...new Set((action.damage ?? []).map(([, type]) => type))];
    const spread = { amount: action.damage ? action.damage.reduce((sum, [value]) => sum + value, 0) : null, type: types.length === 1 ? types[0] : '' as const, onSave: action.onSave || null };
    if (heroes.length) {
      // El personaje es de quien dice su identificador.
      const characters = heroes.map(({ characterId, name }) => ({ id: characterId!, name, userId: characterId!.slice(0, -campaignId.length - 1) }));
      const requestId = await api.askRoll(campaignId, { kind: 'save', key: ability, reason: name, dc, characters, creatures: rolls, encounterId });
      combatActions.spread = { ...spread, saves: null, requestId };
    } else {
      combatActions.spread = { ...spread, requestId: '', saves: Object.fromEntries(rolls.map(({ id, total }) => [id, !automaticFail({ kind: 'save', key: ability }, chosen.find((fighter) => fighter.id === id)!.conditions) && total >= (dc ?? 0)])) };
      const table = `/campaigns/${campaignId}/mesa`;
      if (page.url.pathname !== table) await goto(table);
    }
    await combatActions.remove(action);
  });
  // Un ataque que falló no pide nada: se va solo, con tiempo para decir que igual acertaba.
  let missed = $derived(action.kind === 'attack' && action.outcome === 'miss');
  $effect(() => {
    if (!missed) return;
    const timer = setTimeout(() => untrack(() => combatActions.remove(action).catch(() => {})), 20000);
    return () => clearTimeout(timer);
  });
</script>

<FloatingCard bind:open side title={m.table.does(who, name)} subtitle={action.kind === 'attack' ? (target ? m.table.aimedAt(fighterName(target)) : m.table.targetGone) : m.table.saveOf(ABILITY_NAMES[action.save || 'dexterity'], action.dc ?? 0)}
  short={target && action.damage ? m.table.short(fighterName(target), total) : m.table.does(who, name)}>
  <div class="space-y-3">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    {#if action.kind === 'attack'}
      {#if target}
        {#if action.total !== null}
          <p class="verdict"><span class={['font-bold', action.outcome === 'miss' ? 'text-hurt' : 'text-heal']} role="status">{action.outcome === 'miss' ? m.table.miss : action.critical ? m.table.crit : m.table.hit}</span> {m.table.rolled(action.total, target.armorClass)}
            {#if !action.id.startsWith('own-') && action.outcome && !action.damage}<button type="button" class="btn-quiet" disabled={busy} onclick={() => run(() => combatActions.judge(action, missed ? 'hit' : 'miss'))}>{missed ? m.table.makeHit : m.table.makeMiss}</button>{/if}</p>
        {/if}
        {#if !missed}
          {#if taken.length}
            <ul>{#each taken as { amount, type, final, why }, index (index)}<li><strong>{m.table.damageOf(amount, typeName(type))}</strong>{#if why}<span class="why">{WHY[why]} {m.table.takesFinal(final)}</span>{/if}</li>{/each}</ul>
          {:else}<p>{m.table.noDamageYet}</p>{/if}
          <label class="amount"><span>{m.table.applyTo(fighterName(target))}</span><input class="input" type="number" inputmode="numeric" min="0" max="9999" value={amount} oninput={(event) => { touched = true; typed = event.currentTarget.value === '' ? null : Number(event.currentTarget.value); }} /></label>
          <p class="text-ink-soft">{m.combat.hpOf(target.currentHp, target.maxHp)}{#if target.temporaryHp} · {m.combat.hpOfTemporary(target.currentHp, target.maxHp, target.temporaryHp)}{/if}</p>
        {/if}
      {/if}
    {:else}
      {#if action.damage?.length}<p><strong>{formatList(action.damage.map(([value, type]) => m.table.damageOf(value, typeName(type))))}</strong>. {action.onSave === 'half' ? m.table.saveHalf : action.onSave === 'none' ? m.table.saveNone : m.table.saveChoose}</p>{/if}
      <div class="targets" role="group" aria-label={m.table.targets}>{#each all as fighter (fighter.id)}<button type="button" class="btn-quiet" aria-pressed={chosen.includes(fighter)} onclick={() => (changed = changed.includes(fighter.id) ? changed.filter((id) => id !== fighter.id) : [...changed, fighter.id])}>{fighterName(fighter)}</button>{:else}<p>{m.mesa.measure.reachesNone}</p>{/each}</div>
      {#if secret.length}<p class="notice">{m.table.alsoHidden(formatList(secret.map(fighterName)))}</p>{/if}
      {#if unmarked.length}<p class="notice">{m.table.alsoReached(formatList(unmarked.map(fighterName)))}</p>{/if}
      {#if rollRequests.request && chosen.some(({ characterId }) => characterId)}<p class="notice">{m.table.replacesRequest}</p>{/if}
    {/if}
    {#if left}<p class="text-ink-soft">{m.table.moreWaiting(left)}</p>{/if}
  </div>
  {#snippet footer()}
    {#if action.kind === 'save'}<button type="button" class="btn btn-primary flex-1" disabled={busy || !chosen.length} onclick={askSaves}><Icon name="d20" />{m.table.askSaves}</button>
    {:else if !missed && target}<button type="button" class="btn btn-primary flex-1" disabled={busy || !valid} onclick={apply}><Icon name="check" />{m.table.apply}</button>{/if}
    <button type="button" class="btn flex-1" disabled={busy} onclick={drop}>{missed ? m.mesa.tokens.done : m.table.discard}</button>
  {/snippet}
</FloatingCard>

<style>
  .verdict { display: flex; flex-wrap: wrap; align-items: center; gap: 0 0.5rem; }
  .why { display: block; }
  .amount { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; font-weight: 700; }
  .amount input { width: 6.5rem; font-size: 1.375rem; font-weight: 700; text-align: center; }
  .targets { display: flex; flex-wrap: wrap; gap: 0.375rem; }
  .targets [aria-pressed='true'] { background: var(--gold); color: var(--ink); font-weight: 700; }
  .targets [aria-pressed='false'] { text-decoration: line-through; }
</style>
