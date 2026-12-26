<script lang="ts">
  import { untrack } from 'svelte';
  import { m } from '$lib/i18n';
  import { formatList } from '$lib/i18n/format';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import { fighterName } from '$lib/api/catalogText';
  import type { CombatAction } from '$lib/api/combatActions';
  import Icon from '$lib/components/Icon.svelte';
  import { DAMAGE_TYPES, type DamageType } from '$lib/rules/2024';
  import { damageRoll } from '$lib/rules/attacks';
  import { parseDice, type RollMode } from '$lib/rules/dice';
  import { attackHits, type HitPart, type Rolled } from '$lib/rules/mapActions';
  import { tokenDistance, type Scene, type Token } from '$lib/mesa/scene';
  import type { Diagonals } from '$lib/mesa/scene';
  import type { Area } from '$lib/mesa/measure';
  import { combatActions } from '$lib/stores/combatActions.svelte';
  import { dice, roll, rollCheck } from '$lib/stores/dice.svelte';
  import { formatModifier } from '$lib/types';
  import { damageLabel } from '$lib/utils/itemLabels';
  import { ABILITY_NAMES } from '$lib/utils/sheetLabels';
  import { DAMAGE_LABELS } from '$lib/utils/weaponForm';
  import type { Aim } from './aim.svelte';
  import type { Fight } from './fight.svelte';
  import type { Fighter } from './onMap';
  interface Props {
    fight: Fight;
    aim: Aim;
    scene: Scene;
    diagonals: Diagonals;
    /** La ficha de quien actúa, si está en el mapa. */
    from?: Token;
    /** A quiénes se puede apuntar: las fichas a la vista que están peleando. */
    options: { token: Token; fighter: Fighter }[];
    /** Si hay una pared en el medio. */
    walled: (from: Token, to: Token) => boolean;
    /** El área que se está acomodando y a quiénes alcanza. */
    area?: Area | null;
    reached?: string[];
    /** De esos, los que quedan detrás de una pared: empiezan afuera. */
    behind?: string[];
    /** El área sale de quien la lanza: empieza afuera. */
    self?: boolean;
    /** Pasar a marcar un área, o volver a elegir de a uno. */
    onArea: (on: boolean) => void;
    /** Se ven las opciones de forma y medida. */
    shaping?: boolean;
    onTurn: (degrees: number) => void;
    onClose: () => void;
  }

  let { fight, aim, scene, diagonals, from, options, walled, area = null, reached = [], behind = [], self = false, onArea, shaping = $bindable(false), onTurn, onClose }: Props = $props();
  let action = $derived(aim.action!);
  let by = $derived(aim.by!);
  let mode = $state<RollMode>('normal');
  let extra = $state('');
  let bonus = $state<number | null>(untrack(() => aim.action?.bonus ?? null));
  /** Lo que el texto no dice se escribe acá. */
  let typed = $state('');
  let typedType = $state<DamageType | ''>('');
  let critical = $state(false);
  let attacked = $state.raw<{ total: number; natural: number | null } | null>(null);
  /** El que se mandó a quien dirige, y cómo va. */
  let sentId = $state('');
  let sent = $state.raw<CombatAction | null>(null);
  let closed = $state(false);
  let damaged = $state(false);
  let error = $state('');

  let near = $derived(options.filter(({ fighter }) => fighter.id !== by.fighterId || !!action.save).map((option) => ({ ...option, feet: from ? tokenDistance(scene.grid, from, option.token, diagonals) : null }))
    .sort((a, b) => (a.feet ?? 0) - (b.feet ?? 0)));
  /** En un área se marcan solos, y se puede sacar o sumar a alguno. */
  let changed = $state.raw<string[]>([]);
  let chosen = $derived(area ? reached.filter((id) => (behind.includes(id) || (self && id === by.fighterId)) === changed.includes(id)) : aim.targets);
  let target = $derived(near.find(({ fighter }) => fighter.id === chosen[0]));
  let names = $derived(chosen.flatMap((id) => { const found = options.find(({ fighter }) => fighter.id === id); return found ? [fighterName(found.fighter)] : []; }));
  let warnings = $derived.by(() => {
    const walls = area ? behind.flatMap((id) => { const found = options.find(({ fighter }) => fighter.id === id); return found ? [m.mesa.measure.behind(fighterName(found.fighter))] : []; }) : [];
    if (area || !from) return walls;
    return near.filter(({ fighter }) => chosen.includes(fighter.id)).flatMap(({ token, fighter, feet }) => {
      const name = fighterName(fighter), { range, long } = action;
      return [
        range !== null && feet! > (long ?? range) ? m.table.tooFar(name, feet!, long ?? range) : range !== null && feet! > range ? m.table.longRange(name, feet!, range) : '',
        walled(from!, token) ? m.table.wallBetween(name) : ''
      ].filter(Boolean);
    });
  });
  // La persona pudo escribir el daño que el texto no decía.
  let parts = $derived.by((): HitPart[] => (action.damage.length ? action.damage : typed.trim() ? [{ dice: typed.trim().toLowerCase().replace(/\s+/g, ''), bonus: 0, type: typedType }] : []));
  let formula = $derived.by(() => { try { return parts.map((part, i) => { const { formula, flat } = damageRoll(part, i ? '' : extra, critical); return formula || String(flat); }).join(' + '); } catch { return ''; } });
  let outcome = $derived.by((): '' | 'hit' | 'miss' => {
    if (!attacked) return '';
    if (!fight.isDM) return sent?.outcome ?? '';
    const foe = target?.fighter;
    return foe && foe.armorClass !== null ? (attackHits(attacked.total, attacked.natural, foe.armorClass) ? 'hit' : 'miss') : '';
  });

  // Un documento solo, y solo mientras hace falta.
  $effect(() => {
    if (!sentId) return;
    let seen = false;
    return api.watchAction(sentId, (entry) => { if (entry) { seen = true; sent = entry; } else if (seen) closed = true; }, (cause) => (error = errorText(cause)));
  });
  const base = () => ({ campaignId: fight.campaignId, encounterId: fight.encounter!.id, fighterId: by.fighterId, name: by.name, action: action.name.slice(0, 200), spell: action.spell ?? '' });
  function send(entry: Omit<Parameters<typeof api.sendAction>[0], keyof ReturnType<typeof base>>) {
    const { id, saved } = api.sendAction({ ...base(), ...entry });
    sentId = id;
    saved.catch((cause) => { error = errorText(cause); });
  }
  function attack() {
    if (!target || attacked || !Number.isInteger(bonus)) return;
    const result = rollCheck({ kind: 'attack', key: action.name }, bonus!, { author: by.name, secret: by.secret, shown: action.shown, mode });
    if (!result) { error = dice.error; return; }
    error = '';
    attacked = { total: result.total, natural: result.natural };
    critical = result.natural === 20;
    aim.locked = true;
    if (!fight.isDM) send({ kind: 'attack', targets: [target.fighter.id], total: result.total, natural: result.natural, save: '', dc: null, onSave: '', area: null, damage: null, critical });
  }
  /** Tira cada tipo de daño por su lado: cada uno tiene su resistencia. */
  function rollParts(): Rolled[] | null {
    try {
      return parts.map((part, i): Rolled => {
        const { formula, flat } = damageRoll(part, i ? '' : extra, critical);
        if (!formula) return [flat, part.type];
        parseDice(formula);
        const result = roll(formula, { kind: 'damage', key: action.name, type: part.type || undefined, critical }, { author: by.name, secret: by.secret, shown: action.shown, mode: 'normal' });
        if (!result) throw new Error(dice.error);
        return [Math.max(0, result.total), part.type];
      });
    } catch (cause) { error = errorText(cause, m.characters.attacks.rollFailed); return null; }
  }
  function strike() {
    if (damaged || !target) return;
    const damage = rollParts();
    if (!damage) return;
    error = '';
    damaged = true;
    if (fight.isDM) combatActions.add({ ...base(), shown: action.shown, userId: fight.uid, kind: 'attack', targets: [target.fighter.id], total: attacked!.total, natural: attacked!.natural, outcome: 'hit', save: '', dc: null, onSave: '', area: null, damage, critical });
    else api.sendDamage(sentId, damage, critical).catch((cause) => { damaged = false; error = errorText(cause); });
  }
  function cast() {
    if (damaged || !chosen.length || !action.save) return;
    const damage = parts.length ? rollParts() : null;
    if (parts.length && !damage) return;
    error = '';
    damaged = true;
    aim.locked = true;
    const entry = { kind: 'save' as const, targets: chosen.slice(0, 60), total: null, natural: null, save: action.save.ability, dc: action.save.dc, onSave: action.onSave ?? '' as const, area, damage, critical: false };
    if (fight.isDM) combatActions.add({ ...base(), shown: action.shown, userId: fight.uid, outcome: '', ...entry }); else send(entry);
  }
  let known = $derived(action.damage.map((part) => { try { const { formula, flat } = damageRoll(part); return `${formula || flat}${part.type ? ` ${damageLabel(part.type).toLowerCase()}` : ''}`; } catch { return ''; } }).filter(Boolean).join(' + '));
