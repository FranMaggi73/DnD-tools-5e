<script lang="ts">
  import { m } from '$lib/i18n';
  import { untrack } from 'svelte';
  import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { fromDoc } from '$lib/api/firestore';
  import { shareRoll } from '$lib/api/rolls';
  import { userStore } from '$lib/stores/authStore';
  import { activityAuthor, type ActivityEntry } from '$lib/rules/tablePlay';
  import { isRollMessage, ROLL_PREFIX } from '$lib/rules/dice';
  import { dice, roll, setAudience, setupDice, type Audience } from '$lib/stores/dice.svelte';
  import { rollRequests } from '$lib/stores/rollRequests.svelte';
  import type { CampaignMember } from '$lib/types';
  import { activityText, rollResult } from '$lib/rules/activity';
  import Icon from './Icon.svelte';
  interface Props {
    campaignId: string;
  }

  let { campaignId }: Props = $props();
  const FACES = [4, 6, 8, 10, 12, 20, 100];
  let members = $state<CampaignMember[]>([]);
  let table = $state<ActivityEntry[]>([]);
  let formula = $state('');
  let toast = $state<{ id: string; title: string; text: string; mine: boolean } | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let uid = $derived($userStore?.uid || '');
  let role = $derived(members.find((member) => member.userId === uid)?.role);
  let audiences = $derived<[Audience, string][]>((role === 'dm' ? (['table', 'none'] as const) : (['table', 'dm', 'none'] as const)).map((value) => [value, m.rolls.tray.audiences[value]]));

  /** El ícono ya dice que es una tirada. */
  const sharedRoll = (entry: ActivityEntry) => activityText(entry).replace(ROLL_PREFIX, '');

  function show(next: { id: string; title: string; text: string; mine: boolean }) {
    clearTimeout(timer);
    toast = next;
    timer = setTimeout(() => (toast = null), 6000);
  }

  $effect(() => {
    const id = campaignId;
    if (!uid) return;
    members = [];
    let ready = false;
    const stop = onSnapshot(
      query(collection(db, 'event_members'), where('campaignId', '==', id)),
      (snapshot) => {
        members = snapshot.docs.map((entry) => fromDoc<CampaignMember>(entry));
        if (!ready) untrack(() => setupDice(id, members.some((member) => member.userId === uid && member.role === 'dm'), shareRoll));
        ready = true;
      },
      () => {} // Sin acceso a la campaña, la propia página ya lo informa.
    );
    return () => {
      stop();
      dice.campaignId = '';
      dice.last = null;
      dice.open = false;
    };
  });

  // Las tiradas compartidas viajan por la bitácora. Al DM le llegan también las que un jugador le muestra solo a él.
  $effect(() => {
    const id = campaignId;
    const me = uid;
    const isDM = role === 'dm';
    if (!me || !role) return;
    let first = true;
    table = [];
    return onSnapshot(
      query(
        collection(db, 'campaign_activity'),
        where('campaignId', '==', id),
        ...(isDM ? [] : [where('visibility', '==', 'public')]),
        orderBy('createdAt', 'desc'),
        limit(isDM ? 50 : 25)
      ),
      (snapshot) => {
        const fresh = snapshot.docChanges().filter((change) => change.type === 'added').map((change) => fromDoc<ActivityEntry>(change.doc));
        table = snapshot.docs.map((entry) => fromDoc<ActivityEntry>(entry)).filter((entry) => isRollMessage(entry.message));
        const other = first ? undefined : fresh.find((entry) => entry.actorId !== me && isRollMessage(entry.message));
        first = false;
        if (other) untrack(() => show({ id: other.id, title: activityAuthor(other, members), text: `${sharedRoll(other)}${other.visibility === 'dm' ? ` ${m.rolls.tray.onlyYou}` : ''}`, mine: false }));
      },
      () => {}
    );
  });

  // El resultado propio aparece siempre, aunque el tirador esté cerrado o haya una ficha abierta encima.
  $effect(() => {
    const last = dice.last;
    if (!last) return;
    untrack(() =>
      show({
        id: `propia-${last.id}`,
        title: m.rolls.tray.result(last.label || m.rolls.tray.untitled, last.total),
        text: rollResult(last.detail, last.natural),
        mine: true
      })
    );
  });
  $effect(() => () => clearTimeout(timer));

  function submit(event: SubmitEvent) {
    event.preventDefault();
    roll(formula);
  }
</script>

<svelte:window onkeydown={(event) => { if (event.key === 'Escape') dice.open = false; }} />

