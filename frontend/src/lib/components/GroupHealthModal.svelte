<script lang="ts">
  import { m } from '$lib/i18n';
  import { fighterName } from '$lib/api/catalogText';
  import { untrack } from 'svelte';
  import { takes } from '$lib/rules/mapActions';
  import { applyHealthAction, creatureFalls, DAMAGE_TYPES, type DamageType } from '$lib/rules/2024';
  import type { Combatant } from '$lib/types';
  import { DAMAGE_LABELS } from '$lib/utils/weaponForm';
  import Dialog from './Dialog.svelte';
  type Share = 'none' | 'half' | 'full';
  interface Props {
    combatants: Combatant[];
    /** Quién superó la salvación que pidió el DM: se marca solo lo que le toca. */
    saves?: Record<string, boolean> | null;
    /** Lo que ya se tiró en el mapa. Con `onSave` en null, hay que elegir qué recibe quien se salvó. */
    preset?: { amount: number | null; type: DamageType | ''; onSave: 'half' | 'none' | null } | null;
    busy?: boolean;
    error?: string;
    onApply: (action: { type: 'damage' | 'heal'; amount: number; damageType?: DamageType }, targets: { id: string; half: boolean }[]) => void;
    onClose: () => void;
  }

  let { combatants, saves = null, preset = null, busy = false, error = '', onApply, onClose }: Props = $props();
  let type = $state<'damage' | 'heal'>('damage');
  let amount = $state<number | null>(untrack(() => preset?.amount ?? null));
  let damageType = $state<DamageType | ''>(untrack(() => preset?.type ?? ''));
  /** Lo que recibe quien superó la salvación: depende del conjuro. */
  let onSave = $state<'half' | 'none' | null>(untrack(() => (preset ? preset.onSave : 'half')));
  /** Falta decidirlo, y a alguien le cambia el resultado. */
  let undecided = $derived(type === 'damage' && onSave === null && Object.values(saves || {}).some(Boolean));
  const fromSaves = (): Record<string, Share> => Object.fromEntries(Object.entries(saves || {}).map(([id, ok]) => [id, ok ? onSave ?? 'none' : 'full']));
  let shares = $state<Record<string, Share>>(fromSaves());
  function changeOnSave(value: 'half' | 'none') {
    onSave = value;
    for (const [id, ok] of Object.entries(saves || {})) if (ok) shares[id] = value;
  }
  let valid = $derived(Number.isInteger(amount) && amount! > 0 && amount! <= 9999);
  let alive = $derived(combatants.filter((fighter) => fighter.rules.lifeState !== 'dead'));
  // Un golpe con la salvación anterior sin resolver pediría dos a la vez.
  const waits = (fighter: Combatant) => type === 'damage' && fighter.rules.concentrationSaveDC !== null;
  let chosen = $derived(alive.filter((fighter) => !waits(fighter) && (shares[fighter.id] || 'none') !== 'none'));
  const options = $derived<[Share, string][]>(type === 'damage' ? [['none', m.combat.group.shareNone], ['half', m.combat.group.shareHalf], ['full', m.combat.group.shareFull]] : [['none', m.combat.group.shareNone], ['full', m.combat.group.shareYes]]);

  function setAll(match: (fighter: Combatant) => boolean, share: Share) {
    for (const fighter of alive) if (match(fighter)) shares[fighter.id] = share;
  }
  function result(fighter: Combatant) {
    const share = shares[fighter.id] || 'none';
    if (waits(fighter)) return m.combat.group.waits;
    if (!valid || share === 'none') return m.combat.hpOf(fighter.currentHp, fighter.maxHp);
    const total = share === 'half' && type === 'damage' ? Math.floor(amount! / 2) : amount!;
    const changed = applyHealthAction(fighter, { type, amount: total, ...(type === 'damage' && damageType ? { damageType } : {}) });
    const next = fighter.type === 'creature' ? creatureFalls(fighter, changed) : changed;
    const { change, changeDies, changeFalls } = m.combat.group;
    const text = next.rules.lifeState === 'dead' ? changeDies : next.currentHp === 0 && fighter.currentHp > 0 ? changeFalls : change;
    // Si le entra más o menos de lo tirado, se dice por qué.
    const [{ why }] = takes(fighter, [[total, type === 'damage' ? damageType : '']]);
    const note = type === 'damage' && why ? { immune: m.table.immune, resists: m.table.resists, vulnerable: m.table.vulnerable, both: m.table.both }[why] : '';
    return `${text(fighter.currentHp, next.currentHp)}${note ? ` ${note}` : ''}`;
  }
  function apply() {
    if (!valid || !chosen.length || busy || undecided) return;
    onApply({ type, amount: amount!, ...(type === 'damage' && damageType ? { damageType } : {}) },
      chosen.map((fighter) => ({ id: fighter.id, half: type === 'damage' && shares[fighter.id] === 'half' })));
  }