</script>

{#snippet writeDamage()}
  {#if !action.damage.length}
    <div class="fields">
      <label class="field">{m.table.damageDice}<input class="input" maxlength="30" autocomplete="off" placeholder="2d6+3" bind:value={typed} /></label>
      <label class="field">{m.combat.damageType}<select class="select" bind:value={typedType}><option value="">{m.combat.noType}</option>{#each DAMAGE_TYPES as entry}<option value={entry}>{DAMAGE_LABELS[entry]}</option>{/each}</select></label>
    </div>
  {/if}
{/snippet}

<section class="parchment-sheet" aria-label={action.shown}>
  <header>
    <div>
      <h2>{action.shown}</h2>
      <p>{[action.bonus !== null && m.table.toHit(formatModifier(action.bonus)), action.save && m.table.saveOf(ABILITY_NAMES[action.save.ability], action.save.dc), known, action.range !== null && m.table.reaches(action.long ?? action.range)].filter(Boolean).join(' · ')}</p>
    </div>
    <button type="button" class="btn-icon" aria-label={m.common.close} onclick={onClose}><Icon name="close" /></button>
  </header>
  {#if error}<p class="notice" role="alert">{error}</p>{/if}

  {#if !aim.locked}
    <p class="lead" role="status">{area ? (names.length ? m.mesa.measure.reaches(formatList(names)) : m.mesa.measure.reachesNone) : names.length ? m.table.aimedAt(formatList(names)) : action.save ? m.table.pickMany : m.table.pickOne}</p>
    {#if area ? reached.length : near.length}
      <div class="options" role="group" aria-label={m.table.targets}>
        {#each area ? near.filter(({ fighter }) => reached.includes(fighter.id)) : near as { fighter, feet } (fighter.id)}
          <button type="button" class="btn-quiet" aria-pressed={chosen.includes(fighter.id)} onclick={() => { if (area) changed = changed.includes(fighter.id) ? changed.filter((id) => id !== fighter.id) : [...changed, fighter.id]; else aim.pick(fighter.id); }}>{fighterName(fighter)}{#if feet !== null && !area}<small>{m.mesa.feet(feet)}</small>{/if}</button>
        {/each}
      </div>
    {:else if !area}<p>{m.table.nobodyNear}</p>{/if}
    {#each warnings as text (text)}<p class="notice"><span><Icon name="warning" /> {text}</span></p>{/each}
    {#if action.save}
      <div class="end">
        {#if area}
          {#if area.shape !== 'circle'}<button type="button" class="btn-quiet" aria-label={m.mesa.measure.turnLeft} title={m.mesa.measure.turnLeft} onclick={() => onTurn(-15)}><Icon name="undo" /></button><button type="button" class="btn-quiet" aria-label={m.mesa.measure.turnRight} title={m.mesa.measure.turnRight} onclick={() => onTurn(15)}><Icon name="undo" class="mirror" /></button>{/if}
          <button type="button" class="btn-quiet" aria-pressed={shaping} onclick={() => (shaping = !shaping)}><Icon name="area" />{m.table.changeShape}</button>
          <button type="button" class="btn-quiet" onclick={() => onArea(false)}>{m.table.oneByOne}</button>
        {:else}<button type="button" class="btn-quiet" onclick={() => onArea(true)}><Icon name="area" />{m.table.markArea}</button>{/if}
      </div>
      {#if area}<small>{m.table.areaHelp}</small>{/if}
      {@render writeDamage()}
      <button type="button" class="btn-ink big" disabled={!chosen.length || (!!typed.trim() && !formula)} onclick={cast}><Icon name="d20" />{parts.length ? m.table.rollAndAsk(formula) : m.table.askSaves}</button>
      <small>{fight.isDM ? m.table.askSavesDm : m.table.askSavesHint}</small>
    {:else}
      <div class="segmented" role="group" aria-label={m.rolls.howToRoll}>{#each ['disadvantage', 'normal', 'advantage'] as const as value}<button type="button" class="!px-1" aria-pressed={mode === value} onclick={() => (mode = value)}>{m.rolls.modes[value]}</button>{/each}</div>
      <div class="roll">
        {#if action.bonus === null}<label class="field">{m.table.attackBonus}<input class="input" type="number" inputmode="numeric" min="-20" max="40" bind:value={bonus} /></label>{/if}
        <button type="button" class="btn-ink big" disabled={!target || !Number.isInteger(bonus)} onclick={attack}><Icon name="d20" />{m.table.attack(Number.isInteger(bonus) ? formatModifier(bonus!) : '')}</button>
      </div>
    {/if}
  {:else if action.save}
    <p class="lead" role="status">{fight.isDM ? m.table.readyDm : closed ? m.table.resolved : m.table.sentSaves}</p>
    <div class="end"><button type="button" class="btn-ink" onclick={onClose}>{m.mesa.tokens.done}</button></div>
  {:else if attacked}
    <p class="lead">{m.table.aimedAt(formatList(names))}</p>
    <p class={['result', outcome]} role="status"><strong>{attacked.total}</strong>
      <span>{outcome === 'hit' ? (critical ? m.table.crit : m.table.hit) : outcome === 'miss' ? m.table.miss : m.table.waiting}{#if fight.isDM && target && target.fighter.armorClass !== null}{' '}{m.table.against(target.fighter.armorClass)}{/if}</span></p>
    {#if !outcome && !damaged}<p>{m.table.waitingHint}</p>{/if}
    {#if damaged}<p role="status">{fight.isDM ? m.table.readyDm : closed ? m.table.resolved : m.table.sentDamage}</p>
    {:else if outcome !== 'miss' || fight.isDM}
      {@render writeDamage()}
      <div class="fields">
        <label class="field">{m.characters.attacks.extra}<input class="input" maxlength="30" autocomplete="off" placeholder={m.characters.attacks.extraPlaceholder} bind:value={extra} /></label>
        <label class="tick"><input type="checkbox" class="checkbox" bind:checked={critical} />{m.characters.attacks.isCritical}</label>
      </div>
      <button type="button" class={outcome === 'miss' ? 'btn-quiet' : 'btn-ink big'} disabled={!formula} onclick={strike}><Icon name="d20" />{outcome === 'miss' ? m.table.damageAnyway(formula) : m.table.rollDamage(formula)}</button>
    {/if}
    <div class="end">
      <button type="button" class="btn-quiet" onclick={() => aim.again()}><Icon name="restart" />{m.table.again}</button>
      {#if damaged || outcome === 'miss'}<button type="button" class="btn-quiet" onclick={onClose}>{m.mesa.tokens.done}</button>{/if}
    </div>
  {/if}
</section>

<style>
  section { display: grid; gap: 0.5rem; padding: 0.75rem; min-width: 0; color: var(--ink); }
  header { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.5rem; }
  h2 { font-family: inherit; font-size: 1.25rem; font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; }
  header p, small { color: var(--ink-soft); }
  .lead { font-size: 1.125rem; font-weight: 700; }
  .options { display: flex; flex-wrap: wrap; gap: 0.375rem; max-height: 11.5rem; overflow-y: auto; }
  .options button { flex-direction: column; gap: 0; line-height: 1.15; }
  [aria-pressed='true'] { background: var(--gold); color: var(--ink); font-weight: 700; }
  [aria-pressed='true'] small { color: inherit; }
  .big { min-height: 3rem; font-size: 1.125rem; }
  .roll, .fields, .end { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.5rem; }
  .roll .field { width: 7rem; }
  .roll .big { flex: 1; }
  .fields .field { flex: 1 1 9rem; min-width: 0; }
  .tick { display: flex; align-items: center; gap: 0.5rem; min-height: 2.75rem; }
  .result { display: flex; align-items: center; gap: 0.75rem; font-size: 1.125rem; font-weight: 700; }
  .result strong { font-size: 2.25rem; line-height: 1; }
  .notice :global(svg) { display: inline-block; vertical-align: -0.15em; }
  section :global(.mirror) { transform: scaleX(-1); }
  .hit { color: #285a22; }
  .miss { color: #8c1c13; }
</style>
