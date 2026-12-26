<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '$lib/api/api';
  import type { WorldCalendar } from '$lib/api/calendar';
  import { m } from '$lib/i18n';
  import { errorText } from '$lib/i18n/errors';
  import {
    carryOver, CLIMATES, daysWithoutSeason, displaced, dropMonth, LIMITS, monthName, newId, nextWeekday, plainMonths, realDate, resizeMonth, seasonName, storedName, toDayNumber, weekdayIndex,
    weekdayName, yearLength, type CalendarConfig, type CalendarEvent, type Month
  } from '$lib/rules/calendar';
  import Dialog from './Dialog.svelte';
  import Icon from './Icon.svelte';
  import Menu from './Menu.svelte';
  interface Props {
    campaignId: string;
    calendar: WorldCalendar;
    events: CalendarEvent[];
    onClose: () => void;
  }

  let { campaignId, calendar, events, onClose }: Props = $props();

  const before = untrack(() => calendar);
  // Los nombres del calendario genérico se editan ya escritos en el idioma de quien edita.
  let draft = $state<CalendarConfig>({
    ...before.config, months: before.config.months.map((month) => ({ ...month, name: monthName(month) })),
    weekdays: before.config.weekdays.map((weekday) => ({ ...weekday, name: weekdayName(weekday) })), seasons: before.config.seasons.map((season) => ({ ...season, name: seasonName(season) }))
  });
  let year = $state(before.date.year);
  let weekday = $state(before.config.weekdays[nextWeekday(before.config, toDayNumber(before.config, before.date))].id);
  let saving = $state(false);
  let error = $state('');
  let uncovered = $derived(daysWithoutSeason(draft));
  let moved = $derived(displaced(before.config, draft, events));
  let festivals = $derived(draft.months.length - plainMonths(draft).length);
  // En un festival fuera de la semana no hay día que decir: se elige el que sigue.
  const today = (config: CalendarConfig) => realDate(config, carryOver(before.config, config, before.date));
  const isOffWeek = (config: CalendarConfig) => weekdayIndex(config, toDayNumber(config, today(config))) === null;
  let offWeek = $derived(isOffWeek(draft));
  let named = $derived([...draft.months, ...draft.weekdays, ...draft.seasons].every(({ name }) => name.trim()));
  let valid = $derived(named && Number.isInteger(year) && year >= 1 && year <= LIMITS.year);
  const daysOf = (id: string) => draft.months.find((month) => month.id === id)?.days ?? 1;

  function move<T>(rows: T[], index: number, by: number): T[] {
    const next = [...rows];
    next.splice(index + by, 0, ...next.splice(index, 1));
    return next;
  }
  function removeMonth(id: string) {
    const after = dropMonth(draft, id);
    // Si hoy era ese festival, pasa al último día del mes anterior: el que seguía en la semana es el de mañana.
    if (offWeek && !isOffWeek(after) && toDayNumber(after, today(after)) > 0 && draft.months[0].id !== id) {
      const index = draft.weekdays.findIndex((entry) => entry.id === weekday);
      weekday = draft.weekdays.at(index - 1)!.id;
    }
    draft = after;
  }
  function addFestival(at: number) {
    draft.months.splice(at, 0, { id: newId(), name: m.calendar.newFestival, days: 1, festival: 'aside' });
  }
  function removeWeekday(id: string) {
    draft.weekdays = draft.weekdays.filter((entry) => entry.id !== id);
    if (weekday === id) weekday = draft.weekdays[0].id;
  }
  function addSeason() {
    const [first] = plainMonths(draft);
    draft.seasons.push({ id: newId(), name: m.calendar.newSeason, climate: 'mild', startMonth: first.id, startDay: 1, endMonth: first.id, endDay: first.days });
  }
  async function save() {
    if (saving || !valid) return;
    saving = true;
    error = '';
    const named = <T extends { id: string; name: string }>(group: 'weekdays' | 'seasons', rows: T[]) => rows.map((row) => ({ ...row, name: storedName(group, row.id, row.name) }));
    const months = draft.months.map((month) => ({ ...month, name: storedName(month.festival ? 'festivals' : 'months', month.id, month.name) }));
    try {
      await api.saveCalendarConfig(campaignId, { ...$state.snapshot(draft), months, weekdays: named('weekdays', draft.weekdays), seasons: named('seasons', draft.seasons) },
        { year, weekday: draft.weekdays.findIndex(({ id }) => id === weekday) });
      onClose();
    } catch (cause) {
      error = errorText(cause);
    } finally {
      saving = false;
    }
  }
