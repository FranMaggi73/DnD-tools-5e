<script lang="ts">
  import { m } from '$lib/i18n';
  import { dayText, monthName, occurrences, toDayNumber, weekdayIndex, weekdayName, type CalendarConfig, type CalendarEvent } from '$lib/rules/calendar';
  import Icon from './Icon.svelte';
  interface Props {
    config: CalendarConfig;
    events: CalendarEvent[];
    /** El día de hoy del mundo, en días corridos. */
    today: number;
    onPick: (day: number) => void;
  }

  let { config, events, today, onPick }: Props = $props();

  // Sin elegir otro, se ve el mes de hoy y lo sigue cuando avanza la fecha.
  let offset = $state(0);
  let base = $derived.by(() => {
    let before = 0;
    const total = config.months.reduce((sum, month) => sum + month.days, 0);
    const year = Math.floor(today / total) + 1;
    const index = config.months.findIndex(({ days }) => (before += days) > today % total);
    return (year - 1) * config.months.length + index;
  });
  $effect(() => { void today; offset = 0; });
  let shown = $derived(Math.max(0, base + offset));
  let year = $derived(Math.floor(shown / config.months.length) + 1);
  let month = $derived(config.months[shown % config.months.length]);
  let first = $derived(toDayNumber(config, { year, month: month.id, day: 1 }));
  let inMonth = $derived(occurrences(config, events, first, first + month.days - 1));
  let days = $derived(Array.from({ length: month.days }, (_, index) => {
    const number = first + index;
    return { number, day: index + 1, rows: inMonth.filter(({ start, end }) => start <= number && end >= number) };
  }));
  const short = (name: string) => [...name].slice(0, 3).join('');
</script>

<div class="flex items-center gap-1 px-1 pt-2 sm:px-3">
  <button type="button" class="btn-icon" aria-label={m.calendar.previousMonth} title={m.calendar.previousMonth} disabled={shown === 0} onclick={() => (offset -= 1)}><Icon name="left" /></button>
  <h2 class="min-w-0 flex-1 break-words text-center text-xl leading-tight" aria-live="polite">{m.calendar.monthYear(monthName(month), String(year))}</h2>
  <button type="button" class="btn-icon" aria-label={m.calendar.nextMonth} title={m.calendar.nextMonth} onclick={() => (offset += 1)}><Icon name="right" /></button>
</div>
{#if offset}<p class="text-center"><button type="button" class="btn" onclick={() => (offset = 0)}>{m.calendar.backToToday}</button></p>{/if}
<div class="scroller">
  <div class="days" style:--week={config.weekdays.length}>
    {#each config.weekdays as weekday (weekday.id)}
      <span class="head" title={weekdayName(weekday)}><span class="sr-only">{weekdayName(weekday)}</span><span class="sm:hidden" aria-hidden="true">{short(weekdayName(weekday))}</span><span class="wide" aria-hidden="true">{weekdayName(weekday)}</span></span>
    {/each}
    {#each days as { number, day, rows } (number)}
      <button type="button" class="day" class:today={number === today} style:grid-column-start={day === 1 ? weekdayIndex(config, number) + 1 : undefined} aria-current={number === today ? 'date' : undefined}
        aria-label={[dayText(config, number), number === today ? m.calendar.today : '', rows.length ? m.calendar.events(rows.length) : ''].filter(Boolean).join(m.calendar.separator)} onclick={() => onPick(number)}>
        <span class="number">{day}</span>
        {#if rows.length}
          <span class="dots" aria-hidden="true">{#each rows.slice(0, 3) as { event } (event.id)}<span class="dot" class:secret={event.secret}></span>{/each}</span>
          <span class="titles" aria-hidden="true">
            {#each rows.slice(0, 2) as { event } (event.id)}<span class="title" class:secret={event.secret}>{event.title}</span>{/each}
            {#if rows.length > 2}<span>{m.calendar.more(rows.length - 2)}</span>{/if}
          </span>
        {/if}
      </button>
    {/each}
  </div>
</div>

<style>
  /* Una semana de más de siete días no entra en el celular: se desplaza de costado, dentro de su recuadro. */
  .scroller { overflow-x: auto; padding: 0.5rem; }
  .days { display: grid; grid-template-columns: repeat(var(--week), minmax(2.75rem, 1fr)); gap: 2px; }
  .head { padding-block: 0.25rem; overflow: hidden; color: var(--ink-soft); font-size: 0.9375rem; text-align: center; text-overflow: ellipsis; white-space: nowrap; }
  .wide { display: none; }
  .day { display: flex; flex-direction: column; align-items: center; gap: 0.125rem; min-width: 0; min-height: 3rem; padding: 0.25rem; border: 1px solid var(--rule); border-radius: 0.375rem; background: var(--parchment-light); transition: background-color 0.15s; }
  .day:hover { background: #fff8e4; border-color: var(--ink); }
  .day:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
  .number { font-size: 1.0625rem; line-height: 1.3; }
  .today, .today:hover { border-color: var(--ink); background: var(--gold); }
  .today .number { font-weight: 800; }
  .dots { display: flex; gap: 0.1875rem; }
  .dot { width: 0.5rem; height: 0.5rem; border: 2px solid var(--hero); border-radius: 50%; background: var(--hero); }
  .dot.secret { border-color: var(--foe); background: transparent; }
  .titles { display: none; }
  @media (min-width: 640px) {
    .wide { display: inline; }
    .day { align-items: stretch; min-height: 5.5rem; padding: 0.25rem 0.375rem; text-align: left; }
    .dots { display: none; }
    .titles { display: flex; flex-direction: column; gap: 0.125rem; min-width: 0; font-size: 0.875rem; line-height: 1.25; }
    .title { overflow: hidden; padding: 0.0625rem 0.3125rem; border: 1px solid var(--hero); border-radius: 0.25rem; background: var(--hero); color: #fff; text-overflow: ellipsis; white-space: nowrap; }
    .title.secret { border: 1px dashed var(--foe); background: var(--parchment-light); color: var(--foe); }
  }
</style>
