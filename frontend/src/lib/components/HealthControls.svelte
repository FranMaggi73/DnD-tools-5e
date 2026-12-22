<script lang="ts">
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
  const labels = { alive: 'Vivo', unconscious: 'Inconsciente', stable: 'Estable', dead: 'Muerto' };
  const defense = (type: DamageType) => target.rules.immunities.includes(type) ? ' (inmune)' : [target.rules.resistances.includes(type) && ' (resiste)', target.rules.vulnerabilities.includes(type) && ' (vulnerable)'].filter(Boolean).join('');
  function send(action: HealthAction) { if (!busy) onHealth?.(action); }
</script>

<div class="space-y-5">
  <p class="text-lg font-bold" aria-live="polite">
    {labels[target.rules.lifeState]}, {target.currentHp} de {target.maxHp} de vida{target.temporaryHp ? ` y ${target.temporaryHp} temporales` : ''}
  </p>
  <fieldset disabled={busy} class="space-y-3">
    <legend class="group-title">Daño y curación</legend>
    <div class="grid grid-cols-2 gap-3">
      <label class="field">Cantidad <input aria-label="Cantidad de daño o curación" type="number" inputmode="numeric" min="0" max="9999" bind:value={amount} class="input" /></label>
      <label class="field">Tipo de daño
        <select bind:value={damageType} class="select"><option value="">Sin tipo</option>{#each DAMAGE_TYPES as type}<option value={type}>{DAMAGE_LABELS[type]}{defense(type)}</option>{/each}</select>
      </label>
    </div>
    {#if !creature}<label class="flex gap-2.5 items-center"><input type="checkbox" bind:checked={critical} class="checkbox" /> Fue un crítico (a 0 de vida suma dos fallos)</label>{/if}
    <div class="flex flex-wrap gap-2">
      <button type="button" class="btn btn-error flex-1" disabled={target.rules.lifeState === 'dead'} onclick={() => send({ type: 'damage', amount, critical, ...(damageType ? { damageType } : {}) })}>Aplicar daño</button>
      <button type="button" class="btn btn-success flex-1" disabled={target.rules.lifeState === 'dead'} onclick={() => send({ type: 'heal', amount })}>Curar</button>
      {#if target.rules.lifeState === 'dead'}
        {#if creature}<button type="button" class="btn btn-primary w-full" onclick={() => send({ type: 'knockout' })}>Dejarlo inconsciente en vez de muerto</button>{/if}
        <button type="button" class={creature ? 'btn w-full' : 'btn btn-primary w-full'} onclick={() => send({ type: 'revive', amount })}>{creature ? 'Devolverle esa vida' : 'Revivir con intervención del DM'}</button>
      {/if}
    </div>
    {#if creature}<p class="text-ink-soft">Un monstruo muere al llegar a 0 de vida y deja de tener turnos.</p>{/if}
    <p class="text-ink-soft">Ingresá el total ya tirado, también en un crítico. Las resistencias y vulnerabilidades se aplican antes que la vida temporal.</p>
    <div class="flex gap-2 items-end">
      <label class="field flex-1">Vida temporal <input type="number" inputmode="numeric" min="0" max="9999" bind:value={temporary} class="input" /></label>
      <button type="button" class="btn" onclick={() => send({ type: 'temporary', amount: temporary })}>Reemplazar</button>
    </div>
    <p class="text-ink-soft">La vida temporal se reemplaza, no se suma. No cura ni devuelve la consciencia.</p>
  </fieldset>

  {#if target.currentHp === 0 && target.rules.lifeState !== 'dead'}
    <fieldset disabled={busy} class="space-y-3 border-t border-ink/20 pt-4">
      <legend class="group-title float-left w-full">Salvaciones de muerte</legend>
      <p class="clear-both"><strong>{target.deathSaves.successes} de 3</strong> éxitos, <strong>{target.deathSaves.failures} de 3</strong> fallos</p>
      {#if target.rules.lifeState !== 'stable'}
        <div class="grid grid-cols-2 gap-3">
          <label class="field">d20 natural <input type="number" min="1" max="20" bind:value={roll} class="input" /></label>
          <label class="field">Modificador especial <input type="number" min="-100" max="100" bind:value={saveModifier} class="input" /></label>
        </div>
      {/if}
      <div class="flex flex-wrap gap-2">
        {#if target.rules.lifeState !== 'stable'}<button type="button" class="btn btn-primary" onclick={() => send({ type: 'deathSave', roll, modifier: saveModifier })}>Resolver salvación</button>{/if}
        <button type="button" class="btn" onclick={() => send({ type: 'stabilize' })}>Estabilizar</button>
      </div>
      <p class="text-ink-soft">Un 1 natural suma dos fallos y un 20 recupera 1 de vida. Al curarse o estabilizarse, los contadores vuelven a cero.</p>
    </fieldset>
  {/if}

  <fieldset disabled={busy} class="space-y-3 border-t border-ink/20 pt-4">
    <legend class="group-title float-left w-full">Estados</legend>
    <label class="clear-both flex gap-2.5 items-center"><input type="checkbox" class="checkbox" checked={target.rules.heroicInspiration} onchange={(event) => send({ type: 'inspiration', value: event.currentTarget.checked })} /> <span>Inspiración heroica <span class="text-ink-soft">(permite volver a tirar un dado y usar el nuevo resultado)</span></span></label>
    {#if target.rules.concentrationSaveDC !== null}
      <div class="notice flex-wrap" role="status">
        <p>Salvación de Constitución pendiente, CD {target.rules.concentrationSaveDC}</p>
        <span class="flex gap-2">
          <button type="button" class="btn-quiet" onclick={() => send({ type: 'concentrationResult', success: true })}>La superó</button>
          <button type="button" class="btn-quiet" onclick={() => send({ type: 'concentrationResult', success: false })}>La falló</button>
        </span>
      </div>
    {/if}
    <label class="field">Concentración en <input type="text" maxlength="150" bind:value={concentration} class="input" placeholder="Nombre del hechizo o efecto" /></label>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="btn" onclick={() => send({ type: 'concentration', name: concentration })}>Guardar concentración</button>
      {#if target.rules.concentration}<button type="button" class="btn" onclick={() => send({ type: 'concentration', name: '' })}>Terminar</button>{/if}
    </div>
    <div class="flex gap-2 items-end">
      <label class="field flex-1">Agotamiento, de 0 a 6 <input type="number" min="0" max="6" bind:value={exhaustion} class="input" /></label>
      <button type="button" class="btn" onclick={() => send({ type: 'exhaustion', level: exhaustion })}>Aplicar nivel</button>
    </div>
    <p class="text-ink-soft">Cada nivel resta 2 a las tiradas de d20 y 5 pies de velocidad. El nivel 6 causa la muerte.</p>
  </fieldset>
</div>
