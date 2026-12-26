<script lang="ts">
  import { onSnapshot } from 'firebase/firestore';
  import { page } from '$app/stores';
  import { api } from '$lib/api/api';
  import { calendarRef, eventsRef, readCalendar, readPublicEvents, readSecrets, secretsRef, type CalendarSecrets, type WorldCalendar } from '$lib/api/calendar';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import {
    COMMON_WEATHERS, dateText, daysToNextWeek, dayText, EXTREME_WEATHERS, fromDayNumber, isExtreme, LIMITS, occurrences, pendingArrivals, seasonName, seasonOf, toDayNumber, upcoming, validDate, weatherText, weekdayIndex, weekdayName, whenText,
    type CalendarEvent, type Occurrence, type WeatherKind, type WorldDate
  } from '$lib/rules/calendar';
  import { userStore } from '$lib/stores/authStore';
  import { headerTitle } from '$lib/stores/uiStore';
  import { WEATHER_ICONS } from '$lib/utils/weatherIcons';
  import type { Campaign } from '$lib/types';
  import CalendarEditor from '$lib/components/CalendarEditor.svelte';
  import CalendarEventDialog from '$lib/components/CalendarEventDialog.svelte';
  import CalendarMonth from '$lib/components/CalendarMonth.svelte';
  import DateFields from '$lib/components/DateFields.svelte';
  import Dialog from '$lib/components/Dialog.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import Menu from '$lib/components/Menu.svelte';
  import WeatherRules from '$lib/components/WeatherRules.svelte';

  headerTitle.set(() => m.calendar.title);

  let campaignId = $derived($page.params.id || '');
  let uid = $derived($userStore?.uid || '');
  let campaign = $state.raw<Campaign | null>(null);
  let isDM = $derived(!!campaign && campaign.dmId === uid);
  let calendar = $state.raw<WorldCalendar | null>(null);
  let shared = $state.raw<CalendarEvent[]>([]);
  let secrets = $state.raw<CalendarSecrets>({ events: [], arrivals: [] });
  let loading = $state(true);
  let error = $state('');
  let busy = $state(false);

  // Un evento que cambia de documento puede estar un instante en los dos.
  let events = $derived([...new Map([...shared, ...secrets.events].map((event) => [event.id, event])).values()]);
  let config = $derived(calendar?.config);
  let today = $derived(calendar ? toDayNumber(calendar.config, calendar.date) : 0);
  let season = $derived(calendar && seasonOf(calendar.config, calendar.date));
  let now = $derived(config ? occurrences(config, events, today, today) : []);
  let next = $derived(config ? upcoming(config, events, today, 6) : []);
  let arrived = $derived(config ? pendingArrivals(config, events, secrets.arrivals) : []);

  let step = $state<number | null>(3);
  let customWeather = $state<string | null>(null);
  let picking = $state<{ date: WorldDate } | null>(null);
  let openDay = $state<number | null>(null);
  let editing = $state.raw<{ event: CalendarEvent | null; day: WorldDate } | null>(null);
  let editor = $state(false);

  const failed = (cause: unknown) => { error = errorText(cause, m.calendar.failed); loading = false; };
  $effect(() => {
    const id = campaignId;
    if (!id || !uid) return;
    let live = true;
    campaign = null;
    api.getCampaign(id).then((found) => { if (live) campaign = found; }, (cause) => { if (live) failed(cause); });
    return () => { live = false; };
  });
  $effect(() => {
    if (!campaign) return;
    const id = campaign.id;
    const stops = [
      onSnapshot(calendarRef(id), (entry) => { calendar = readCalendar(entry); loading = false; }, failed),
      onSnapshot(eventsRef(id), (entry) => (shared = readPublicEvents(entry)), failed),
      // Un jugador ni siquiera los pide: las reglas se los negarían.
      ...(isDM ? [onSnapshot(secretsRef(id), (entry) => (secrets = readSecrets(entry)), failed)] : [])
    ];
    return () => stops.forEach((stop) => stop());
  });

  async function run(work: () => Promise<unknown>) {
    if (busy) return false;
    busy = true;
    error = '';
    try {
      await work();
      return true;
    } catch (cause) {
      error = errorText(cause);
      return false;
    } finally {
      busy = false;
    }
  }
  function weekdayText(day: number) {
    const index = weekdayIndex(config!, day);
    return index === null ? m.calendar.offWeek : weekdayName(config!.weekdays[index]);
  }
  const advance = (days: number) => run(() => api.changeDate(campaignId, { days }));
  let validStep = $derived(!!step && Number.isInteger(step) && step >= 1 && step <= LIMITS.step);
  async function goTo(date: WorldDate) {
    if (await run(() => api.changeDate(campaignId, date))) { picking = null; openDay = null; }
  }
  function chooseWeather(select: HTMLSelectElement) {
    const kind = select.value as WeatherKind;
    if (kind === 'custom') { customWeather = calendar?.weather.text ?? ''; return; }
    customWeather = null;
    run(() => api.setWeather(campaignId, { kind, text: '' }));
  }
  async function useCustom() {
    const text = customWeather?.trim();
    if (text && await run(() => api.setWeather(campaignId, { kind: 'custom', text }))) customWeather = null;
  }
  async function remove(event: CalendarEvent) {
    if (confirm(m.calendar.confirmDelete(event.title))) await run(() => api.deleteCalendarEvent(campaignId, event));
  }
