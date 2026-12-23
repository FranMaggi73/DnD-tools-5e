<script lang="ts">
  import { api } from '$lib/api/api';
  import { d20, parseDice, type DiceRoll, type RollMode } from '$lib/rules/dice';
  import { automaticFail, passed, requestBonus, requestLabel, requestMode, type RollAnswer, type RollRequest } from '$lib/rules/rollRequest';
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
      error = 'Salió, pero no le llegó al DM. Probá de nuevo: se manda el mismo resultado.';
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
      error = 'Revisá lo que sumás: va un número o un dado, como 2 o 1d4.';
      return;
    }
    const rolled = roll(formula(), `${label}${request.reason ? ` (${request.reason})` : ''}`, { author: character.name, mode });
    if (rolled) send(rolled);
    else error = dice.error;
  }
  function done() {
    seen = true;
    try { sessionStorage.setItem(seenKey, '1'); } catch {}
  }
</script>

{#if !seen}
  <FloatingCard bind:open urgent title={answer ? label : `El DM pide: ${label.charAt(0).toLowerCase()}${label.slice(1)}`} subtitle={[request.reason, request.dc !== null && `CD ${request.dc}`].filter(Boolean).join('. ')} short={answer ? `${label}: ${answer.total}` : `Te falta tirar: ${label.toLowerCase()}`}>
    <div class="space-y-3">
      {#if answer}
        <p role="status"><strong class="block text-3xl leading-tight">{answer.total}</strong><span class="text-ink-soft">{answer.detail}</span></p>
        {#if result !== null}<p class={['font-bold', result ? 'text-heal' : 'text-hurt']}>{result ? 'La superaste.' : 'No alcanzó.'}</p>{/if}
        <p>{request.kind === 'initiative' ? 'El DM te suma al combate con ese número.' : 'El DM ya lo tiene.'}</p>
        <button type="button" class="btn w-full" onclick={done}>Listo</button>
      {:else if fails}
        <p role="status"><strong>Falla sin tirar: {fails.toLowerCase()}.</strong> El DM ya lo ve.</p>
        <button type="button" class="btn w-full" onclick={done}>Listo</button>
      {:else}
        <p class="sr-only" role="alert">El DM te pide una tirada: {label}.</p>
        <div class="segmented" role="group" aria-label="Cómo se tira">
          {#each [['disadvantage', 'Desventaja'], ['normal', 'Normal'], ['advantage', 'Ventaja']] as const as [value, name]}
            <button type="button" class="!px-1" aria-pressed={mode === value} disabled={busy || !!unsaved} onclick={() => (picked = value)}>{name}</button>
          {/each}
        </div>
        {#if suggested.because || request.mode !== 'normal'}<p class="text-ink-soft">{[request.mode !== 'normal' && `El DM la pide con ${request.mode === 'advantage' ? 'ventaja' : 'desventaja'}`, suggested.because && `Cuenta que estás: ${suggested.because.toLowerCase()}`].filter(Boolean).join('. ')}.</p>{/if}
        <div class="flex items-end gap-2">
          <label class="field w-28 shrink-0">Sumar algo<input class="input" bind:value={extra} maxlength="20" autocomplete="off" placeholder="1d4" disabled={!!unsaved} /></label>
          <button type="button" class="btn btn-primary flex-1 text-lg" disabled={busy} onclick={tirar}>{unsaved ? `Mandar el ${unsaved.total}` : `Tirar (${formatModifier(bonus)})`}</button>
        </div>
        {#if error}<p class="notice" role="alert">{error}</p>{/if}
        {#if !unsaved}
          <form class="flex flex-wrap items-center gap-2 border-t border-ink/20 pt-3" onsubmit={(event) => { event.preventDefault(); if (validTyped && !busy) send({ total: typed!, natural: null, detail: 'Con dados propios' }); }}>
            <label class="flex flex-1 items-center gap-2">Con tus dados, el total <input type="number" inputmode="numeric" min="-50" max="100" class="input w-20 text-center" bind:value={typed} /></label>
            {#if validTyped}<button class="btn" disabled={busy}>Usar</button>{/if}
          </form>
        {/if}
      {/if}
    </div>
  </FloatingCard>
{/if}
