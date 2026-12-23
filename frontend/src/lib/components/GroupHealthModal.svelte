<script lang="ts">
  import { applyHealthAction, creatureFalls, DAMAGE_TYPES, type DamageType } from '$lib/rules/2024';
  import type { Combatant } from '$lib/types';
  import { DAMAGE_LABELS } from '$lib/utils/weaponForm';
  import Dialog from './Dialog.svelte';
  type Share = 'none' | 'half' | 'full';
  interface Props {
    combatants: Combatant[];
    /** Quién superó la salvación que pidió el DM: se marca solo lo que le toca. */
    saves?: Record<string, boolean> | null;
    busy?: boolean;
    error?: string;
    onApply: (action: { type: 'damage' | 'heal'; amount: number; damageType?: DamageType }, targets: { id: string; half: boolean }[]) => void;
    onClose: () => void;
  }

  let { combatants, saves = null, busy = false, error = '', onApply, onClose }: Props = $props();
  let type = $state<'damage' | 'heal'>('damage');
  let amount = $state<number | null>(null);
  let damageType = $state<DamageType | ''>('');
  /** Lo que recibe quien superó la salvación: depende del conjuro. */
  let onSave = $state<'half' | 'none'>('half');
  const fromSaves = (): Record<string, Share> => Object.fromEntries(Object.entries(saves || {}).map(([id, ok]) => [id, ok ? onSave : 'full']));
  let shares = $state<Record<string, Share>>(fromSaves());
  function changeOnSave(value: typeof onSave) {
    onSave = value;
    for (const [id, ok] of Object.entries(saves || {})) if (ok) shares[id] = value;
  }
  let valid = $derived(Number.isInteger(amount) && amount! > 0 && amount! <= 9999);
  let alive = $derived(combatants.filter((fighter) => fighter.rules.lifeState !== 'dead'));
  // Un golpe con la salvación anterior sin resolver pediría dos a la vez.
  const waits = (fighter: Combatant) => type === 'damage' && fighter.rules.concentrationSaveDC !== null;
  let chosen = $derived(alive.filter((fighter) => !waits(fighter) && (shares[fighter.id] || 'none') !== 'none'));
  const options = $derived<[Share, string][]>(type === 'damage' ? [['none', 'No'], ['half', 'Mitad'], ['full', 'Entero']] : [['none', 'No'], ['full', 'Sí']]);

  function setAll(match: (fighter: Combatant) => boolean, share: Share) {
    for (const fighter of alive) if (match(fighter)) shares[fighter.id] = share;
  }
  function result(fighter: Combatant) {
    const share = shares[fighter.id] || 'none';
    if (waits(fighter)) return 'Primero hay que resolver su salvación de concentración.';
    if (!valid || share === 'none') return `Vida ${fighter.currentHp} de ${fighter.maxHp}`;
    const total = share === 'half' && type === 'damage' ? Math.floor(amount! / 2) : amount!;
    const changed = applyHealthAction(fighter, { type, amount: total, ...(type === 'damage' && damageType ? { damageType } : {}) });
    const next = fighter.type === 'creature' ? creatureFalls(fighter, changed) : changed;
    const fallen = next.rules.lifeState === 'dead' ? ', muere' : next.currentHp === 0 && fighter.currentHp > 0 ? ', cae' : '';
    return `Vida ${fighter.currentHp} → ${next.currentHp}${fallen}`;
  }
  function apply() {
    if (!valid || !chosen.length || busy) return;
    onApply({ type, amount: amount!, ...(type === 'damage' && damageType ? { damageType } : {}) },
      chosen.map((fighter) => ({ id: fighter.id, half: type === 'damage' && shares[fighter.id] === 'half' })));
  }
</script>

<Dialog title="A varios a la vez" subtitle="Una bola de fuego, una trampa, una curación en grupo." {busy} {onClose}>
  {#snippet top()}
    <div class="segmented" role="group" aria-label="Qué se aplica">
      <button type="button" aria-pressed={type === 'damage'} onclick={() => (type = 'damage')}>Daño</button>
      <button type="button" aria-pressed={type === 'heal'} onclick={() => (type = 'heal')}>Curación</button>
    </div>
  {/snippet}
  <div class="space-y-4">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    <div class="grid grid-cols-2 gap-3">
      <label class="field">Cantidad ya tirada<input type="number" inputmode="numeric" min="1" max="9999" class="input" data-autofocus bind:value={amount} /></label>
      {#if type === 'damage'}
        <label class="field">Tipo de daño<select class="select" bind:value={damageType}><option value="">Sin tipo</option>{#each DAMAGE_TYPES as entry}<option value={entry}>{DAMAGE_LABELS[entry]}</option>{/each}</select></label>
      {/if}
    </div>
    {#if saves && type === 'damage'}
      <div>
        <p id="on-save" class="mb-1 font-bold">Quien superó la salvación recibe</p>
        <div class="segmented" role="group" aria-labelledby="on-save">
          <button type="button" aria-pressed={onSave === 'half'} onclick={() => changeOnSave('half')}>La mitad</button>
          <button type="button" aria-pressed={onSave === 'none'} onclick={() => changeOnSave('none')}>Nada</button>
        </div>
      </div>
    {/if}
    <div class="flex flex-wrap gap-2">
      <button type="button" class="btn btn-xs" onclick={() => setAll((fighter) => fighter.type === 'creature' && !fighter.allyId, 'full')}>Todas las criaturas</button>
      <button type="button" class="btn btn-xs" onclick={() => setAll((fighter) => fighter.type !== 'creature', 'full')}>Todo el grupo</button>
      <button type="button" class="btn btn-xs" disabled={!chosen.length} onclick={() => (shares = {})}>Nadie</button>
    </div>
    <ul>
      {#each alive as fighter (fighter.id)}
        <li>
          <span class="min-w-0"><strong class="block break-words leading-tight">{fighter.name}</strong><span class="text-ink-soft">{#if saves && fighter.id in saves}{saves[fighter.id] ? 'Superó' : 'Falló'}.{' '}{/if}{result(fighter)}</span></span>
          {#if !waits(fighter)}
            <span class="shares" role="group" aria-label={`${type === 'damage' ? 'Daño' : 'Curación'} para ${fighter.name}`}>
              {#each options as [value, label]}<button type="button" aria-pressed={(shares[fighter.id] || 'none') === value || (type === 'heal' && value === 'full' && shares[fighter.id] === 'half')} onclick={() => (shares[fighter.id] = value)}>{label}</button>{/each}
            </span>
          {/if}
        </li>
      {/each}
    </ul>
    {#if type === 'damage'}<p class="text-ink-soft">«Mitad» es para quien superó la salvación. Las resistencias se aplican después, si elegís el tipo de daño.</p>{/if}
  </div>
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={onClose}>Cancelar</button>
    <button type="button" class="btn btn-primary" disabled={busy || !valid || !chosen.length} onclick={apply}>{busy ? 'Aplicando…' : chosen.length ? `Aplicar a ${chosen.length}` : 'Aplicar'}</button>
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
