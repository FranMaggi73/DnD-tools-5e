<script lang="ts">
  import { m } from '$lib/i18n';
  import { LIMITS, monthName, type CalendarConfig, type WorldDate } from '$lib/rules/calendar';
  interface Props {
    config: CalendarConfig;
    date: WorldDate;
  }

  let { config, date = $bindable() }: Props = $props();
  let festivals = $derived(config.months.some(({ festival }) => festival));
  let days = $derived(config.months.find(({ id }) => id === date.month)?.days ?? LIMITS.monthDays);
</script>

<div class="grid grid-cols-[4.5rem_minmax(0,1fr)_5.5rem] gap-2">
  <label class="field">{m.calendar.day}<input type="number" inputmode="numeric" class="input" min="1" max={days} step="1" bind:value={date.day} aria-invalid={!(date.day >= 1 && date.day <= days)} /></label>
  <label class="field">{festivals ? m.calendar.monthOrFestival : m.calendar.month}
    <!-- Al pasar a un mes más corto, el día se corre al último. -->
    <select class="select" bind:value={date.month} onchange={() => (date.day = Math.min(date.day, days))}>{#each config.months as month (month.id)}<option value={month.id}>{monthName(month)}</option>{/each}</select>
  </label>
  <label class="field">{m.calendar.year}<input type="number" inputmode="numeric" class="input" min="1" max={LIMITS.year} step="1" bind:value={date.year} aria-invalid={!(date.year >= 1 && date.year <= LIMITS.year)} /></label>
</div>
