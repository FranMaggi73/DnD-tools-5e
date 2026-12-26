<script lang="ts">
  import { m } from '$lib/i18n';
  import { dayText, festivalsBeside, monthIndexOf, monthName, occurrences, plainMonths, toDayNumber, weekdayIndex, weekdayName, type CalendarConfig, type CalendarEvent, type Month, type Occurrence } from '$lib/rules/calendar';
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
  let months = $derived(plainMonths(config));
  let base = $derived(monthIndexOf(config, today));
  $effect(() => { void today; offset = 0; });
  let shown = $derived(Math.max(0, base + offset));
  let year = $derived(Math.floor(shown / months.length) + 1);
  let month = $derived(months[shown % months.length]);
  let first = $derived(toDayNumber(config, { year, month: month.id, day: 1 }));
  // Los festivales pegados al mes van en una franja, arriba o abajo: no son un casillero de la semana.
  let beside = $derived(festivalsBeside(config, first, first + month.days - 1));
  let days = $derived(daysFrom(first, month.days));
  function daysFrom(start: number, count: number) {
    const rows = occurrences(config, events, start, start + count - 1);
    return Array.from({ length: count }, (_, index) => {
      const number = start + index;
      return { number, day: index + 1, rows: rows.filter((row) => row.start <= number && row.end >= number) };
    });
  }
  const label = (number: number, rows: Occurrence[]) => [dayText(config, number), number === today ? m.calendar.today : '', rows.length ? m.calendar.events(rows.length) : ''].filter(Boolean).join(m.calendar.separator);
  const short = (name: string) => [...name].slice(0, 3).join('');
</script>

{#snippet marks(rows: Occurrence[])}
  {#if rows.length}
    <span class="dots" aria-hidden="true">{#each rows.slice(0, 3) as { event } (event.id)}<span class="dot" class:secret={event.secret}></span>{/each}</span>
    <span class="titles" aria-hidden="true">
      {#each rows.slice(0, 2) as { event } (event.id)}<span class="title" class:secret={event.secret}>{event.title}</span>{/each}
      {#if rows.length > 2}<span>{m.calendar.more(rows.length - 2)}</span>{/if}
    </span>
  {/if}
{/snippet}

{#snippet strip({ festival, start }: { festival: Month; start: number })}
  {@const days = daysFrom(start, festival.days)}
  <div class="strip" role="group" aria-label={monthName(festival)}>
    {#if festival.days === 1}
      <button type="button" class="day" class:today={start === today} aria-current={start === today ? 'date' : undefined} aria-label={label(start, days[0].rows)} onclick={() => onPick(start)}><span class="number">{monthName(festival)}</span>{@render marks(days[0].rows)}</button>
    {:else}
      <p class="break-words">{monthName(festival)}</p>
      <div class="strip-days">
        {#each days as { number, day, rows } (number)}<button type="button" class="day" class:today={number === today} aria-current={number === today ? 'date' : undefined} aria-label={label(number, rows)} onclick={() => onPick(number)}><span class="number">{day}</span>{@render marks(rows)}</button>{/each}
      </div>
    {/if}
  </div>
{/snippet}

<div class="flex items-center gap-1 px-1 pt-2 sm:px-3">
  <button type="button" class="btn-icon" aria-label={m.calendar.previousMonth} title={m.calendar.previousMonth} disabled={shown === 0} onclick={() => (offset -= 1)}><Icon name="left" /></button>
  <h2 class="min-w-0 flex-1 break-words text-center text-xl leading-tight" aria-live="polite">{m.calendar.monthYear(monthName(month), String(year))}</h2>
  <button type="button" class="btn-icon" aria-label={m.calendar.nextMonth} title={m.calendar.nextMonth} onclick={() => (offset += 1)}><Icon name="right" /></button>
</div>
{#if offset}<p class="text-center"><button type="button" class="btn" onclick={() => (offset = 0)}>{m.calendar.backToToday}</button></p>{/if}
{#if beside.before.length}<div class="strips">{#each beside.before as entry (entry.start)}{@render strip(entry)}{/each}</div>{/if}
<div class="scroller">
  <div class="days" style:--week={config.weekdays.length}>
    {#each config.weekdays as weekday (weekday.id)}
      <span class="head" title={weekdayName(weekday)}><span class="sr-only">{weekdayName(weekday)}</span><span class="sm:hidden" aria-hidden="true">{short(weekdayName(weekday))}</span><span class="wide" aria-hidden="true">{weekdayName(weekday)}</span></span>
    {/each}
    {#each days as { number, day, rows } (number)}
      <button type="button" class="day" class:today={number === today} style:grid-column-start={day === 1 ? (weekdayIndex(config, number) ?? 0) + 1 : undefined} aria-current={number === today ? 'date' : undefined} aria-label={label(number, rows)} onclick={() => onPick(number)}>
        <span class="number">{day}</span>
        {@render marks(rows)}
      </button>
    {/each}
  </div>
</div>
{#if beside.after.length}<div class="strips">{#each beside.after as entry (entry.start)}{@render strip(entry)}{/each}</div>{/if}

<style>
  /* Una semana de más de siete días no entra en el celular: se desplaza de costado, dentro de su recuadro. */
  .scroller { overflow-x: auto; padding: 0.5rem; }
  .days { display: grid; grid-template-columns: repeat(var(--week), minmax(2.75rem, 1fr)); gap: 2px; }
  .head { padding-block: 0.25rem; overflow: hidden; color: var(--ink-soft); font-size: 0.9375rem; text-align: center; text-overflow: ellipsis; white-space: nowrap; }
  .wide { display: none; }
  .day { display: flex; flex-direction: column; align-items: center; gap: 0.125rem; min-width: 0; min-height: 3rem; padding: 0.25rem; border: 1px solid var(--rule); border-radius: 0.375rem; background: var(--parchment-light); transition: background-color 0.15s; }
  .day:hover { background: #fff8e4; border-color: var(--ink); }
  .day:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
  .strips { display: grid; gap: 0.5rem; padding: 0.5rem; }
  .strip { min-width: 0; padding: 0.25rem; border: 1px solid var(--rule); border-radius: 0.5rem; background: color-mix(in srgb, var(--gold) 30%, var(--parchment-light)); text-align: center; }
  .strip .day { width: 100%; min-height: 2.75rem; text-align: center; }
  .strip-days { display: grid; grid-template-columns: repeat(auto-fit, minmax(2.75rem, 1fr)); gap: 2px; }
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
