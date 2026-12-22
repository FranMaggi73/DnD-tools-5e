<script lang="ts">
  import { untrack } from 'svelte';
  import type { Character } from '$lib/types';
  import { api } from '$lib/api/api';
  import { DAMAGE_TYPES, type DamageType, type HealthAction } from '$lib/rules/2024';
  import { DAMAGE_LABELS } from '$lib/utils/weaponForm';
  import HealthControls from './HealthControls.svelte';
  interface Props {
    character: Character;
    editable?: boolean;
  }

  let { character, editable = false }: Props = $props();
  let busy = $state(false);
  let error = $state('');
  let result = $state('');
  let dice = $state(1);
  // Valores iniciales de campos editables: a propósito no siguen los cambios de la prop.
  const initial = untrack(() => character.rules);
  let dieSize = $state(initial.hitDieSize);
  let resistances = $state<DamageType[]>([...initial.resistances]);
  let vulnerabilities = $state<DamageType[]>([...initial.vulnerabilities]);
  let immunities = $state<DamageType[]>([...initial.immunities]);
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    busy = true; error = ''; result = '';
    try { await action(); } catch (cause) { error = cause instanceof Error ? cause.message : 'No se pudo guardar.'; }
    finally { busy = false; }
  }
  function health(action: HealthAction) { return run(() => api.applyCharacterHealth(character.id, action)); }
  function takeRest(kind: 'short' | 'long') {
    return run(async () => {
      const response = await api.restCharacter(character.id, kind, kind === 'short' ? dice : 0);
      result = kind === 'long' ? 'Descanso largo aplicado.' : `Descanso corto aplicado. Dados: ${response.rolls.join(', ') || 'ninguno'}.`;
    });
  }
</script>

{#if editable}
  {#if error}<p class="notice my-2" role="alert">{error}</p>{/if}
  {#if result}<p class="my-2 font-bold text-heal" role="status">{result}</p>{/if}
  <details class="fold">
    <summary>Vida y estados</summary>
    <HealthControls target={character} {busy} onHealth={health} />
  </details>
  <details class="fold">
    <summary>Descansos</summary>
    <fieldset disabled={busy} class="space-y-3">
      <p>Quedan <strong>{Math.max(0, character.level - character.rules.hitDiceSpent)} de {character.level}</strong> dados de golpe d{character.rules.hitDieSize}.</p>
      <label class="field">Dados a gastar en un descanso corto <input type="number" inputmode="numeric" min="0" max={Math.max(0, character.level - character.rules.hitDiceSpent)} bind:value={dice} class="input" /></label>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn flex-1" onclick={() => takeRest('short')}>Descanso corto</button>
        <button type="button" class="btn flex-1" onclick={() => takeRest('long')}>Descanso largo</button>
      </div>
      <p class="text-ink-soft">El corto tira los dados elegidos y suma Constitución a cada uno. El largo recupera la vida y los dados de golpe, quita la vida temporal y baja un nivel de agotamiento.</p>
    </fieldset>
  </details>
  <details class="fold">
    <summary>Defensas y dado de golpe</summary>
    <fieldset disabled={busy} class="space-y-3">
      {#each [
        { title: 'Resistencias', get: () => resistances, set: (value: DamageType[]) => (resistances = value) },
        { title: 'Vulnerabilidades', get: () => vulnerabilities, set: (value: DamageType[]) => (vulnerabilities = value) },
        { title: 'Inmunidades al daño', get: () => immunities, set: (value: DamageType[]) => (immunities = value) }
      ] as group}
        <div role="group" aria-label={group.title}>
          <p class="mb-1.5 font-bold">{group.title}</p>
          <div class="flex flex-wrap gap-1.5">
            {#each DAMAGE_TYPES as type}
              {@const on = group.get().includes(type)}
              <button type="button" class="toggle" aria-pressed={on} onclick={() => group.set(on ? group.get().filter((entry) => entry !== type) : [...group.get(), type])}>{DAMAGE_LABELS[type]}</button>
            {/each}
          </div>
        </div>
      {/each}
      <div class="flex items-end gap-2">
        <label class="field flex-1">Dado de golpe <select bind:value={dieSize} class="select">{#each [6,8,10,12] as size}<option value={size}>d{size}</option>{/each}</select></label>
        <button type="button" class="btn btn-primary" onclick={() => run(() => api.updateCharacterRules(character.id, { hitDieSize: dieSize, resistances, vulnerabilities, immunities }))}>Guardar</button>
      </div>
    </fieldset>
  </details>
{/if}

<style>
  .toggle { min-height: 2.25rem; padding: 0.125rem 0.75rem; border: 1px solid var(--rule-strong); border-radius: 999px; background: var(--parchment-light); }
  .toggle[aria-pressed='true'] { border-color: var(--ink); background: var(--ink); color: #fff; font-weight: 700; }
  .toggle:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  @media (max-width: 639px) { .toggle { min-height: 2.75rem; } }
</style>
