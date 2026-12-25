<script lang="ts">
  import { m } from '$lib/i18n';
  import { fighterName } from '$lib/api/catalogText';
  import { errorText } from '$lib/i18n/errors';
  import { compareText } from '$lib/i18n/format';
  import { api } from '$lib/api/api';
  import { getCreature } from '$lib/api/creatures';
  import { d20, rollDice, type RollMode } from '$lib/rules/dice';
  import { monsterSave } from '$lib/rules/monsters';
  import { automaticFail, requestBonus, requestLabel, requestMode, savedFail, type RequestKind } from '$lib/rules/rollRequest';
  import { rollRequests, type AskPreset } from '$lib/stores/rollRequests.svelte';
  import { DND_SKILLS, formatModifier, type AbilityKey, type Campaign, type Combatant } from '$lib/types';
  import { ABILITY_KEYS, ABILITY_NAMES, skillLabel } from '$lib/utils/sheetLabels';
  import Dialog from './Dialog.svelte';
  interface Props {
    campaignId: string;
    preset?: AskPreset;
    onClose: () => void;
  }

  let { campaignId, preset = {}, onClose }: Props = $props();
  // svelte-ignore state_referenced_locally
  const start = preset;
  let tab = $state<'save' | 'check'>(start.kind && start.kind !== 'save' ? 'check' : 'save');
  let save = $state<AbilityKey>(start.kind === 'save' && start.key ? (start.key as AbilityKey) : 'dexterity');
  let check = $state(start.kind === 'skill' || start.kind === 'ability' ? `${start.kind}:${start.key}` : 'skill:Perception');
  let dc = $state<number | null>(null);
  let showDc = $state(false);
  let reason = $state('');
  let mode = $state<RollMode>('normal');
  let busy = $state(false);
  let error = $state('');
  let SKILLS = $derived(DND_SKILLS.map(({ name }) => ({ name, label: skillLabel(name) })).sort((a, b) => compareText(a.label, b.label)));

  let subject = $derived.by(() => {
    if (tab === 'save') return { kind: 'save' as RequestKind, key: save as string };
    const [kind, key] = check.split(':');
    return { kind: kind as RequestKind, key };
  });
  let validDc = $derived(dc === null || (Number.isInteger(dc) && dc >= 1 && dc <= 40));

  // Con un combate en curso se parte de quienes pelean, y las criaturas también pueden salvarse.
  let encounterId = $state('');
  let fighters = $state<Combatant[]>([]);
  let loading = $state(true);
  $effect(() => {
    (async () => {
      try {
        const campaign = (await api.getCampaign(campaignId)) as Campaign & { activeEncounterId?: string };
        encounterId = campaign.activeEncounterId || '';
        if (encounterId) fighters = await api.getCombatants(encounterId);
      } catch {
        error = m.rolls.ask.combatFailed;
      } finally {
        loading = false;
      }
    })();
  });
  let characters = $derived(rollRequests.characters);
  let fighting = $derived(new Set(fighters.map((fighter) => fighter.characterId).filter(Boolean)));
  let picked = $state<Record<string, boolean>>({});
  const isPicked = (id: string) => picked[id] ?? (start.characterIds ? start.characterIds.includes(id) : !fighting.size || fighting.has(id));
  let chosen = $derived(characters.filter((character) => isPicked(character.id)));

  let creatures = $derived(tab === 'save' ? fighters.filter((fighter) => !fighter.characterId && fighter.rules.lifeState !== 'dead') : []);
  let targets = $state<Record<string, boolean>>({});
  /** El bono de cada criatura: sale de su ficha, o lo escribe el DM si no tiene. */
  let bonuses = $state<Record<string, number | null>>({});
  $effect(() => {
    const ability = save;
    for (const { id, monsterSlug } of creatures) {
      if (!monsterSlug) continue;
      getCreature(monsterSlug).then((monster) => { if (save === ability) bonuses[id] = monsterSave(monster, ability); }).catch(() => {});
    }
  });
  let hit = $derived(creatures.filter((fighter) => targets[fighter.id]));

  async function ask() {
    if (busy || !chosen.length || !validDc) return;
    busy = true;
    error = '';
    try {
      const rolls = hit.map((fighter) => {
        const rolled = rollDice(d20(Number(bonuses[fighter.id]) || 0), { mode: requestMode({ ...subject, mode }, fighter.conditions).mode });
        return { id: fighter.id, name: fighter.name, total: rolled.total, detail: savedFail(subject, fighter.conditions) || rolled.detail };
      });
      await api.askRoll(campaignId, { ...subject, reason, mode, dc, showDc, characters: chosen, creatures: rolls, encounterId });
      onClose();
    } catch (cause) {
      error = errorText(cause, m.rolls.ask.failed);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={m.rolls.ask.title} subtitle={m.rolls.ask.subtitle} layer={55} {busy} {onClose}>
  {#snippet top()}
    <div class="segmented" role="group" aria-label={m.rolls.ask.what}>
      <button type="button" aria-pressed={tab === 'save'} onclick={() => (tab = 'save')}>{m.rolls.ask.save}</button>
      <button type="button" aria-pressed={tab === 'check'} onclick={() => (tab = 'check')}>{m.rolls.ask.check}</button>
    </div>
  {/snippet}
  <div class="space-y-4">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    <div class="grid grid-cols-2 gap-3">
      {#if tab === 'save'}
        <label class="field">{m.rolls.ask.saveField}<select class="select" bind:value={save}>{#each ABILITY_KEYS as key}<option value={key}>{ABILITY_NAMES[key]}</option>{/each}</select></label>
      {:else}
        <label class="field">{m.rolls.ask.checkField}<select class="select" bind:value={check}>
          <optgroup label={m.rolls.ask.skills}>{#each SKILLS as { name, label }}<option value={`skill:${name}`}>{label}</option>{/each}</optgroup>
          <optgroup label={m.rolls.ask.abilities}>{#each ABILITY_KEYS as key}<option value={`ability:${key}`}>{ABILITY_NAMES[key]}</option>{/each}</optgroup>
        </select></label>
      {/if}
      <label class="field">{m.rolls.ask.dc}<input type="number" inputmode="numeric" min="1" max="40" class="input" placeholder={m.rolls.ask.optional} bind:value={dc} aria-invalid={!validDc} />{#if !validDc}<span class="field-error">{m.rolls.ask.dcRange}</span>{/if}</label>
      <label class="field col-span-2">{m.rolls.ask.reason}<input class="input" maxlength="100" autocomplete="off" placeholder={m.rolls.ask.reasonPlaceholder} bind:value={reason} /><small>{m.rolls.ask.reasonHint}</small></label>
    </div>
    {#if dc !== null}<label class="flex items-center gap-2.5"><input type="checkbox" class="checkbox" bind:checked={showDc} />{m.rolls.ask.showDc}</label>{/if}
    <div class="segmented" role="group" aria-label={m.rolls.howToRoll}>
      {#each ['disadvantage', 'normal', 'advantage'] as const as value}
        <button type="button" class="!px-1" aria-pressed={mode === value} onclick={() => (mode = value)}>{m.rolls.modes[value]}</button>
      {/each}
    </div>
    <section>
      <h3 class="group-title">{m.rolls.ask.who}</h3>
      <ul>
        {#each characters as character (character.id)}
          {const fails = $derived(automaticFail(subject, character.conditions))}
          <li>
            <label class="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
              <input type="checkbox" class="checkbox" checked={isPicked(character.id)} onchange={(event) => (picked[character.id] = event.currentTarget.checked)} />
              <span class="min-w-0"><strong class="block break-words leading-tight">{character.name}</strong>{#if fails}<span class="text-ink-soft">{m.rolls.autoFail(fails)}</span>{/if}</span>
            </label>
            <span class="bonus">{formatModifier(requestBonus(character, subject))}</span>
          </li>
        {:else}<li class="text-ink-soft">{loading ? m.rolls.ask.searching : m.rolls.ask.noCharacters}</li>{/each}
      </ul>
    </section>
    {#if creatures.length}
      <section>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="group-title !mb-0">{m.rolls.ask.creatures}</h3>
          <button type="button" class="btn btn-xs" onclick={() => { const all = hit.length < creatures.length; for (const { id } of creatures) targets[id] = all; }}>{hit.length < creatures.length ? m.rolls.ask.all : m.rolls.ask.none}</button>
        </div>
        <p class="mb-1 text-ink-soft">{m.rolls.ask.creaturesHint}</p>
        <ul>
          {#each creatures as fighter (fighter.id)}
            <li>
              <label class="flex min-w-0 flex-1 cursor-pointer items-center gap-3"><input type="checkbox" class="checkbox" bind:checked={targets[fighter.id]} /><strong class="min-w-0 break-words leading-tight">{fighterName(fighter)}</strong></label>
              <input type="number" inputmode="numeric" min="-10" max="30" class="input w-20 shrink-0 px-1 text-center" placeholder="+0" aria-label={m.rolls.ask.bonusOf(requestLabel(subject), fighterName(fighter))} bind:value={bonuses[fighter.id]} />
            </li>
          {/each}
        </ul>
      </section>
    {/if}
    {#if rollRequests.request}<p class="text-ink-soft">{m.rolls.ask.replaces(requestLabel(rollRequests.request))}</p>{/if}
  </div>
  {#snippet footer()}
    <button type="button" class="btn" disabled={busy} onclick={onClose}>{m.common.cancel}</button>
    <button type="button" class="btn btn-primary" disabled={busy || !chosen.length || !validDc} onclick={ask}>{busy ? m.rolls.ask.asking : chosen.length ? m.rolls.ask.submitTo(chosen.length) : m.rolls.ask.submit}</button>
  {/snippet}
</Dialog>

<style>
  li { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; min-height: 3rem; padding-block: 0.25rem; border-top: 1px solid var(--rule); }
  .bonus { min-width: 2.5rem; font-size: 1.125rem; font-weight: 700; text-align: right; }
</style>