</script>

{#snippet eventRow(row: Occurrence)}
  <li class="flex items-start gap-1 border-t border-ink/20 py-2">
    <div class="min-w-0 flex-1">
      <strong class="break-words text-lg leading-tight">{row.event.title}</strong>{#if row.event.secret} <span class="badge ml-1 gap-1 align-text-bottom"><Icon name="hidden" />{m.calendar.secret}</span>{/if}{#if row.event.yearly} <span class="badge ml-1 align-text-bottom">{m.calendar.yearly}</span>{/if}
      <span class="block text-ink-soft">{whenText(config!, row)}</span>
      {#if row.event.text}<p class="whitespace-pre-wrap break-words">{row.event.text}</p>{/if}
    </div>
    {#if isDM}
      <Menu label={m.calendar.optionsOf(row.event.title)}>
        <button type="button" onclick={() => (editing = { event: row.event, day: fromDayNumber(config!, row.start) })}><Icon name="edit" />{m.calendar.edit}</button>
        <button type="button" class="danger" onclick={() => remove(row.event)}><Icon name="trash" />{m.calendar.delete}</button>
      </Menu>
    {/if}
  </li>
{/snippet}

<div class="mx-auto max-w-5xl p-3 sm:p-6">
  <div class="page-head">
    <h1>{m.calendar.title}</h1>
    {#if isDM && calendar}
      <div class="flex items-center gap-2">
        <button type="button" class="btn-gold" onclick={() => (editing = { event: null, day: calendar!.date })}><Icon name="plus" />{m.calendar.newEvent}</button>
        <button type="button" class="btn-icon" aria-label={m.calendar.editCalendar} title={m.calendar.editCalendar} onclick={() => (editor = true)}><Icon name="edit" /></button>
      </div>
    {/if}
  </div>
  {#if error && !picking && openDay === null}<p class="notice mb-4" role="alert">{error}<button type="button" class="btn-icon -my-1.5 -mr-2 shrink-0" aria-label={m.calendar.dismiss} onclick={() => (error = '')}><Icon name="close" /></button></p>{/if}

  {#if loading}
    <p class="flex items-center justify-center gap-3 py-20" role="status"><span class="loading loading-spinner loading-md"></span>{m.calendar.loading}</p>
  {:else if calendar && config}
    {#if arrived.length}
      <section class="arrived mb-4" role="status">
        <h2 class="group-title">{m.calendar.arrivedTitle}</h2>
        <ul>{#each arrived as { event, start } (event.id)}<li class="break-words border-t border-ink/20 py-1.5"><strong>{event.title}</strong><span class="block">{dayText(config, start)}</span></li>{/each}</ul>
        <button type="button" class="btn-ink mt-2" disabled={busy} onclick={() => run(() => api.dismissArrivals(campaignId))}><Icon name="check" />{m.calendar.arrivedDone}</button>
      </section>
    {/if}

    <section class="parchment-sheet mb-4 p-4 sm:px-6" aria-label={m.calendar.today}>
      <div class="flex items-center gap-4">
        <Icon name={WEATHER_ICONS[calendar.weather.kind]} class="text-5xl" />
        <div class="min-w-0">
          <p class="text-ink-soft">{weekdayText(today)}</p>
          <p class="break-words text-2xl font-bold leading-tight">{dateText(config, calendar.date)}</p>
          <p class="break-words text-lg">{[season ? seasonName(season) : m.calendar.noSeason, weatherText(calendar.weather)].join(m.calendar.separator)}</p>
        </div>
      </div>
      {#if now.length}<ul class="mt-3">{#each now as row (row.event.id)}{@render eventRow(row)}{/each}</ul>{/if}
      {#if isDM}
        <div class="mt-3 grid gap-x-8 gap-y-4 border-t border-ink/20 pt-3 lg:grid-cols-[3fr_2fr]">
          <div>
            <h2 class="group-title font-body">{m.calendar.passTime}</h2>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn btn-primary" disabled={busy} onclick={() => advance(1)}>{m.calendar.oneDay}</button>
              <button type="button" class="btn" disabled={busy} onclick={() => advance(daysToNextWeek(config!, today))}>{m.calendar.oneWeek}</button>
              <button type="button" class="btn" disabled={busy} onclick={() => (picking = { date: { ...calendar!.date } })}><Icon name="calendar" />{m.calendar.chooseDate}</button>
            </div>
            <div class="mt-2 flex flex-wrap items-end gap-2">
              <label class="field w-36">{m.calendar.dayCount}<input type="number" inputmode="numeric" class="input" min="1" max={LIMITS.step} step="1" bind:value={step} /></label>
              <button type="button" class="btn" disabled={busy || !validStep} onclick={() => advance(step!)}>{m.calendar.forward}</button>
              <button type="button" class="btn" disabled={busy || !validStep || today === 0} onclick={() => advance(-step!)}>{m.calendar.back}</button>
            </div>
          </div>
          <div>
            <h2 class="group-title font-body" id="weather-title">{m.calendar.weather}</h2>
            <div class="flex flex-wrap gap-2">
              <select class="select min-w-40 flex-1" aria-labelledby="weather-title" disabled={busy} value={customWeather === null ? calendar.weather.kind : 'custom'} onchange={(event) => chooseWeather(event.currentTarget)}>
                {#each COMMON_WEATHERS as kind}<option value={kind}>{m.calendar.weathers[kind]}</option>{/each}
                <optgroup label={m.calendar.extremeWeather}>{#each EXTREME_WEATHERS as kind}<option value={kind}>{m.calendar.weathers[kind]}</option>{/each}</optgroup>
                <option value="custom">{m.calendar.otherWeather}</option>
              </select>
              <button type="button" class="btn" disabled={busy} onclick={() => { customWeather = null; run(() => api.rerollWeather(campaignId, calendar!)); }}><Icon name="d20" />{m.calendar.reroll}</button>
            </div>
            {#if customWeather !== null || calendar.weather.kind === 'custom'}
              <form class="mt-2 flex items-end gap-2" onsubmit={(event) => { event.preventDefault(); useCustom(); }}>
                <label class="field flex-1">{m.calendar.ownWeather}<input type="text" class="input" maxlength={LIMITS.weather} placeholder={m.calendar.ownWeatherPlaceholder} value={customWeather ?? calendar.weather.text} oninput={(event) => (customWeather = event.currentTarget.value)} /></label>
                <button type="submit" class="btn" disabled={busy || !customWeather?.trim()}>{m.calendar.useWeather}</button>
              </form>
            {/if}
          </div>
        </div>
        {#if isExtreme(calendar.weather.kind)}<WeatherRules kind={calendar.weather.kind} />{/if}
      {/if}
    </section>

    <section class="parchment-sheet mb-4"><CalendarMonth {config} {events} {today} onPick={(day) => { error = ''; openDay = day; }} /></section>

    <section class="parchment-sheet px-4 pb-2 pt-4 sm:px-6">
      <h2 class="mb-2 text-xl">{m.calendar.upcoming}</h2>
      <ul>{#each next as row (row.event.id)}{@render eventRow(row)}{:else}<li class="border-t border-ink/20 py-4">{m.calendar.noUpcoming}</li>{/each}</ul>
    </section>
  {:else if campaign}
    <div class="parchment-sheet mx-auto max-w-xl p-6 text-center sm:p-10">
      <Icon name="calendar" class="mx-auto mb-3 text-5xl" />
      <h2 class="mb-2 text-2xl">{m.calendar.emptyTitle}</h2>
      <p>{isDM ? m.calendar.emptyDm : m.calendar.empty}</p>
      {#if isDM}<button type="button" class="btn btn-primary mt-4" disabled={busy} onclick={() => run(() => api.createCalendar(campaignId))}>{busy ? m.calendar.creating : m.calendar.create}</button>{/if}
    </div>
  {/if}
</div>

{#if openDay !== null && config}
  {const day = $derived(fromDayNumber(config, openDay))}
  {const ofDay = $derived(seasonOf(config, day))}
  {const rows = $derived(occurrences(config, events, openDay, openDay))}
  <Dialog title={dateText(config, day)} subtitle={[weekdayText(openDay), ofDay ? seasonName(ofDay) : ''].filter(Boolean).join(m.calendar.separator)} closeOnBackdrop {busy} onClose={() => { openDay = null; error = ''; }}>
    {#if error}<p class="notice mb-3" role="alert">{error}</p>{/if}
    <ul>{#each rows as row (row.event.id)}{@render eventRow(row)}{:else}<li>{m.calendar.emptyDay}</li>{/each}</ul>
    {#snippet footer()}
      {#if isDM}
        {#if openDay !== today}<button type="button" class="btn" disabled={busy} onclick={() => goTo(day)}>{m.calendar.goToDate}</button>{/if}
        <button type="button" class="btn btn-primary" disabled={busy} onclick={() => (editing = { event: null, day })}><Icon name="plus" />{m.calendar.addHere}</button>
      {:else}<button type="button" class="btn btn-primary" onclick={() => (openDay = null)}>{m.common.close}</button>{/if}
    {/snippet}
  </Dialog>
{/if}

{#if picking && config}
  <Dialog title={m.calendar.chooseDate} size="sm" {busy} onClose={() => { picking = null; error = ''; }}>
    {#if error}<p class="notice mb-3" role="alert">{error}</p>{/if}
    <DateFields {config} bind:date={picking.date} />
    {#snippet footer()}
      <button type="button" class="btn" disabled={busy} onclick={() => { picking = null; error = ''; }}>{m.common.cancel}</button>
      <button type="button" class="btn btn-primary" disabled={busy || !validDate(config, picking!.date)} onclick={() => goTo($state.snapshot(picking!.date))}>{m.calendar.goToDate}</button>
    {/snippet}
  </Dialog>
{/if}

{#if editing && config}<CalendarEventDialog {campaignId} {config} event={editing.event} day={editing.day} onClose={() => (editing = null)} />{/if}
{#if editor && calendar}<CalendarEditor {campaignId} {calendar} {events} onClose={() => (editor = false)} />{/if}

<style>
  .arrived { padding: 0.875rem 1rem; border-radius: 0.75rem; background: var(--gold); color: var(--ink); }
</style>
