<script lang="ts">
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import { untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { api } from '$lib/api/api';
  import { d20, rollDice } from '$lib/rules/dice';
  import { answerDetail, automaticFail, passed, requestBonus, requestLabel, requestMode, type RollAnswer, type RollRequest } from '$lib/rules/rollRequest';
  import { rollRequests } from '$lib/stores/rollRequests.svelte';
  import { formatModifier, type Character } from '$lib/types';
  import FloatingCard from './FloatingCard.svelte';
  import Icon from './Icon.svelte';
  interface Props {
    request: RollRequest;
  }

  let { request }: Props = $props();
  let open = $state(true);
  let busy = $state(false);
  let error = $state('');
  let secret = $derived(rollRequests.secret?.requestId === request.requestId ? rollRequests.secret : null);
  let dc = $derived(secret?.dc ?? null);
  let rows = $derived(rollRequests.asked.map((character) => {
    const answer = rollRequests.current.find((entry) => entry.characterId === character.id);
    const fails = automaticFail(request, character.conditions);
    return { character, answer, fails, ok: fails ? false : answer ? passed(answer.total, dc) : null };
  }));
  let missing = $derived(rows.filter((row) => !row.answer && !row.fails));
  let creatures = $derived((secret?.creatures || []).map((entry) => ({ ...entry, ok: passed(entry.total, dc) })));

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await action();
    } catch (cause) {
      error = errorText(cause, m.rolls.saveFailed);
    } finally {
      busy = false;
    }
  }
  const rollFor = (character: Character) =>
    api.answerRoll(character, request, rollDice(d20(requestBonus(character, request)), { mode: requestMode(request, character.conditions).mode }));
  const rollMissing = () => run(async () => { for (const { character } of missing) await rollFor(character); });
  const close = () => run(() => api.closeRequest(request.campaignId, request.requestId));
  function share() {
    rollRequests.sharing = true;
    open = false;
    goto(`/campaigns/${request.campaignId}/combat`);
  }

  // La iniciativa que va llegando se pasa sola al combate, de a una. Cuando están todas, el pedido se cierra.
  let joining = $state(false);
  let failed = $state<string[]>([]);
  let waiting = $derived(request.kind === 'initiative' && request.encounterId ? rollRequests.current.find((answer) => !answer.applied && !failed.includes(answer.characterId)) : undefined);
  let complete = $derived(request.kind === 'initiative' && rows.length > 0 && rows.every((row) => row.answer?.applied));
  async function join(answer: RollAnswer) {
    joining = true;
    try {
      await api.takeInitiative(request.encounterId, answer.characterId, answer.total);
    } catch (cause) {
      failed = [...failed, answer.characterId];
      error = m.rolls.results.joinFailed(rows.find((row) => row.character.id === answer.characterId)?.character.name || m.rolls.results.someone, errorText(cause, m.rolls.results.tryAgain));
    } finally {
      joining = false;
    }
  }
  $effect(() => {
    const next = waiting;
    if (next && !joining) untrack(() => join(next));
  });
  $effect(() => {
    if (complete) untrack(close);
  });
</script>

{#snippet outcome(ok: boolean | null)}
  {#if ok !== null}<span class={['font-bold', ok ? 'text-heal' : 'text-hurt']}>{ok ? m.rolls.results.succeeds : m.rolls.results.fails}</span>{/if}
{/snippet}

<FloatingCard bind:open title={dc === null ? requestLabel(request) : m.rolls.withDc(requestLabel(request), dc)} subtitle={request.reason} short={missing.length ? m.rolls.results.progress(rows.length - missing.length, rows.length) : m.rolls.results.allRolled}>
  <div class="space-y-3">
    {#if error}<p class="notice" role="alert">{error}{#if failed.length}<button type="button" class="btn-quiet shrink-0" onclick={() => { failed = []; error = ''; }}>{m.common.retry}</button>{/if}</p>{/if}
    <p class="text-ink-soft" role="status">{missing.length ? m.rolls.results.missing(missing.map((row) => row.character.name).join(m.combat.separator)) : request.kind === 'initiative' ? m.rolls.results.allRolledStatus : m.rolls.results.allAnswered}</p>
    <ul>
      {#each rows as { character, answer, fails, ok } (character.id)}
        <li>
          <span class="min-w-0 flex-1"><strong class="block break-words leading-tight">{character.name}</strong>
            <span class="text-ink-soft">{fails ? m.rolls.autoFail(fails) : answer ? answerDetail(answer.detail) : m.rolls.results.adds(formatModifier(requestBonus(character, request)))}</span></span>
          {@render outcome(ok)}
          {#if answer && !fails}
            <strong class="total">{answer.total}</strong>
            {#if request.kind !== 'initiative'}<button type="button" class="btn-icon shrink-0" disabled={busy} title={m.rolls.results.again} aria-label={m.rolls.results.againFor(character.name)} onclick={() => run(() => api.rollAgain(character.id))}><Icon name="restart" /></button>{/if}
          {:else if !fails}
            <button type="button" class="btn-icon shrink-0" disabled={busy} title={m.rolls.results.instead} aria-label={m.rolls.results.insteadOf(character.name)} onclick={() => run(() => rollFor(character))}><Icon name="d20" class="text-2xl" /></button>
          {/if}
        </li>
      {/each}
      {#each creatures as { id, name, total, detail, ok } (id)}
        <li>
          <span class="min-w-0 flex-1"><strong class="block break-words leading-tight">{name}</strong><span class="text-ink-soft">{answerDetail(detail)}</span></span>
          {@render outcome(ok)}<strong class="total">{total}</strong>
        </li>
      {/each}
    </ul>
  </div>
  {#snippet footer()}
    {#if missing.length}<button type="button" class="btn flex-1" disabled={busy} onclick={rollMissing}><Icon name="d20" />{m.rolls.results.rollMissing(missing.length)}</button>{/if}
    {#if request.kind === 'save' && request.encounterId && dc !== null}<button type="button" class="btn btn-primary flex-1" onclick={share}><Icon name="heart" />{m.rolls.results.share}</button>{/if}
    <button type="button" class="btn flex-1" disabled={busy} onclick={close}>{missing.length ? m.rolls.results.cancel : m.common.close}</button>
  {/snippet}
</FloatingCard>

<style>
  li { display: flex; align-items: center; gap: 0.625rem; min-height: 3.25rem; padding-block: 0.375rem; border-top: 1px solid var(--rule); }
  .total { min-width: 2rem; font-size: 1.375rem; text-align: right; }
</style>
