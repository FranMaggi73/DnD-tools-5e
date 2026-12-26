<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName, fighterName } from '$lib/api/catalogText';
  import { flushSync } from 'svelte';
  import type { Combatant } from '$lib/types';
  import { conditionLabel, type DamageType, type HealthAction } from '$lib/rules/2024';
  import { DAMAGE_LABELS } from '$lib/utils/weaponForm';
  import FighterRow from './FighterRow.svelte';
  import Icon from './Icon.svelte';
  import StatusChip from './StatusChip.svelte';

  interface Props {
    combatant: Combatant;
    /** La bestia en la que está transformado. */
    form?: string;
    isCurrentTurn?: boolean;
    /** Al costado del mapa. */
    narrow?: boolean;
    busy?: boolean;
    onHealth?: (combatant: Combatant, action: HealthAction) => Promise<boolean>;
    onInitiative?: (combatant: Combatant, initiative: number) => void;
    onUpdateHP?: (combatant: Combatant) => void;
    onAddCondition?: (combatant: Combatant) => void;
    onViewSheet?: (combatant: Combatant) => void;
    onVisibility?: (combatant: Combatant) => void;
    onRemove?: (combatant: Combatant) => void;
    /** Marca la reacción o gasta una acción legendaria. */
    onSpend?: (combatant: Combatant, change: { reactionUsed?: boolean; legendaryUsed?: number }) => void;
  }

  let { combatant, form = '', isCurrentTurn = false, narrow = false, busy = false, onHealth, onInitiative, onUpdateHP, onAddCondition, onViewSheet, onVisibility, onRemove, onSpend }: Props = $props();

  let amount = $state<number | null>(null);
  let name = $derived(fighterName(combatant));
  let editingInitiative = $state(false);
  let initiative = $state<number | null>(0);
  let menuOpen = $state(false);
  // En el celular, tocar la vida abre el daño y la curación; en escritorio están siempre a la vista.
  let healthOpen = $state(false);
  let amountInput = $state<HTMLInputElement>();
  let menuElement = $state<HTMLDetailsElement>();
  let menuUp = $state(false);
  let rules = $derived(combatant.rules);
  let spell = $derived(catalogName('spells', rules.concentration));
  let isDead = $derived(rules.lifeState === 'dead');
  let validAmount = $derived(Number.isInteger(amount) && amount! > 0 && amount! <= 9999);
  let validInitiative = $derived(Number.isInteger(initiative) && Math.abs(initiative!) <= 100);
  let creature = $derived(combatant.type === 'creature');
  // En una criatura lo habitual es reservar los números: se avisa lo contrario.
  let exposed = $derived(creature && !combatant.allyId && !combatant.hidden && !combatant.hideStats);
  // El daño rápido va sin tipo: el aviso recuerda que hay algo que mirar antes de aplicarlo.
  const names = (types: DamageType[]) => types.map((type) => DAMAGE_LABELS[type]).join(m.combat.separator);
  let defenses = $derived(
    !creature || isDead ? [] : ([['immune', rules.immunities], ['resists', rules.resistances], ['vulnerable', rules.vulnerabilities]] as const)
      .filter(([, types]) => types.length).map(([kind, types]) => m.combat.card[kind](names(types)))
  );
  let legendary = $derived(isDead ? 0 : combatant.legendaryMax || 0);
  let legendaryLeft = $derived(Math.max(0, legendary - (combatant.legendaryUsed || 0)));
  let reactionUsed = $derived(!isDead && !!combatant.reactionUsed);
  let deathSaves = $derived(rules.lifeState === 'unconscious' && !creature ? combatant.deathSaves : null);
  let hasChips = $derived(
    !!form ||
    defenses.length > 0 || legendary > 0 || reactionUsed ||
    combatant.conditions.length > 0 || rules.lifeState !== 'alive' || !!rules.exhaustion || !!rules.concentration ||
    rules.concentrationSaveDC !== null || rules.heroicInspiration || combatant.hidden || exposed || (!creature && combatant.hideStats) || !!combatant.notes
  );

  async function apply(type: 'damage' | 'heal') {
    if (!validAmount || busy) return;
    // Solo se limpia si se guardó: ante un error, el número queda para reintentar.
    if (await onHealth?.(combatant, { type, amount: amount! })) {
      amount = null;
      healthOpen = false;
    }
  }
  function toggleHealth() {
    // Se dibuja en el acto para que el foco sea parte del toque: así el celular abre el teclado.
    flushSync(() => (healthOpen = !healthOpen));
    amountInput?.focus();
  }
  function openInitiative() {
    initiative = combatant.initiative;
    flushSync(() => (editingInitiative = true));
  }
  function focusAmount(input: HTMLInputElement) {
    input.focus();
    input.select();
  }
  // Con pantalla ancha, el menú abre hacia arriba cuando abajo no entra. En el celular sale desde el borde inferior.
  function placeMenu(event: MouseEvent & { currentTarget: HTMLElement }) {
    menuUp = event.currentTarget.getBoundingClientRect().bottom + 300 > innerHeight - (innerWidth < 1024 ? 64 : 0);
  }
  function saveInitiative(event: SubmitEvent) {
    event.preventDefault();
    if (!validInitiative) return;
    editingInitiative = false;
    if (initiative !== combatant.initiative) onInitiative?.(combatant, initiative!);
  }
  function choose(action?: (combatant: Combatant) => void) {
    menuOpen = false;
    action?.(combatant);
  }
