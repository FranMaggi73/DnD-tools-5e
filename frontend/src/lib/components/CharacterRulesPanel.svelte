<script lang="ts">
  import { untrack } from 'svelte';
  import type { Character } from '$lib/types';
  import { api } from '$lib/api/api';
  import { DAMAGE_TYPES, type DamageType, type HealthAction } from '$lib/rules/2024';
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
  let resistances = $state([...initial.resistances]);
  let vulnerabilities = $state([...initial.vulnerabilities]);
  let immunities = $state([...initial.immunities]);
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
  <details class="border border-neutral/30 rounded-lg p-2 mt-2">
    <summary class="font-medieval cursor-pointer">Vida, estados y descansos · reglas 2024</summary>
    <div class="space-y-3 pt-3">
      {#if error}<p class="text-error" role="alert">{error}</p>{/if}
      {#if result}<p class="text-success" role="status">{result}</p>{/if}
      <HealthControls target={character} {busy} onHealth={health} />
      <fieldset disabled={busy} class="space-y-3 border-t border-neutral/20 pt-3">
        <legend class="font-medieval">Descansos y dados de golpe</legend>
        <p>{Math.max(0, character.level - character.rules.hitDiceSpent)}/{character.level} dados d{character.rules.hitDieSize} disponibles</p>
        <label class="form-control">Dados a gastar en descanso corto <input type="number" min="0" max={Math.max(0, character.level - character.rules.hitDiceSpent)} bind:value={dice} class="input input-bordered input-sm" /></label>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-sm" onclick={() => takeRest('short')}>Completar descanso corto</button>
          <button class="btn btn-sm" onclick={() => takeRest('long')}>Completar descanso largo</button>
        </div>
        <p class="text-xs">El corto tira los dados elegidos y suma Constitución a cada uno. El largo recupera HP y todos los dados de golpe, quita los HP temporales y reduce un nivel de agotamiento. El DM confirma que se cumplieron la duración y los requisitos del descanso.</p>
      </fieldset>
      <details class="border-t border-neutral/20 pt-3">
        <summary class="cursor-pointer">Defensas y tipo de dado de golpe</summary>
        <fieldset disabled={busy} class="space-y-3 mt-3">
          <label class="form-control">Dado de golpe <select bind:value={dieSize} class="select select-bordered select-sm">{#each [6,8,10,12] as size}<option value={size}>d{size}</option>{/each}</select></label>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label class="form-control">Resistencias <select aria-label="Resistencias" multiple size="5" bind:value={resistances} class="select select-bordered h-auto">{#each DAMAGE_TYPES as type}<option value={type}>{type}</option>{/each}</select></label>
            <label class="form-control">Vulnerabilidades <select aria-label="Vulnerabilidades" multiple size="5" bind:value={vulnerabilities} class="select select-bordered h-auto">{#each DAMAGE_TYPES as type}<option value={type}>{type}</option>{/each}</select></label>
            <label class="form-control">Inmunidades al daño <select aria-label="Inmunidades" multiple size="5" bind:value={immunities} class="select select-bordered h-auto">{#each DAMAGE_TYPES as type}<option value={type}>{type}</option>{/each}</select></label>
          </div>
          <p class="text-xs">Usá Ctrl o Cmd para seleccionar varios tipos de daño.</p>
          <button class="btn btn-sm" onclick={() => run(() => api.updateCharacterRules(character.id, { hitDieSize: dieSize, resistances, vulnerabilities, immunities }))}>Guardar defensas y dado</button>
        </fieldset>
      </details>
    </div>
  </details>
{/if}

<style>
 .input,.select {color:#f7ecd8;background:#2d241c;}
 .btn:disabled {color:#594c39;background:#d8c9aa;border-color:#9e8a69;opacity:1;}
</style>
