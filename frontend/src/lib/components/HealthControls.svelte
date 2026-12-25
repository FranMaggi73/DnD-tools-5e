<script lang="ts">
  import { m } from '$lib/i18n';
  import Rich from '$lib/i18n/Rich.svelte';
  import { untrack } from 'svelte';
  import { DAMAGE_TYPES, type HealthAction, type HealthState, type DamageType } from '$lib/rules/2024';
  import { DAMAGE_LABELS } from '$lib/utils/weaponForm';
  interface Props {
    target: HealthState;
    busy?: boolean;
    /** Un monstruo muere al llegar a 0; el DM puede dejarlo inconsciente. */
    creature?: boolean;
    onHealth?: (action: HealthAction) => void;
  }

  let { target, busy = false, creature = false, onHealth }: Props = $props();
  // Valores iniciales de campos editables: a propósito no siguen los cambios de la prop.
  const initial = untrack(() => target);
  let amount = $state(1);
  let damageType = $state<DamageType | ''>('');
  let critical = $state(false);
  let temporary = $state(initial.temporaryHp);
  let roll = $state(10);
  let saveModifier = $state(0);
  let exhaustion = $state(initial.rules.exhaustion);
  let concentration = $state(initial.rules.concentration);
  /** El tipo de daño, con lo que le hace a este objetivo. */
  function damageOption(type: DamageType): string {
    const { immune, resists, vulnerable, resistsVulnerable } = m.combat.health;
    const { immunities, resistances, vulnerabilities } = target.rules;
    const name = DAMAGE_LABELS[type];
    if (immunities.includes(type)) return immune(name);
    if (resistances.includes(type)) return vulnerabilities.includes(type) ? resistsVulnerable(name) : resists(name);
    return vulnerabilities.includes(type) ? vulnerable(name) : name;
  }
  let lifeState = $derived(m.rules.lifeState[target.rules.lifeState]);
  function send(action: HealthAction) { if (!busy) onHealth?.(action); }
</script>