</script>

<Dialog title={m.combat.group.title} subtitle={m.combat.group.subtitle} {busy} {onClose}>
  {#snippet top()}
    <div class="segmented" role="group" aria-label={m.combat.group.what}>
      <button type="button" aria-pressed={type === 'damage'} onclick={() => (type = 'damage')}>{m.combat.damage}</button>
      <button type="button" aria-pressed={type === 'heal'} onclick={() => (type = 'heal')}>{m.combat.healing}</button>
    </div>
  {/snippet}
  <div class="space-y-4">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    <div class="grid grid-cols-2 gap-3">
      <label class="field">{m.combat.group.rolled}<input type="number" inputmode="numeric" min="1" max="9999" class="input" data-autofocus bind:value={amount} /></label>
      {#if type === 'damage'}
        <label class="field">{m.combat.damageType}<select class="select" bind:value={damageType}><option value="">{m.combat.noType}</option>{#each DAMAGE_TYPES as entry}<option value={entry}>{DAMAGE_LABELS[entry]}</option>{/each}</select></label>
      {/if}
    </div>
    {#if saves && type === 'damage'}
      <div>
        <p id="on-save" class="mb-1 font-bold">{m.combat.group.onSave}</p>{#if undecided}<p class="notice mb-1">{m.table.saveChoose}</p>{/if}
        <div class="segmented" role="group" aria-labelledby="on-save">
          <button type="button" aria-pressed={onSave === 'half'} onclick={() => changeOnSave('half')}>{m.combat.group.half}</button>
          <button type="button" aria-pressed={onSave === 'none'} onclick={() => changeOnSave('none')}>{m.combat.group.nothing}</button>
        </div>
      </div>
    {/if}
    <div class="flex flex-wrap gap-2">
      <button type="button" class="btn btn-xs" onclick={() => setAll((fighter) => fighter.type === 'creature' && !fighter.allyId, 'full')}>{m.combat.group.allCreatures}</button>
      <button type="button" class="btn btn-xs" onclick={() => setAll((fighter) => fighter.type !== 'creature', 'full')}>{m.combat.group.wholeParty}</button>
      <button type="button" class="btn btn-xs" disabled={!chosen.length} onclick={() => (shares = {})}>{m.combat.group.nobody}</button>
    </div>
    <ul>
      {#each alive as fighter (fighter.id)}
        <li>
          <span class="min-w-0"><strong class="block break-words leading-tight">{fighterName(fighter)}</strong><span class="text-ink-soft">{#if saves && fighter.id in saves}{saves[fighter.id] ? m.combat.group.succeeded : m.combat.group.failed}{' '}{/if}{result(fighter)}</span></span>
          {#if !waits(fighter)}
            <span class="shares" role="group" aria-label={type === 'damage' ? m.combat.group.damageFor(fighterName(fighter)) : m.combat.group.healingFor(fighterName(fighter))}>
              {#each options as [value, label]}<button type="button" aria-pressed={(shares[fighter.id] || 'none') === value || (type === 'heal' && value === 'full' && shares[fighter.id] === 'half')} onclick={() => (shares[fighter.id] = value)}>{label}</button>{/each}
            </span>
          {/if}
        </li>
      {/each}
    </ul>
    {#if type === 'damage'}<p class="text-ink-soft">{m.combat.group.hint}</p>{/if}
  </div>
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={onClose}>{m.common.cancel}</button>
    <button type="button" class="btn btn-primary" disabled={busy || !valid || !chosen.length || undecided} onclick={apply}>{busy ? m.combat.group.applying : chosen.length ? m.combat.group.applyTo(chosen.length) : m.combat.group.apply}</button>
  {/snippet}
</Dialog>

<style>
  li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 0.75rem; padding-block: 0.625rem; border-top: 1px solid var(--rule); }
  .shares { display: flex; border: 1px solid var(--rule-strong); border-radius: 0.5rem; overflow: hidden; }
  .shares button { min-height: 2.5rem; padding-inline: 0.875rem; background: var(--parchment-light); }
  .shares button + button { border-left: 1px solid var(--rule); }
  .shares button[aria-pressed='true'] { background: var(--ink); color: #fff; font-weight: 700; }
  .shares button:focus-visible { outline: 2px solid var(--gold); outline-offset: -3px; }
  @media (max-width: 1023px) { .shares button { min-height: 2.75rem; } }
</style>
