<script lang="ts">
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
      error = cause instanceof Error ? cause.message : 'No se pudo guardar.';
    } finally {
      busy = false;
    }
  }
  async function endConcentration() {
    if (busy || !confirm(`¿Terminar ${character.rules.concentration}?`)) return;
    busy = true;
    error = '';
    try {
      await api.endConcentration(character.id);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo guardar.';
    } finally {
      busy = false;
    }
  }
  async function rest(kind: 'short' | 'long') {
    if (busy) return;
    if (!confirm(`¿Completar un descanso ${kind === 'short' ? 'corto' : 'largo'} y recuperar los recursos configurados?`)) return;
    busy = true;
    error = '';
    try {
      await api.restCharacter(character.id, kind, kind === 'short' ? availableDice(character, dice) : 0);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'No se pudo descansar.';
    } finally {
      busy = false;
    }
  }
</script>

<section class="space-y-4">
  {#if fighter?.id === currentId}<p class="flex items-center gap-2 rounded-lg bg-[#daa520] px-3 py-2 font-bold text-ink"><Icon name="swords" />¡Es tu turno!</p>{/if}
  <FormBanner {character} canChange />
  <div class="figures">
    <div class="col-span-2">
      <small>Vida</small><strong>{character.currentHp} de {character.maxHp}{#if character.temporaryHp}{' '}<span class="text-hero">+{character.temporaryHp}</span>{/if}</strong>
      <LifeBar current={character.currentHp} max={character.maxHp} />
    </div>
    <div><small>CA</small><strong>{fighter?.armorClass || armorOf(character)}</strong></div>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <StateChips conditions={character.conditions} rules={character.rules} empty="Sin condiciones" />
    {#if character.rules.concentration && character.rules.concentrationSaveDC === null}<button type="button" class="btn-quiet" disabled={busy} onclick={endConcentration}>Dejar de concentrarse</button>{/if}
  </div>
  {#if fighter}<OwnSaves {character} fighterId={fighter.id} {round} readOnly={character.userId !== $userStore?.uid} canRollDeath={fighter.id === currentId || !fighter.name} />{/if}
  {#if error}<p role="alert" class="notice">{error}</p>{/if}
  {#if !fighter}
    <details class="fold">
      <summary>Vida y estados</summary>
      <HealthControls target={character} {busy} onHealth={health} />
    </details>
  {:else}<p class="text-ink-soft">Durante el combate, el resto de la vida y los estados los maneja el DM.</p>{/if}

  <div class="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-2">
    {#if diceTray.campaignId}
      <div>
        <CharacterAttacks {character} />
        <h3 class="group-title mt-4">Tirar</h3>
        <CharacterRolls {character} />
      </div>
    {/if}
    <div>
      <ResourcePanel {character} />
      <details class="fold">
        <summary>Hechizos preparados y trucos ({preparedBuild.spells.length})</summary>
        <CharacterSpellbook build={preparedBuild} level={character.level} abilityScores={character.abilityScores} editable={false} caster={character} />
      </details>
      <details class="fold">
        <summary>Descansos</summary>
        <div class="space-y-3">
          <p class="text-ink-soft">Fuera del combate. Recupera la vida, los dados de golpe y los recursos que correspondan a cada descanso.</p>
          <HitDiceFields {character} bind:dice />
          <div class="flex gap-2">
            <button type="button" class="btn flex-1" disabled={busy || !!fighter} onclick={() => rest('short')}>Descanso corto</button>
            <button type="button" class="btn flex-1" disabled={busy || !!fighter} onclick={() => rest('long')}>Descanso largo</button>
          </div>
        </div>
      </details>
    </div>
  </div>
</section>