</script>

<svelte:window
  onclick={(event) => { if (menuOpen && !menuElement?.contains(event.target as Node)) menuOpen = false; }}
  onkeydown={(event) => { if (event.key === 'Escape') menuOpen = false; }}
/>

{#snippet initiativeForm()}
  <form class="flex items-center gap-1.5 mt-1" onsubmit={saveInitiative}>
    <input type="number" min="-100" max="100" class="field-ink w-20 text-center" aria-label={m.combat.card.initiativeOf(name)} bind:value={initiative} {@attach focusAmount} />
    <button class="btn-ink" disabled={!validInitiative}>{m.combat.save}</button>
    <button type="button" class="btn-icon" aria-label={m.common.cancel} onclick={() => (editingInitiative = false)}><Icon name="close" /></button>
  </form>
{/snippet}

{#snippet chips()}
  {#if form}<StatusChip label={form} icon="moon" title={m.combat.card.form(form)} />{/if}
  {#if rules.lifeState !== 'alive'}<StatusChip label={m.rules.lifeState[rules.lifeState]} icon="skull" tone={rules.lifeState === 'stable' ? 'plain' : 'severe'} />{/if}
  {#if deathSaves}<StatusChip label={m.combat.card.deathSaves(deathSaves.successes, deathSaves.failures)} />{/if}
  {#if rules.concentrationSaveDC !== null}<StatusChip label={m.combat.card.concentrationSave(rules.concentrationSaveDC)} icon="focus" tone="severe" />
  {:else if rules.concentration}<StatusChip label={spell} icon="focus" title={m.rules.chips.concentration(spell)} />{/if}
  {#each combatant.conditions as condition}<StatusChip label={conditionLabel(condition)} />{/each}
  {#if rules.exhaustion}<StatusChip label={m.rules.chips.exhaustion(rules.exhaustion, 2 * rules.exhaustion)} />{/if}
  {#if rules.heroicInspiration}<StatusChip label={m.rules.chips.inspiration} icon="spark" title={m.rules.chips.inspirationReady} />{/if}
  {#if legendary}<button type="button" class="spend" disabled={busy || !legendaryLeft} aria-label={m.combat.card.spendLegendary(name, legendaryLeft, legendary)} title={m.combat.card.legendaryHint} onclick={() => onSpend?.(combatant, { legendaryUsed: (combatant.legendaryUsed || 0) + 1 })}>{m.combat.card.legendary(legendaryLeft, legendary)}</button>{/if}
  {#if reactionUsed}<button type="button" class="spend used" disabled={busy} aria-label={m.combat.card.returnReaction(name)} title={m.combat.card.reactionHint} onclick={() => onSpend?.(combatant, { reactionUsed: false })}>{m.combat.card.reactionUsed}</button>{/if}
  {#each defenses as defense}<StatusChip label={defense} icon="shield" title={m.combat.card.defenseHint} />{/each}
  {#if combatant.hidden}<StatusChip label={m.combat.card.hidden} icon="hidden" />{:else if exposed}<StatusChip label={m.combat.card.exposed} icon="eye" />{:else if !creature && combatant.hideStats}<StatusChip label={m.combat.card.reserved} icon="hidden" />{/if}
  {#if combatant.notes}<StatusChip label={combatant.notes.length> 40 ? `${combatant.notes.slice(0, 40)}…` : combatant.notes} icon="quill" title={combatant.notes} />{/if}
{/snippet}

{#snippet actions()}
  <!-- Una sola pieza: la cantidad en el medio y a cada lado lo que se hace con ella. -->
    <div class="health" role="group" aria-label={m.combat.card.changeHp(name)}>
      <button type="button" class="hurt" disabled={!validAmount || busy} onclick={() => apply('damage')}>{m.combat.damage}</button>
      <input
        type="number"
        inputmode="numeric"
        min="1"
        max="9999"
        placeholder="0"
        class="quick-amount"
        aria-label={m.combat.card.amountFor(name)}
        bind:this={amountInput}
        bind:value={amount}
        onkeydown={(event) => { if (event.key === 'Enter') apply('damage'); }}
      />
      <button type="button" class="heal" disabled={!validAmount || busy} onclick={() => apply('heal')}>{m.combat.heal}</button>
    </div>
{/snippet}

{#snippet menu()}
  <details class="options" bind:open={menuOpen} bind:this={menuElement}>
    <summary class="btn-icon" aria-label={m.combat.card.optionsOf(name)} onclick={placeMenu}><Icon name="dots" /></summary>
    <ul class:up={menuUp}>
      <li class="options-name" aria-hidden="true">{name}</li>
      {#if !isCurrentTurn}
        <li><button type="button" onclick={() => choose(onViewSheet)}><Icon name="sheet" />{m.combat.row.openSheet}</button></li>
        <li><button type="button" onclick={() => choose(onAddCondition)}><Icon name="spark" />{m.combat.conditions}</button></li>
        <li><button type="button" onclick={() => choose(onUpdateHP)}><Icon name="heart" />{m.combat.hpAndStatus}</button></li>
      {/if}
      {#if !isDead}<li><button type="button" onclick={() => choose(() => onSpend?.(combatant, { reactionUsed: !reactionUsed }))}><Icon name="swords" />{reactionUsed ? m.combat.card.giveReaction : m.combat.card.useReaction}</button></li>{/if}
      <li><button type="button" onclick={() => choose(openInitiative)}><Icon name="hourglass" />{m.combat.card.changeInitiative}</button></li>
      <li><button type="button" onclick={() => choose(onVisibility)}><Icon name="eye" />{m.combat.card.settings}</button></li>
      <li class="danger"><button type="button" onclick={() => choose(onRemove)}><Icon name="trash" />{m.combat.card.remove}</button></li>
    </ul>
  </details>
{/snippet}

<!-- En su turno quedan a mano las opciones que en el resto viven en el menú. -->
{#snippet extra()}
  <div class="turn-options">
    <button type="button" class="btn-quiet" aria-label={m.combat.card.sheetOf(name)} onclick={() => onViewSheet?.(combatant)}><Icon name="sheet" />{m.combat.card.sheet}</button>
    <button type="button" class="btn-quiet" aria-label={m.combat.card.conditionsOf(name)} onclick={() => onAddCondition?.(combatant)}><Icon name="spark" />{m.combat.conditions}</button>
    <button type="button" class="btn-quiet" aria-label={m.combat.card.statusOf(name)} onclick={() => onUpdateHP?.(combatant)}><Icon name="heart" />{m.combat.hpAndStatus}</button>
  </div>
{/snippet}

<FighterRow
  id={combatant.id}
  {name}
  hero={!combatant.isNpc || !!combatant.allyId}
  ally={combatant.allyName}
  current={isCurrentTurn}
  {narrow}
  initiative={combatant.initiative}
  armorClass={combatant.armorClass}
  currentHp={combatant.currentHp}
  maxHp={combatant.maxHp}
  temporaryHp={combatant.temporaryHp}
  down={combatant.currentHp <= 0}
  dead={isDead}
  hidden={combatant.hidden}
  onOpen={() => onViewSheet?.(combatant)}
  onLife={isDead ? undefined : toggleHealth}
  lifeOpen={healthOpen}
  meta={editingInitiative ? initiativeForm : undefined}
  chips={hasChips ? chips : undefined}
  extra={isCurrentTurn ? extra : undefined}
  actions={isDead ? undefined : actions}
  {menu}
/>

<style>
  .health { display: grid; grid-template-columns: 1fr 4rem 1fr; border: 1px solid var(--rule-strong); border-radius: 0.5rem; background: var(--parchment-light); overflow: hidden; }
  .health:focus-within { border-color: var(--ink); box-shadow: 0 0 0 1px var(--ink); }
  .health button { min-height: 2.75rem; padding-inline: 0.75rem; font-weight: 700; transition: background-color 0.15s, color 0.15s; }
  .health .hurt { color: var(--hurt); }
  .health .heal { color: var(--heal); }
  .health .hurt:not(:disabled) { background: var(--hurt); color: #fff; }
  .health .heal:not(:disabled) { background: var(--heal); color: #fff; }
  .health button:focus-visible { outline: 2px solid var(--gold); outline-offset: -3px; }
  .quick-amount { width: 100%; min-width: 0; border-inline: 1px solid var(--rule); background: transparent; color: var(--ink); font-size: 1.125rem; font-weight: 700; text-align: center; outline: none; appearance: textfield; }
  .quick-amount::placeholder { color: var(--ink-soft); font-weight: 400; }
  .quick-amount::-webkit-inner-spin-button { appearance: none; margin: 0; }
  @media (min-width: 768px) { .health button { min-height: 2.5rem; } }

  .spend { min-height: 1.75rem; padding: 0.1rem 0.7rem; border: 1px solid var(--ink); border-radius: 999px; background: var(--ink); color: #fff; font-size: 0.875rem; font-weight: 700; }
  .spend:disabled, .spend.used { background: var(--parchment-light); color: var(--ink); font-weight: 400; }
  .spend:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
  @media (max-width: 1023px) { .spend { min-height: 2.75rem; padding-inline: 1rem; } }

  .turn-options { display: flex; gap: 0.5rem; }
  @media (max-width: 479px) {
    .turn-options button { flex: 1 1 auto; padding-inline: 0.5rem; }
    .turn-options :global(.icon) { display: none; }
  }

  .options { position: relative; }
  .options-name { padding: 0.375rem 0.625rem; font-size: 1.25rem; font-weight: 700; }
  .options summary { list-style: none; cursor: pointer; }
  .options summary::-webkit-details-marker { display: none; }
  .options ul {
    position: fixed;
    inset: auto 0.75rem calc(var(--campaign-nav, 0px) + 0.75rem);
    z-index: 46;
    padding: 0.375rem;
    border: 1px solid var(--rule-strong);
    border-radius: 0.625rem;
    background: var(--parchment-light);
    box-shadow: 0 12px 28px rgba(44, 24, 16, 0.35);
  }
  /* Oscurece el resto y, al tocarlo, cierra el menú: es parte del propio botón. */
  .options[open] summary::before { content: ''; position: fixed; inset: 0; z-index: 45; background: rgba(0, 0, 0, 0.55); }
  @media (min-width: 768px) {
    .options-name { display: none; }
    .options ul { position: absolute; inset: calc(100% + 0.25rem) 0 auto auto; z-index: 20; width: 15rem; }
    .options ul.up { inset: auto 0 calc(100% + 0.25rem) auto; }
    .options[open] summary::before { display: none; }
  }
  .options li button { display: flex; align-items: center; gap: 0.625rem; width: 100%; min-height: 2.75rem; padding: 0.375rem 0.625rem; border-radius: 0.375rem; text-align: left; }
  .options li button:hover { background: rgba(44, 24, 16, 0.09); }
  .options li button:focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; }
  .options .danger { margin-top: 0.25rem; padding-top: 0.25rem; border-top: 1px solid var(--rule); color: var(--hurt); }
</style>