{#if toast}
  {#key toast.id}
    <button type="button" class="dice-toast ui-text" class:mine={toast.mine} onclick={() => (toast = null)} aria-label={m.rolls.tray.closeResult}>
      <span class="font-bold text-xl flex items-center justify-center gap-2"><Icon name="d20" />{toast.title}</span>
      <span class="block break-words">{toast.text}</span>
      {#if toast.mine && dice.error}<span class="block mt-1">{dice.error}</span>{/if}
    </button>
  {/key}
{/if}
<p class="sr-only" role="status">{toast ? `${toast.title}. ${toast.text}` : ''}</p>

<button
  type="button"
  class="dice-fab"
  aria-label={dice.open ? m.rolls.tray.close : m.rolls.tray.open}
  aria-expanded={dice.open}
  aria-controls="dice-tray"
  onclick={() => (dice.open = !dice.open)}><Icon name="d20" /></button
>

{#if dice.open}
  <section id="dice-tray" class="dice-tray ui-text" aria-label={m.rolls.tray.title}>
    <header class="flex items-center justify-between">
      <h2 class="text-lg">{m.rolls.tray.title}</h2>
      <button type="button" class="btn-icon" aria-label={m.common.close} onclick={() => (dice.open = false)}><Icon name="close" /></button>
    </header>
    <div class="grid grid-cols-[repeat(3,auto)] gap-1" role="group" aria-label={m.rolls.tray.mode}>
      {#each ['disadvantage', 'normal', 'advantage'] as const as mode}
        <button type="button" class="choice" aria-pressed={dice.mode === mode} onclick={() => (dice.mode = mode)}>{m.rolls.modes[mode]}</button>
      {/each}
    </div>
    <div class="grid grid-cols-4 gap-1.5">
      {#each FACES as faces}
        <button type="button" class="die" class:main={faces === 20} onclick={() => roll(`1d${faces}`, `d${faces}`)}>d{faces}</button>
      {/each}
    </div>
    <form class="flex gap-2" onsubmit={submit}>
      <input
        class="field-ink flex-1 min-w-0"
        aria-label={m.rolls.tray.formula}
        placeholder={m.rolls.tray.placeholder}
        maxlength="60"
        autocomplete="off"
        bind:value={formula}
      />
      <button class="btn-ink" disabled={!formula.trim()}>{m.rolls.tray.roll}</button>
    </form>
    {#if dice.error}<p role="alert" class="font-bold text-[#96231d]">{dice.error}</p>{/if}
    {#if role === 'dm'}<button type="button" class="btn-quiet" onclick={() => { dice.open = false; rollRequests.asking = {}; }}><Icon name="users" />{m.rolls.tray.askParty}</button>{/if}
    <div>
      <p id="dice-audience" class="mb-1 font-bold">{m.rolls.tray.whoSees}</p>
      <div class="grid gap-1 {audiences.length === 3 ? 'grid-cols-[repeat(3,auto)]' : 'grid-cols-2'}" role="group" aria-labelledby="dice-audience">
        {#each audiences as [value, label] (value)}
          <button type="button" class="choice" aria-pressed={dice.audience === value} onclick={() => setAudience(value)}>{label}</button>
        {/each}
      </div>
    </div>
    <div class="min-h-0 overflow-y-auto border-t border-ink/20 pt-2">
      <h3 class="ui-text font-bold mb-1">{m.rolls.tray.latest}</h3>
      {#each table as entry (entry.id)}
        <p class="break-words py-1 border-b border-ink/20">
          <strong>{members.length ? activityAuthor(entry, members) : '…'}</strong> · {sharedRoll(entry)}{#if entry.visibility === 'dm'}{' '}<em class="text-ink-soft">{m.rolls.tray.onlyYou}</em>{/if}
        </p>
      {:else}
        <p>{m.rolls.tray.none}</p>
      {/each}
    </div>
  </section>
{/if}

<style>
  .dice-fab {
    position: fixed;
    right: 1rem;
    bottom: calc(var(--campaign-nav, 0px) + 1rem);
    z-index: 35;
    display: grid;
    place-items: center;
    width: 3.5rem;
    height: 3.5rem;
    border-radius: 50%;
    background: #8b4513;
    color: #fff;
    box-shadow: 0 0 0 1px rgba(236, 220, 182, 0.4), 0 8px 20px rgba(0, 0, 0, 0.5);
  }
  .dice-fab:hover { background: #733810; }
  .dice-fab:focus-visible { outline: 3px solid var(--gold); outline-offset: 2px; }
  .dice-fab :global(.icon) { width: 2rem; height: 2rem; }
  .dice-tray {
    position: fixed;
    right: 1rem;
    bottom: calc(var(--campaign-nav, 0px) + 5rem);
    z-index: 36;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    width: min(21rem, calc(100vw - 2rem));
    max-height: min(32rem, calc(100dvh - var(--campaign-nav, 0px) - 10rem));
    padding: 0.75rem;
    border-radius: 0.75rem;
    background: var(--parchment);
    color: var(--ink);
    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.5);
  }
  .choice, .die {
    min-height: 2.5rem;
    padding-inline: 0.25rem;
    border: 1px solid var(--rule-strong);
    border-radius: 0.5rem;
    background: var(--parchment-light);
    font-weight: 700;
  }
  .choice[aria-pressed='true'] { background: #2c1810; color: #f5e9d0; border-color: #2c1810; }
  .die:hover, .choice:not([aria-pressed='true']):hover { border-color: var(--ink); }
  .die.main { grid-column: span 2; background: #8b4513; color: #fff; }
  .choice:focus-visible, .die:focus-visible { outline: 2px solid #654321; outline-offset: 1px; }
  .dice-toast {
    position: fixed;
    left: 50%;
    top: 4.5rem;
    z-index: 80;
    transform: translateX(-50%);
    width: max-content;
    max-width: min(26rem, calc(100vw - 2rem));
    padding: 0.625rem 1rem;
    border-radius: 0.75rem;
    background: var(--parchment-light);
    color: var(--ink);
    text-align: center;
    box-shadow: 0 0 0 1px var(--rule-strong), 0 12px 30px rgba(0, 0, 0, 0.6);
    animation: dice-in 0.18s ease-out;
  }
  @keyframes dice-in { from { opacity: 0; transform: translate(-50%, -0.5rem); } }
  @media (prefers-reduced-motion: reduce) { .dice-toast { animation: none; } }
</style>