<div class="space-y-5">
  <p class="text-lg font-bold" aria-live="polite">
    {target.temporaryHp ? m.combat.health.statusTemporary(lifeState, target.currentHp, target.maxHp, target.temporaryHp) : m.combat.health.status(lifeState, target.currentHp, target.maxHp)}
  </p>
  <fieldset disabled={busy} class="space-y-3">
    <legend class="group-title">{m.combat.health.damageAndHealing}</legend>
    <div class="grid grid-cols-2 gap-3">
      <label class="field">{m.combat.amount} <input aria-label={m.combat.health.amountLabel} type="number" inputmode="numeric" min="0" max="9999" bind:value={amount} class="input" /></label>
      <label class="field">{m.combat.damageType}
        <select bind:value={damageType} class="select"><option value="">{m.combat.noType}</option>{#each DAMAGE_TYPES as type}<option value={type}>{damageOption(type)}</option>{/each}</select>
      </label>
    </div>
    {#if !creature}<label class="flex gap-2.5 items-center"><input type="checkbox" bind:checked={critical} class="checkbox" /> {m.combat.health.critical}</label>{/if}
    <div class="flex flex-wrap gap-2">
      <button type="button" class="btn btn-error flex-1" disabled={target.rules.lifeState === 'dead'} onclick={() => send({ type: 'damage', amount, critical, ...(damageType ? { damageType } : {}) })}>{m.combat.health.applyDamage}</button>
      <button type="button" class="btn btn-success flex-1" disabled={target.rules.lifeState === 'dead'} onclick={() => send({ type: 'heal', amount })}>{m.combat.heal}</button>
      {#if target.rules.lifeState === 'dead'}
        {#if creature}<button type="button" class="btn btn-primary w-full" onclick={() => send({ type: 'knockout' })}>{m.combat.health.knockout}</button>{/if}
        <button type="button" class={creature ? 'btn w-full' : 'btn btn-primary w-full'} onclick={() => send({ type: 'revive', amount })}>{creature ? m.combat.health.returnHp : m.combat.health.revive}</button>
      {/if}
    </div>
    {#if creature}<p class="text-ink-soft">{m.combat.health.creatureDies}</p>{/if}
    <p class="text-ink-soft">{m.combat.health.totalHint}</p>
    <div class="flex gap-2 items-end">
      <label class="field flex-1">{m.combat.temporaryHp} <input type="number" inputmode="numeric" min="0" max="9999" bind:value={temporary} class="input" /></label>
      <button type="button" class="btn" onclick={() => send({ type: 'temporary', amount: temporary })}>{m.combat.health.replace}</button>
    </div>
    <p class="text-ink-soft">{m.combat.health.temporaryHint}</p>
  </fieldset>

  {#if target.currentHp === 0 && target.rules.lifeState !== 'dead'}
    <fieldset disabled={busy} class="space-y-3 border-t border-ink/20 pt-4">
      <legend class="group-title float-left w-full">{m.combat.health.deathSaves}</legend>
      <p class="clear-both"><Rich parts={m.combat.health.deathCount(target.deathSaves.successes, target.deathSaves.failures)} /></p>
      {#if target.rules.lifeState !== 'stable'}
        <div class="grid grid-cols-2 gap-3">
          <label class="field">{m.combat.health.natural} <input type="number" min="1" max="20" bind:value={roll} class="input" /></label>
          <label class="field">{m.combat.health.modifier} <input type="number" min="-100" max="100" bind:value={saveModifier} class="input" /></label>
        </div>
      {/if}
      <div class="flex flex-wrap gap-2">
        {#if target.rules.lifeState !== 'stable'}<button type="button" class="btn btn-primary" onclick={() => send({ type: 'deathSave', roll, modifier: saveModifier })}>{m.combat.health.resolve}</button>{/if}
        <button type="button" class="btn" onclick={() => send({ type: 'stabilize' })}>{m.combat.health.stabilize}</button>
      </div>
      <p class="text-ink-soft">{m.combat.health.deathHint}</p>
    </fieldset>
  {/if}

  <fieldset disabled={busy} class="space-y-3 border-t border-ink/20 pt-4">
    <legend class="group-title float-left w-full">{m.combat.health.states}</legend>
    <label class="clear-both flex gap-2.5 items-center"><input type="checkbox" class="checkbox" checked={target.rules.heroicInspiration} onchange={(event) => send({ type: 'inspiration', value: event.currentTarget.checked })} /> <span>{m.combat.health.inspiration} <span class="text-ink-soft">{m.combat.health.inspirationHint}</span></span></label>
    {#if target.rules.concentrationSaveDC !== null}
      <div class="notice flex-wrap" role="status">
        <p>{m.combat.health.concentrationPending(target.rules.concentrationSaveDC)}</p>
        <span class="flex gap-2">
          <button type="button" class="btn-quiet" onclick={() => send({ type: 'concentrationResult', success: true })}>{m.combat.health.succeeded}</button>
          <button type="button" class="btn-quiet" onclick={() => send({ type: 'concentrationResult', success: false })}>{m.combat.health.failed}</button>
        </span>
      </div>
    {/if}
    <label class="field">{m.combat.health.concentratingOn} <input type="text" maxlength="150" bind:value={concentration} class="input" placeholder={m.combat.health.concentrationPlaceholder} /></label>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="btn" onclick={() => send({ type: 'concentration', name: concentration })}>{m.combat.health.saveConcentration}</button>
      {#if target.rules.concentration}<button type="button" class="btn" onclick={() => send({ type: 'concentration', name: '' })}>{m.combat.health.endConcentration}</button>{/if}
    </div>
    <div class="flex gap-2 items-end">
      <label class="field flex-1">{m.combat.health.exhaustion} <input type="number" min="0" max="6" bind:value={exhaustion} class="input" /></label>
      <button type="button" class="btn" onclick={() => send({ type: 'exhaustion', level: exhaustion })}>{m.combat.health.applyLevel}</button>
    </div>
    <p class="text-ink-soft">{m.combat.health.exhaustionHint}</p>
  </fieldset>
</div>
