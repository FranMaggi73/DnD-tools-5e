<script lang="ts">
  import type { Combatant } from '$lib/types';
  import { CONDITION_NAMES, CONDITION_INFO, type ConditionName } from '$lib/rules/2024';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';
  type ConditionInput = { condition: ConditionName; source: string; rounds: number | null; expires: 'start' | 'end' };
  interface Props {
    isOpen?: boolean;
    combatant?: Combatant | null;
    isDM?: boolean;
    busy?: boolean;
    error?: string;
    onAdd?: (condition: ConditionInput) => void;
    onRemove?: (condition: string) => void;
    onClose?: () => void;
  }

  let {
    isOpen = false,
    combatant = null,
    isDM = false,
    busy = false,
    error = '',
    onAdd,
    onRemove,
    onClose
  }: Props = $props();
  let searchQuery = $state('');
  let source = $state('');
  let rounds = $state(0);
  let expires = $state<'start' | 'end'>('end');
  const label = (name: string) => CONDITION_INFO[name as ConditionName]?.label || name;
  const searchable = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let results = $derived(CONDITION_NAMES.filter(name => searchable(`${name} ${label(name)}`).includes(searchable(searchQuery.trim()))));
  let validDuration = $derived(Number.isInteger(rounds) && rounds >= 0 && rounds <= 1000000);
  function close() {
    if (busy) return;
    searchQuery = ''; source = ''; rounds = 0; expires = 'end';
    onClose?.();
  }
  function toggleCondition(condition: ConditionName) {
    if (busy || !combatant) return;
    if (combatant.conditions.includes(condition)) onRemove?.(condition);
    else if (validDuration) onAdd?.({ condition, source, rounds: rounds === 0 ? null : rounds, expires });
  }
</script>

{#if isOpen && combatant}
  <Dialog title={combatant.name} subtitle={`Condiciones. Vida ${combatant.currentHp} de ${combatant.maxHp}, CA ${combatant.armorClass}`} size="lg" tall {busy} onClose={close}>
    {#if error}<p class="notice mb-3" role="alert">{error}</p>{/if}
    <div class="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <section aria-label="Condiciones activas">
        <h3 class="group-title">Activas</h3>
        {#if combatant.conditions.length}
          <ul>
            {#each combatant.conditions as name}
              <li class="flex items-start justify-between gap-2 border-t border-ink/20 py-2">
                <div class="min-w-0 flex-1">
                  <strong>{label(name)}</strong>
                  {#each combatant.rules.effects.filter(effect => effect.condition === name) as effect}
                    <p class="text-ink-soft break-words">{effect.source || 'Sin origen indicado'}, {effect.rounds === null ? 'hasta quitarla' : `${effect.rounds} ${effect.rounds === 1 ? 'turno' : 'turnos'}, al ${effect.expires === 'start' ? 'inicio' : 'final'}`}</p>
                  {/each}
                </div>
                {#if isDM}<button type="button" class="btn-icon -my-1.5" disabled={busy} aria-label={`Quitar ${label(name)}`} onclick={() => onRemove?.(name)}><Icon name="close" /></button>{/if}
              </li>
            {/each}
          </ul>
        {:else}<p class="text-ink-soft">No tiene ninguna.</p>{/if}
      </section>

      {#if isDM}
        <section aria-label="Agregar condiciones">
          <h3 class="group-title">Agregar o quitar</h3>
          <input type="search" bind:value={searchQuery} aria-label="Buscar condición" placeholder="Buscar condición…" class="input w-full" />
          <details class="fold mt-3 border-t-0">
            <summary><span>Origen y duración <span class="font-normal text-ink-soft">({rounds === 0 ? 'hasta quitarla' : `${rounds} ${rounds === 1 ? 'turno' : 'turnos'}`})</span></span></summary>
            <fieldset disabled={busy} class="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label class="field">Origen, solo para vos <input bind:value={source} maxlength="100" class="input" placeholder="Red, veneno, hechizo…" /></label>
              <label class="field">Turnos (0: sin límite) <input type="number" min="0" max="1000000" bind:value={rounds} class="input" /></label>
              <label class="field">Se cuenta al <select bind:value={expires} class="select"><option value="start">Inicio de su turno</option><option value="end">Final de su turno</option></select></label>
            </fieldset>
          </details>
          <ul class="mt-1">
            {#each results as name}
              {const active = $derived(combatant.conditions.includes(name))}
              <li class="border-t border-ink/20">
                <button type="button" class="condition" onclick={() => toggleCondition(name)} aria-pressed={active} disabled={busy || (!active && !validDuration)}>
                  <span class="mark" aria-hidden="true">{#if active}<Icon name="check" />{/if}</span>
                  <span><strong>{label(name)}</strong><span class="block text-ink-soft">{CONDITION_INFO[name].description}</span></span>
                </button>
              </li>
            {:else}<li class="py-3 text-ink-soft">No se encontró «{searchQuery}».</li>{/each}
          </ul>
          <p class="mt-3 text-ink-soft">Las tiradas para terminar un efecto se resuelven en la mesa. El agotamiento está en Vida y estados.</p>
        </section>
      {:else}
        <p class="text-ink-soft">Solo el DM puede cambiar las condiciones.</p>
      {/if}
    </div>
  </Dialog>
{/if}

<style>
  .condition { display: flex; gap: 0.75rem; width: 100%; padding: 0.625rem 0.5rem; text-align: left; line-height: 1.35; transition: background-color 0.15s; }
  .condition:hover:enabled { background: rgba(44, 24, 16, 0.08); }
  .condition:focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; border-radius: 0.375rem; }
  .condition:disabled { opacity: 0.6; }
  .mark { display: grid; flex-shrink: 0; place-items: center; width: 1.375rem; height: 1.375rem; border: 2px solid var(--ink-soft); border-radius: 0.3125rem; background: var(--parchment-light); color: #fff; }
  [aria-pressed='true'] .mark { border-color: var(--ink); background: var(--ink); }
</style>
