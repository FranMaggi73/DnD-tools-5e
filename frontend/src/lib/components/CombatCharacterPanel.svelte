<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
  import Rich from '$lib/i18n/Rich.svelte';
  import type { Character } from '$lib/types';
  import type { PublicCombatant } from '$lib/rules/tablePlay';
  import { api } from '$lib/api/api';
  import type { HealthAction } from '$lib/rules/2024';
  import ResourcePanel from './ResourcePanel.svelte';
  import Icon from './Icon.svelte';
  import FormBanner from './FormBanner.svelte';
  import { armorOf } from '$lib/rules/forms';
  import LifeBar from './LifeBar.svelte';
  import StateChips from './StateChips.svelte';
  import OwnSaves from './OwnSaves.svelte';
  import { userStore } from '$lib/stores/authStore';
  import HealthControls from './HealthControls.svelte';
  import HitDiceFields from './HitDiceFields.svelte';
  import { availableDice, usesSpells } from '$lib/rules/classes';
  import CharacterSpells from './CharacterSpells.svelte';
  import CharacterAttacks from './CharacterAttacks.svelte';
  import CharacterRolls from './CharacterRolls.svelte';
  import QuickActions from './QuickActions.svelte';
  import Tabs from './Tabs.svelte';
  import { dice as diceTray } from '$lib/stores/dice.svelte';
  interface Props {
    character: Character;
    fighter?: (Pick<PublicCombatant, 'id'> & Partial<Pick<PublicCombatant, 'armorClass'>> & { name?: string }) | null;
    currentId?: string;
    round?: number;
  }

  let { character, fighter = null, currentId = '', round = 0 }: Props = $props();
  let busy = $state(false);
  let error = $state('');
  let dice = $state<Record<number, number>>({});
  const panel = $props.id();
  type Tab = 'attacks' | 'spells' | 'rolls' | 'resources';
  let tabs = $derived([
    ...(diceTray.campaignId ? [{ id: 'attacks', label: m.characters.attacks.title }] : []),
    ...(usesSpells(character) ? [{ id: 'spells', label: m.characters.spells.title }] : []),
    ...(diceTray.campaignId ? [{ id: 'rolls', label: m.characters.combat.roll }] : []),
    { id: 'resources', label: m.activity.counters.title }
  ] as { id: Tab; label: string }[]);
  let chosen = $state<Tab | ''>('');
  // Se abre en lo que las acciones rápidas no tienen: los conjuros, las tiradas o, con una forma puesta, sus ataques.
  let first = $derived<Tab>(character.build?.form ? 'attacks' : usesSpells(character) ? 'spells' : 'rolls');
  let tab = $derived([chosen, first, 'resources' as const].find((id): id is Tab => tabs.some((entry) => entry.id === id))!);
  async function health(action: HealthAction) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await api.applyCharacterHealth(character.id, action);
    } catch (cause) {
      error = errorText(cause, m.characters.saveFailed);
    } finally {
      busy = false;
    }
  }
  async function endConcentration() {
    if (busy || !confirm(m.characters.combat.confirmEnd(catalogName('spells', character.rules.concentration)))) return;
    busy = true;
    error = '';
    try {
      await api.endConcentration(character.id);
    } catch (cause) {
      error = errorText(cause, m.characters.saveFailed);
    } finally {
      busy = false;
    }
  }
  async function rest(kind: 'short' | 'long') {
    if (busy) return;
    if (!confirm(kind === 'short' ? m.characters.combat.confirmShortRest : m.characters.combat.confirmLongRest)) return;
    busy = true;
    error = '';
    try {
      await api.restCharacter(character.id, kind, kind === 'short' ? availableDice(character, dice) : 0);
    } catch (cause) {
      error = errorText(cause, m.characters.combat.restFailed);
    } finally {
      busy = false;
    }
  }
</script>

{#snippet plain(text: string)}{text}{/snippet}

<section class="space-y-4">
  {#if fighter?.id === currentId}<p class="flex items-center gap-2 rounded-lg bg-[#daa520] px-3 py-2 font-bold text-ink"><Icon name="swords" />{m.characters.combat.yourTurn}</p>{/if}
  <FormBanner {character} canChange />
  <div class="layout">
    <!-- Lo que se mira o se toca en cada turno, siempre a la vista. -->
    <div class="space-y-3">
      <div class="figures">
        <div class="col-span-2">
          <small>{m.characters.hp}</small><strong><Rich parts={m.characters.hpOf(character.currentHp, character.maxHp)} mark={plain} />{#if character.temporaryHp}{' '}<span class="text-hero">+{character.temporaryHp}</span>{/if}</strong>
          <LifeBar current={character.currentHp} max={character.maxHp} />
        </div>
        <div><small>{m.characters.armorClass}</small><strong>{fighter?.armorClass || armorOf(character)}</strong></div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <StateChips conditions={character.conditions} rules={character.rules} empty={m.characters.combat.noConditions} />
        {#if character.rules.concentration && character.rules.concentrationSaveDC === null}<button type="button" class="btn-quiet" disabled={busy} onclick={endConcentration}>{m.characters.combat.endConcentration}</button>{/if}
      </div>
      {#if fighter}<OwnSaves {character} fighterId={fighter.id} {round} readOnly={character.userId !== $userStore?.uid} canRollDeath={fighter.id === currentId || !fighter.name} />{/if}
      {#if error}<p role="alert" class="notice">{error}</p>{/if}
      <QuickActions {character} />
      {#if !fighter}
        <details class="fold">
          <summary>{m.characters.state.health}</summary>
          <HealthControls target={character} {busy} onHealth={health} />
        </details>
      {/if}
    </div>

    <div class="min-w-0">
      <Tabs {tabs} selected={tab} label={m.characters.parts} {panel} onSelect={(id) => (chosen = id)} class="parts" />
      <div class="mt-4" id={panel} role="tabpanel" aria-labelledby={`${panel}-tab`}>
        {#if tab === 'attacks'}<CharacterAttacks {character} />
        {:else if tab === 'spells'}<CharacterSpells {character} canCast readyOnly />
        {:else if tab === 'rolls'}<CharacterRolls {character} />
        {:else}
          <ResourcePanel {character} />
          <details class="fold">
            <summary>{m.characters.state.rests}</summary>
            <div class="space-y-3">
              <p class="text-ink-soft">{m.characters.combat.restHint}</p>
              <HitDiceFields {character} bind:dice />
              <div class="flex gap-2">
                <button type="button" class="btn flex-1" disabled={busy || !!fighter} onclick={() => rest('short')}>{m.characters.state.shortRest}</button>
                <button type="button" class="btn flex-1" disabled={busy || !!fighter} onclick={() => rest('long')}>{m.characters.state.longRest}</button>
              </div>
            </div>
          </details>
        {/if}
      </div>
    </div>
  </div>
  {#if fighter}<p class="text-ink-soft">{m.characters.combat.dmHandles}</p>{/if}
</section>

<style>
  .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.25rem 2rem; }
  @media (min-width: 768px) { .layout { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } }
  /* Cuatro pestañas de texto en el ancho de un celular. */
  .layout :global(.parts) { gap: 0.125rem; }
  .layout :global(.parts > button) { flex: 1 1 auto; padding-inline: 0.25rem; }
</style>