</script>

{#snippet order(name: string, index: number, count: number, onMove: (by: number) => void, onRemove: (() => void) | null, onFestival?: () => void)}
  <Menu label={m.calendar.optionsOf(name)}>
    {#if index > 0}<button type="button" onclick={() => onMove(-1)}><Icon name="up" />{m.calendar.moveUp(name)}</button>{/if}
    {#if index < count - 1}<button type="button" onclick={() => onMove(1)}><Icon name="down" />{m.calendar.moveDown(name)}</button>{/if}
    {#if onFestival}<button type="button" onclick={onFestival}><Icon name="plus" />{m.calendar.addFestivalAfter(name)}</button>{/if}
    {#if onRemove}<button type="button" class="danger" onclick={onRemove}><Icon name="trash" />{m.calendar.remove(name)}</button>{/if}
  </Menu>
{/snippet}

{#snippet edge(label: string, season: CalendarConfig['seasons'][number], monthKey: 'startMonth' | 'endMonth', dayKey: 'startDay' | 'endDay')}
  <fieldset class="min-w-0">
    <legend class="font-medium">{label}</legend>
    <div class="mt-1 grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2">
      <input type="number" inputmode="numeric" class="input" aria-label={m.calendar.day} min="1" max={daysOf(season[monthKey])} step="1" value={season[dayKey]}
        onchange={(event) => { const input = event.currentTarget; season[dayKey] = Math.min(daysOf(season[monthKey]), Math.max(1, Math.round(input.valueAsNumber) || 1)); input.value = String(season[dayKey]); }} />
      <select class="select" aria-label={festivals ? m.calendar.monthOrFestival : m.calendar.month} bind:value={season[monthKey]} onchange={() => (season[dayKey] = Math.min(season[dayKey], daysOf(season[monthKey])))}>{#each draft.months as month (month.id)}<option value={month.id}>{month.name}</option>{/each}</select>
    </div>
  </fieldset>
{/snippet}

<Dialog title={m.calendar.editCalendar} size="lg" busy={saving} closeOnEscape={false} {onClose}>
  <div class="space-y-6">
    {#if error}<p class="notice" role="alert">{error}</p>{/if}
    <section>
      <h3 class="group-title">{m.calendar.now}</h3>
      <div class="grid grid-cols-2 items-end gap-3 sm:max-w-md">
        <label class="field">{m.calendar.currentYear}<input type="number" inputmode="numeric" class="input" min="1" max={LIMITS.year} step="1" bind:value={year} /></label>
        <label class="field">{offWeek ? m.calendar.afterFestival : m.calendar.todayIs}<select class="select" bind:value={weekday}>{#each draft.weekdays as entry (entry.id)}<option value={entry.id}>{entry.name}</option>{/each}</select></label>
      </div>
    </section>
    <section>
      <h3 class="group-title">{m.calendar.monthsAndFestivals}</h3>
      <p class="mb-2 text-ink-soft">{m.calendar.yearDays(yearLength(draft))} {m.calendar.festivalHelp}</p>
      <ul class="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
        {#each draft.months as month, index (month.id)}
          <li class="flex items-center gap-2" class:festival={month.festival}>
            <input type="text" class="input min-w-0 flex-1" aria-label={m.calendar.name} maxlength={LIMITS.name} bind:value={month.name} aria-invalid={!month.name.trim()} />
            <input type="number" inputmode="numeric" class="input w-[4.5rem]" aria-label="{m.calendar.monthDays}: {month.name}" title={m.calendar.monthDays} min="1" max={LIMITS.monthDays} step="1" value={month.days}
              onchange={(event) => { const input = event.currentTarget; draft = resizeMonth(draft, month.id, Math.round(input.valueAsNumber)); input.value = String(daysOf(month.id)); }} />
            {@render order(month.name, index, draft.months.length, (by) => (draft.months = move(draft.months, index, by)), month.festival || plainMonths(draft).length > 1 ? () => removeMonth(month.id) : null,
              festivals < LIMITS.festivals ? () => addFestival(index + 1) : undefined)}
            {#if month.festival}<label class="in-week flex min-h-11 items-center gap-3"><input type="checkbox" class="checkbox" checked={month.festival === 'week'} onchange={(event) => (month.festival = event.currentTarget.checked ? 'week' : 'aside')} />{m.calendar.inWeek}</label>{/if}
          </li>
        {/each}
      </ul>
      <div class="mt-3 flex flex-wrap gap-2">
        {#if plainMonths(draft).length < LIMITS.months}<button type="button" class="btn" onclick={() => draft.months.push({ id: newId(), name: m.calendar.newMonth, days: 30 })}><Icon name="plus" />{m.calendar.addMonth}</button>{/if}
        {#if festivals < LIMITS.festivals}<button type="button" class="btn" onclick={() => addFestival(draft.months.length)}><Icon name="plus" />{m.calendar.addFestival}</button>{/if}
      </div>
    </section>
    <section>
      <h3 class="group-title">{m.calendar.weekdays}</h3>
      <ul class="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
        {#each draft.weekdays as entry, index (entry.id)}
          <li class="flex items-center gap-2">
            <input type="text" class="input min-w-0 flex-1" aria-label={m.calendar.name} maxlength={LIMITS.name} bind:value={entry.name} aria-invalid={!entry.name.trim()} />
            {@render order(entry.name, index, draft.weekdays.length, (by) => (draft.weekdays = move(draft.weekdays, index, by)), draft.weekdays.length > 1 ? () => removeWeekday(entry.id) : null)}
          </li>
        {/each}
      </ul>
      {#if draft.weekdays.length < LIMITS.weekdays}<button type="button" class="btn mt-3" onclick={() => draft.weekdays.push({ id: newId(), name: m.calendar.newWeekday })}><Icon name="plus" />{m.calendar.addWeekday}</button>{/if}
    </section>
    <section>
      <h3 class="group-title">{m.calendar.seasons}</h3>
      {#if uncovered}<p class="mb-2 text-ink-soft">{m.calendar.uncovered(uncovered)}</p>{/if}
      <ul class="space-y-3">
        {#each draft.seasons as season (season.id)}
          <li class="panel space-y-3">
            <div class="flex items-end gap-2">
              <label class="field flex-[3]">{m.calendar.name}<input type="text" class="input" maxlength={LIMITS.name} bind:value={season.name} aria-invalid={!season.name.trim()} /></label>
              <label class="field flex-[2]">{m.calendar.climate}<select class="select" bind:value={season.climate}>{#each CLIMATES as climate}<option value={climate}>{m.calendar.climates[climate]}</option>{/each}</select></label>
              <button type="button" class="btn-icon shrink-0" aria-label={m.calendar.remove(season.name)} title={m.calendar.remove(season.name)} onclick={() => (draft.seasons = draft.seasons.filter(({ id }) => id !== season.id))}><Icon name="trash" /></button>
            </div>
            <div class="grid gap-3 sm:grid-cols-2">{@render edge(m.calendar.starts, season, 'startMonth', 'startDay')}{@render edge(m.calendar.ends, season, 'endMonth', 'endDay')}</div>
          </li>
        {/each}
      </ul>
      {#if draft.seasons.length < LIMITS.seasons}<button type="button" class="btn mt-3" onclick={addSeason}><Icon name="plus" />{m.calendar.addSeason}</button>{/if}
    </section>
  </div>
  {#snippet footer()}
    {#if !named || moved}<p class="!basis-full {named ? '' : 'field-error'}" role="status">{named ? m.calendar.displaced(moved) : m.calendar.nameMissing}</p>{/if}
    <button type="button" class="btn" onclick={onClose} disabled={saving}>{m.common.cancel}</button>
    <button type="button" class="btn btn-primary" onclick={save} disabled={saving || !valid}>{saving ? m.calendar.saving : m.calendar.save}</button>
  {/snippet}
</Dialog>

<style>
  /* Un festival ocupa las dos columnas: se ve que va entre dos meses. */
  .festival { grid-column: 1 / -1; flex-wrap: wrap; padding: 0.5rem 0.25rem; border: 1px solid var(--rule); border-radius: 0.5rem; background: color-mix(in srgb, var(--gold) 30%, var(--parchment-light)); }
  .in-week { flex-basis: 100%; }
</style>
