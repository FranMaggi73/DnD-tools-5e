<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
  import { api } from '$lib/api/api';
  import { d20 } from '$lib/rules/dice';
  import { roll } from '$lib/stores/dice.svelte';
  import { formatModifier, type Character } from '$lib/types';
  import { saveTotal } from '$lib/utils/sheetLabels';
  interface Props {
    character: Character;
    fighterId: string;
    round: number;
    /** La salvación de muerte se tira al empezar el turno propio. */
    canRollDeath?: boolean;
    /** Quien mira no es quien juega el personaje: ve los contadores, sin tirar. */
    readOnly?: boolean;
  }

  let { character, fighterId, round, canRollDeath = false, readOnly = false }: Props = $props();
  let busy = $state(false);
  let error = $state('');
  let physical = $state<number | null>(null);
  /** Resultado ya tirado que no se pudo guardar: se reintenta con el mismo, sin tirar de nuevo. */
  let unsaved = $state<number | null>(null);
  let dying = $derived(character.currentHp === 0 && character.rules.lifeState === 'unconscious');
  let dc = $derived(character.rules.concentrationSaveDC);
  let bonus = $derived(saveTotal(character, 'constitution'));
  let penalty = $derived(-2 * character.rules.exhaustion);
  let turnKey = $derived(`dnd-salvacion-${fighterId}`);
  let rolledRound = $state(0);
  $effect(() => {
    try { rolledRound = Number(sessionStorage.getItem(turnKey)) || 0; } catch {}
  });
  let rolled = $derived(round > 0 && rolledRound === round);
  let validPhysical = $derived(Number.isInteger(physical) && physical! >= 1 && physical! <= 20);

  async function save(action: Parameters<typeof api.resolveOwnSave>[1]): Promise<boolean> {
    if (busy) return false;
    busy = true;
    error = '';
    try {
      await api.resolveOwnSave(character.id, action);
      return true;
    } catch (cause) {
      error = errorText(cause, m.combat.saveFailed);
      return false;
    } finally {
      busy = false;
    }
  }
  async function deathSave(natural: number) {
    unsaved = natural;
    if (!(await save({ type: 'deathSave', roll: natural }))) return;
    unsaved = null;
    physical = null;
    rolledRound = round;
    try { sessionStorage.setItem(turnKey, String(round)); } catch {}
  }
  function rollDeath() {
    const result = unsaved ?? roll(d20(penalty), { kind: 'deathSave', key: '' }, { author: character.name })?.natural;
    if (result) deathSave(result);
  }
  function rollConcentration() {
    const result = roll(d20(bonus), { kind: 'concentration', key: String(dc ?? 0) }, { author: character.name });
    if (result && dc !== null) save({ type: 'concentrationResult', success: result.total >= dc });
  }
</script>

{#snippet marks(label: string, count: number, tone: string)}
  <p class="marks {tone}"><span>{label}</span>{#each [1, 2, 3] as step}<i class:on={count >= step}></i>{/each}<span class="sr-only">{m.combat.own.ofThree(count)}</span></p>
{/snippet}

{#if dying || (dc !== null && character.rules.concentration)}
  <section class="saves" aria-label={m.combat.own.pending}>
    {#if dying}
      <h3>{m.combat.own.deathSaves}</h3>
      <div class="flex flex-wrap items-center gap-x-5 gap-y-1">
        {@render marks(m.combat.own.successes, character.deathSaves.successes, 'good')}
        {@render marks(m.combat.own.failures, character.deathSaves.failures, 'bad')}
      </div>
      {#if readOnly}<p>{m.combat.own.deathReadOnly}</p>
      {:else if rolled && unsaved === null}<p role="status">{m.combat.own.alreadyRolled}</p>
      {:else if !canRollDeath}<p>{m.combat.own.notYet}</p>
      {:else}
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="btn-ink" disabled={busy} onclick={rollDeath}>{unsaved === null ? m.combat.own.roll : m.combat.own.keep(unsaved)}</button>
          <form class="flex items-center gap-2" onsubmit={(event) => { event.preventDefault(); if (validPhysical) deathSave(physical!); }}>
            <label class="flex items-center gap-2">{m.combat.own.typeD20} <input type="number" inputmode="numeric" min="1" max="20" class="field-ink w-20 text-center" bind:value={physical} /></label>
            {#if validPhysical}<button class="btn-ink" disabled={busy}>{m.combat.own.use}</button>{/if}
          </form>
        </div>
      {/if}
    {/if}
    {#if dc !== null && character.rules.concentration}
      <h3>{m.combat.own.concentration(catalogName('spells', character.rules.concentration), dc)}</h3>
      {#if readOnly}<p>{m.combat.own.concentrationReadOnly}</p>
      {:else}
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="btn-ink" disabled={busy} onclick={rollConcentration}>{m.combat.own.rollWith(formatModifier(bonus))}</button>
          <div class="flex flex-wrap items-center gap-2">
            <span>{m.combat.own.withYourDie}</span>
            <button type="button" class="btn-quiet" disabled={busy} onclick={() => save({ type: 'concentrationResult', success: true })}>{m.combat.own.succeeded}</button>
            <button type="button" class="btn-quiet" disabled={busy} onclick={() => save({ type: 'concentrationResult', success: false })}>{m.combat.own.failed}</button>
          </div>
        </div>
      {/if}
    {/if}
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
  </section>
{/if}

<style>
  .saves { display: grid; gap: 0.625rem; margin-bottom: 0.75rem; padding: 0.875rem; border: 2px solid var(--hurt); border-radius: 0.75rem; background: var(--parchment-light); color: var(--ink); }
  h3 { font-family: inherit; font-size: 1.125rem; font-weight: 700; line-height: 1.3; }
  .marks { display: flex; align-items: center; gap: 0.375rem; }
  .marks i { width: 1rem; height: 1rem; border: 2px solid currentColor; border-radius: 50%; }
  .marks i.on { background: currentColor; }
  .good { color: var(--heal); }
  .bad { color: var(--hurt); }
</style>
