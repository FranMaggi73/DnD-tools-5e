<script lang="ts">
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { untrack } from 'svelte';
  import type { Character } from '$lib/types';
  import { api } from '$lib/api/api';
  import { DAMAGE_TYPES, type DamageType, type HealthAction } from '$lib/rules/2024';
  import { DAMAGE_LABELS } from '$lib/utils/weaponForm';
  import { availableDice, classLevels } from '$lib/rules/classes';
  import HealthControls from './HealthControls.svelte';
  import HitDiceFields from './HitDiceFields.svelte';
  interface Props {
    character: Character;
    editable?: boolean;
  }

  let { character, editable = false }: Props = $props();
  let busy = $state(false);
  let error = $state('');
  let result = $state('');
  let dice = $state<Record<number, number>>({});
  let several = $derived(classLevels(character).length > 1);
  // Valores iniciales de campos editables: a propósito no siguen los cambios de la prop.
  const initial = untrack(() => character.rules);
  let dieSize = $state(initial.hitDieSize);
  let resistances = $state<DamageType[]>([...initial.resistances]);
  let vulnerabilities = $state<DamageType[]>([...initial.vulnerabilities]);
  let immunities = $state<DamageType[]>([...initial.immunities]);
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    busy = true; error = ''; result = '';
    try { await action(); } catch (cause) { error = errorText(cause, m.characters.saveFailed); }
    finally { busy = false; }
  }
  function health(action: HealthAction) { return run(() => api.applyCharacterHealth(character.id, action)); }
  function takeRest(kind: 'short' | 'long') {
    return run(async () => {
      const response = await api.restCharacter(character.id, kind, kind === 'short' ? availableDice(character, dice) : 0);
      const text = m.characters.state;
      result = kind === 'long' ? text.longRestDone : response.rolls.length ? text.shortRestDone(response.rolls.join(', ')) : text.shortRestNoDice;
    });
  }
</script>

{#if editable}
  {#if error}<p class="notice my-2" role="alert">{error}</p>{/if}
  {#if result}<p class="my-2 font-bold text-heal" role="status">{result}</p>{/if}
  <details class="fold">
    <summary>{m.characters.state.health}</summary>
    <HealthControls target={character} {busy} onHealth={health} />
  </details>
  <details class="fold">
    <summary>{m.characters.state.rests}</summary>
    <fieldset disabled={busy} class="space-y-3">
      <HitDiceFields {character} bind:dice />
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn flex-1" onclick={() => takeRest('short')}>{m.characters.state.shortRest}</button>
        <button type="button" class="btn flex-1" onclick={() => takeRest('long')}>{m.characters.state.longRest}</button>
      </div>
      <p class="text-ink-soft">{m.characters.state.restHint}</p>
    </fieldset>
  </details>
  <details class="fold">
    <summary>{several ? m.characters.state.defenses : m.characters.state.defensesAndDie}</summary>
    <fieldset disabled={busy} class="space-y-3">
      {#each [
        { title: m.characters.state.resistances, get: () => resistances, set: (value: DamageType[]) => (resistances = value) },
        { title: m.characters.state.vulnerabilities, get: () => vulnerabilities, set: (value: DamageType[]) => (vulnerabilities = value) },
        { title: m.characters.state.immunities, get: () => immunities, set: (value: DamageType[]) => (immunities = value) }
      ] as group}
        <div role="group" aria-label={group.title}>
          <p class="mb-1.5 font-bold">{group.title}</p>
          <div class="flex flex-wrap gap-1.5">
            {#each DAMAGE_TYPES as type}
              {@const on = group.get().includes(type)}
              <button type="button" class="damage-type" aria-pressed={on} onclick={() => group.set(on ? group.get().filter((entry) => entry !== type) : [...group.get(), type])}>{DAMAGE_LABELS[type]}</button>
            {/each}
          </div>
        </div>
      {/each}
      <div class="flex items-end gap-2">
        {#if !several}<label class="field flex-1">{m.characters.state.hitDie} <select bind:value={dieSize} class="select">{#each [6,8,10,12] as size}<option value={size}>d{size}</option>{/each}</select></label>{/if}
        <button type="button" class="btn btn-primary" onclick={() => run(() => api.updateCharacterRules(character.id, { ...(several ? {} : { hitDieSize: dieSize }), resistances, vulnerabilities, immunities }))}>{m.characters.state.save}</button>
      </div>
    </fieldset>
  </details>
{/if}

<style>
  .damage-type { min-height: 2.25rem; padding: 0.125rem 0.75rem; border: 1px solid var(--rule-strong); border-radius: 999px; background: var(--parchment-light); }
  .damage-type[aria-pressed='true'] { border-color: var(--ink); background: var(--ink); color: #fff; font-weight: 700; }
  .damage-type:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  @media (max-width: 639px) { .damage-type { min-height: 2.75rem; } }
</style>
