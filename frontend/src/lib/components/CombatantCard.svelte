<script lang="ts">
  import type { Combatant } from '$lib/types';
  import type { HealthAction } from '$lib/rules/2024';
  import { hpBarClass } from '$lib/utils/health';
  import ConditionBadge from './ConditionBadge.svelte';

  interface Props {
    combatant: Combatant;
    isCurrentTurn?: boolean;
    busy?: boolean;
    onHealth?: (combatant: Combatant, action: HealthAction) => Promise<boolean>;
    onInitiative?: (combatant: Combatant, initiative: number) => void;
    onUpdateHP?: (combatant: Combatant) => void;
    onAddCondition?: (combatant: Combatant) => void;
    onViewSheet?: (combatant: Combatant) => void;
    onVisibility?: (combatant: Combatant) => void;
    onRemove?: (combatant: Combatant) => void;
  }

  let { combatant, isCurrentTurn = false, busy = false, onHealth, onInitiative, onUpdateHP, onAddCondition, onViewSheet, onVisibility, onRemove }: Props = $props();

  const lifeLabels = { alive: 'Vivo', unconscious: 'Inconsciente', stable: 'Estable', dead: 'Muerto' };
  let amount = $state<number | null>(null);
  let editingInitiative = $state(false);
  let initiative = $state<number | null>(0);
  let rules = $derived(combatant.rules);
  let isDead = $derived(rules.lifeState === 'dead');
  let validAmount = $derived(Number.isInteger(amount) && amount! > 0 && amount! <= 9999);
  let validInitiative = $derived(Number.isInteger(initiative) && Math.abs(initiative!) <= 100);

  async function apply(type: 'damage' | 'heal') {
    if (!validAmount || busy) return;
    // Solo se limpia si se guardó: ante un error, el número queda para reintentar.
    if (await onHealth?.(combatant, { type, amount: amount! })) amount = null;
  }
  function openInitiative(event: MouseEvent) {
    closeMenu(event);
    initiative = combatant.initiative;
    editingInitiative = true;
  }
  function saveInitiative(event: SubmitEvent) {
    event.preventDefault();
    if (!validInitiative) return;
    editingInitiative = false;
    if (initiative !== combatant.initiative) onInitiative?.(combatant, initiative!);
  }
  function closeMenu(event: MouseEvent) {
    (event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open');
  }
  function selectMenu(event: MouseEvent, action?: (combatant: Combatant) => void) {
    closeMenu(event);
    action?.(combatant);
  }
</script>

<article
  id={`combatant-${combatant.id}`}
  class="card-parchment combatant-card text-neutral p-3 space-y-2 {isCurrentTurn ? 'is-current' : ''} {isDead ? 'is-dead' : ''}"
  aria-label={combatant.name}
  aria-current={isCurrentTurn ? 'true' : undefined}
>
  <header class="flex items-start gap-2">
    <span class="text-2xl leading-none pt-0.5" aria-hidden="true">{isDead ? '💀' : combatant.isNpc ? '👹' : '🧙‍♂️'}</span>
    <div class="flex-1 min-w-0">
      <h3 class="font-medieval text-lg font-bold leading-tight break-words">{combatant.name}</h3>
      {#if editingInitiative}
        <form class="flex items-center gap-1 mt-1" onsubmit={saveInitiative}>
          <!-- svelte-ignore a11y_autofocus -->
          <input type="number" min="-100" max="100" class="input input-bordered input-sm w-20 bg-[#2d241c] text-base-content" aria-label={`Iniciativa de ${combatant.name}`} bind:value={initiative} autofocus />
          <button class="btn btn-sm" disabled={!validInitiative}>Guardar</button>
          <button type="button" class="btn btn-sm btn-ghost" aria-label="Cancelar" onclick={() => (editingInitiative = false)}>✕</button>
        </form>
      {:else}
        <p class="text-sm">Iniciativa <strong>{combatant.initiative}</strong> · CA <strong>{combatant.armorClass}</strong></p>
      {/if}
    </div>
    <details class="dropdown dropdown-end shrink-0">
      <summary class="btn btn-ghost btn-sm btn-circle list-none" aria-label={`Opciones de ${combatant.name}`}>
        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
        </svg>
      </summary>
      <ul class="dropdown-content z-20 menu p-2 shadow bg-neutral rounded-box w-56 border-2 border-secondary text-sm">
        <li><button type="button" onclick={openInitiative} class="text-secondary">🎲 Cambiar iniciativa</button></li>
        <li><button type="button" onclick={(event) => selectMenu(event, onVisibility)} class="text-secondary">👁️ Visibilidad y notas</button></li>
        <li><button type="button" onclick={(event) => selectMenu(event, onRemove)} class="text-red-300">🗑️ Sacar del combate</button></li>
      </ul>
    </details>
  </header>

  <div>
    <div class="flex justify-between items-baseline text-sm mb-1">
      <span>Vida</span>
      <span><strong class="text-base">{combatant.currentHp}/{combatant.maxHp}</strong>{#if combatant.temporaryHp}<span class="font-semibold text-[#1f4e79]"> +{combatant.temporaryHp} temp.</span>{/if}</span>
    </div>
    <progress class="progress {hpBarClass(combatant.currentHp, combatant.maxHp)} w-full h-2.5 block" aria-label={`Vida de ${combatant.name}`} value={combatant.currentHp} max={combatant.maxHp}></progress>
  </div>

  {#if combatant.conditions.length || rules.lifeState !== 'alive' || rules.exhaustion || rules.concentration || rules.concentrationSaveDC !== null || rules.heroicInspiration || combatant.hidden || combatant.hideStats || combatant.notes}
    <div class="flex flex-wrap items-center gap-1 text-xs" aria-live="polite">
      {#if rules.lifeState !== 'alive'}<span class="badge badge-error h-auto py-1">{lifeLabels[rules.lifeState]}</span>{/if}
      {#each combatant.conditions as condition}<ConditionBadge {condition} />{/each}
      {#if rules.concentrationSaveDC !== null}<span class="badge badge-warning h-auto py-1">Concentración: salvación CD {rules.concentrationSaveDC}</span>
      {:else if rules.concentration}<span class="badge badge-outline h-auto py-1" title={`Concentración: ${rules.concentration}`}>🔮 {rules.concentration}</span>{/if}
      {#if rules.heroicInspiration}<span class="badge badge-outline h-auto py-1" title="Inspiración heroica disponible">✨ Inspiración</span>{/if}
      {#if rules.exhaustion}<span class="badge badge-warning h-auto py-1">Agotamiento {rules.exhaustion} · d20 −{2 * rules.exhaustion}</span>{/if}
      {#if combatant.hidden}<span class="badge badge-warning h-auto py-1">Oculto</span>{/if}
      {#if combatant.hideStats}<span class="badge badge-outline h-auto py-1">Estadísticas reservadas</span>{/if}
      {#if combatant.notes}<span class="badge badge-outline h-auto py-1" title={combatant.notes}>📝 Notas DM</span>{/if}
    </div>
  {/if}

  {#if !isDead}
    <div class="flex gap-1.5" role="group" aria-label={`Vida de ${combatant.name}`}>
      <input
        type="number"
        inputmode="numeric"
        min="1"
        max="9999"
        placeholder="0"
        class="input input-bordered input-sm w-16 sm:w-16 px-2 text-center bg-[#2d241c] text-base-content quick-amount"
        aria-label={`Cantidad para ${combatant.name}`}
        bind:value={amount}
        onkeydown={(event) => { if (event.key === 'Enter') apply('damage'); }}
      />
      <button type="button" class="btn btn-sm btn-error flex-1" disabled={!validAmount || busy} onclick={() => apply('damage')}>Daño</button>
      <button type="button" class="btn btn-sm btn-success text-white flex-1" disabled={!validAmount || busy} onclick={() => apply('heal')}>Curar</button>
    </div>
  {/if}

  <div class="grid grid-cols-3 gap-1.5">
    <button type="button" class="btn btn-sm btn-outline px-1" aria-label={`Ver ficha de ${combatant.name}`} onclick={() => onViewSheet?.(combatant)}>Ficha</button>
    <button type="button" class="btn btn-sm btn-outline px-1" aria-label={`Condiciones de ${combatant.name}`} onclick={() => onAddCondition?.(combatant)}>Condición</button>
    <button type="button" class="btn btn-sm btn-outline px-1" aria-label={`Más opciones de vida de ${combatant.name}`} onclick={() => onUpdateHP?.(combatant)}>Más vida…</button>
  </div>
</article>

<style>
  /* Deja lugar para el encabezado y la barra de turno al desplazarse hasta la tarjeta. */
  .combatant-card { scroll-margin-top: 11rem; }
  .is-current { box-shadow: 0 0 0 4px #daa520; }
  .is-dead { opacity: 0.65; }
  .quick-amount { flex: 0 0 4rem; width: 4rem; }
</style>
