<script lang="ts">
  import { m } from '$lib/i18n';
  import { catalogName } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
  import Rich from '$lib/i18n/Rich.svelte';
  import type { Character } from '$lib/types';
  import type { PublicCombatant } from '$lib/rules/tablePlay';
  import { normalizeBuild } from '$lib/rules/characterBuilder';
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
  import { availableDice } from '$lib/rules/classes';
  import CharacterSpellbook from './CharacterSpellbook.svelte';
  import CharacterAttacks from './CharacterAttacks.svelte';
  import CharacterRolls from './CharacterRolls.svelte';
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
  let build = $derived(normalizeBuild(character.build));
  let preparedBuild = $derived({ ...build, spells: build.spells.filter((s) => s.prepared || s.level === 0) });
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
  {#if !fighter}
    <details class="fold">
      <summary>{m.characters.state.health}</summary>
      <HealthControls target={character} {busy} onHealth={health} />
    </details>
  {:else}<p class="text-ink-soft">{m.characters.combat.dmHandles}</p>{/if}

  <div class="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-2">
    {#if diceTray.campaignId}
      <div>
        <CharacterAttacks {character} />
        <h3 class="group-title mt-4">{m.characters.combat.roll}</h3>
        <CharacterRolls {character} />
      </div>
    {/if}
    <div>
      <ResourcePanel {character} />
      <details class="fold">
        <summary>{m.characters.combat.prepared(preparedBuild.spells.length)}</summary>
        <CharacterSpellbook build={preparedBuild} level={character.level} abilityScores={character.abilityScores} editable={false} caster={character} />
      </details>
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
    </div>
  </div>
</section>
