<script lang="ts">
  import { m } from '$lib/i18n';
  import Rich from '$lib/i18n/Rich.svelte';
  import { api } from '$lib/api/api';
  import { d20, parseDice, type DiceRoll, type RollMode } from '$lib/rules/dice';
  import { answerDetail, automaticFail, OWN_DICE, passed, requestBonus, requestLabel, requestMode, type RollAnswer, type RollRequest } from '$lib/rules/rollRequest';
  import { dice, roll } from '$lib/stores/dice.svelte';
  import { formatModifier, type Character } from '$lib/types';
  import FloatingCard from './FloatingCard.svelte';
  interface Props {
    request: RollRequest;
    character: Character;
    answer?: RollAnswer;
  }

  let { request, character, answer }: Props = $props();
  let label = $derived(requestLabel(request));
  let bonus = $derived(requestBonus(character, request));
  let fails = $derived(automaticFail(request, character.conditions));
  let suggested = $derived(requestMode(request, character.conditions));
  let picked = $state<RollMode | null>(null);
  let mode = $derived(picked ?? suggested.mode);
  let extra = $state('');
  let typed = $state<number | null>(null);
  let validTyped = $derived(Number.isInteger(typed) && typed! >= -50 && typed! <= 100);
  let busy = $state(false);
  let error = $state('');
  let open = $state(true);
  /** Lo que ya salió y no se pudo guardar: se reintenta con lo mismo, sin tirar de nuevo. */
  let unsaved = $state<Pick<DiceRoll, 'total' | 'natural' | 'detail'> | null>(null);
  const seenKey = $derived(`dnd-tirada-vista-${request.requestId}-${character.id}`);
  let seen = $state(false);
  $effect(() => {
    try { seen = !!sessionStorage.getItem(seenKey); } catch {}
  });
  let subtitle = $derived(request.dc === null ? request.reason : request.reason ? m.rolls.prompt.reasonAndDc(request.reason, request.dc) : m.combat.dc(request.dc));
  let result = $derived(answer ? passed(answer.total, request.dc) : null);

  function formula() {
    const plus = extra.trim();
    return d20(bonus) + (plus ? (/^[+\-−]/.test(plus) ? plus : `+${plus}`) : '');
  }
  async function send(rolled: NonNullable<typeof unsaved>) {
    unsaved = rolled;
    busy = true;
    error = '';
    try {
      await api.answerRoll(character, request, rolled);
      unsaved = null;
    } catch {
      error = m.rolls.prompt.notSent;
    } finally {
      busy = false;
    }
  }
  function tirar() {
    if (busy) return;
    if (unsaved) return void send(unsaved);
    error = '';
    try {
      parseDice(formula());
    } catch {
      error = m.rolls.prompt.badExtra;
      return;
    }
    const rolled = roll(formula(), { kind: request.kind, key: request.key, reason: request.reason || undefined }, { author: character.name, mode });
    if (rolled) send(rolled);
    else error = dice.error;
  }
  function done() {
    seen = true;
    try { sessionStorage.setItem(seenKey, '1'); } catch {}
  }
</script>

{#if !seen}
  <FloatingCard bind:open urgent title={answer ? label : m.rolls.prompt.title(label)} {subtitle} short={answer ? m.rolls.tray.result(label, answer.total) : m.rolls.prompt.pending(label)}>
    <div class="space-y-3">
      {#if answer}
        <p role="status"><strong class="block text-3xl leading-tight">{answer.total}</strong><span class="text-ink-soft">{answerDetail(answer.detail)}</span></p>
        {#if result !== null}<p class={['font-bold', result ? 'text-heal' : 'text-hurt']}>{result ? m.rolls.prompt.succeeded : m.rolls.prompt.failed}</p>{/if}
        <p>{request.kind === 'initiative' ? m.rolls.prompt.initiativeSent : m.rolls.prompt.sent}</p>
        <button type="button" class="btn w-full" onclick={done}>{m.rolls.prompt.done}</button>
      {:else if fails}
        <p role="status"><Rich parts={m.rolls.prompt.autoFail(fails)} /></p>
        <button type="button" class="btn w-full" onclick={done}>{m.rolls.prompt.done}</button>
      {:else}
        <p class="sr-only" role="alert">{m.rolls.prompt.alert(label)}</p>
        <div class="segmented" role="group" aria-label={m.rolls.howToRoll}>
          {#each ['disadvantage', 'normal', 'advantage'] as const as value}
            <button type="button" class="!px-1" aria-pressed={mode === value} disabled={busy || !!unsaved} onclick={() => (picked = value)}>{m.rolls.modes[value]}</button>
          {/each}
        </div>
        {#if suggested.because || request.mode !== 'normal'}<p class="text-ink-soft">{[request.mode !== 'normal' && (request.mode === 'advantage' ? m.rolls.prompt.withAdvantage : m.rolls.prompt.withDisadvantage), suggested.because && m.rolls.prompt.because(suggested.because)].filter(Boolean).join(' ')}</p>{/if}
        <div class="flex items-end gap-2">
          <label class="field w-28 shrink-0">{m.rolls.prompt.addSomething}<input class="input" bind:value={extra} maxlength="20" autocomplete="off" placeholder="1d4" disabled={!!unsaved} /></label>
          <button type="button" class="btn btn-primary flex-1 text-lg" disabled={busy} onclick={tirar}>{unsaved ? m.rolls.prompt.send(unsaved.total) : m.rolls.prompt.roll(formatModifier(bonus))}</button>
        </div>
        {#if error}<p class="notice" role="alert">{error}</p>{/if}
        {#if !unsaved}
          <form class="flex flex-wrap items-center gap-2 border-t border-ink/20 pt-3" onsubmit={(event) => { event.preventDefault(); if (validTyped && !busy) send({ total: typed!, natural: null, detail: OWN_DICE }); }}>
            <label class="flex flex-1 items-center gap-2">{m.rolls.prompt.ownTotal} <input type="number" inputmode="numeric" min="-50" max="100" class="input w-20 text-center" bind:value={typed} /></label>
            {#if validTyped}<button class="btn" disabled={busy}>{m.rolls.prompt.use}</button>{/if}
          </form>
        {/if}
      {/if}
    </div>
  </FloatingCard>
{/if}
