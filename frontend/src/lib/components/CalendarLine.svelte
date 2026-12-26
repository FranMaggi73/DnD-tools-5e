<script lang="ts">
  import { onSnapshot } from 'firebase/firestore';
  import { calendarRef, readCalendar, type WorldCalendar } from '$lib/api/calendar';
  import { m } from '$lib/i18n';
  import { dateText, seasonName, seasonOf, weatherText } from '$lib/rules/calendar';
  import { WEATHER_ICONS } from '$lib/utils/weatherIcons';
  import Icon from './Icon.svelte';
  interface Props {
    campaignId: string;
    isDM: boolean;
  }

  // La fecha, la estación y el clima en Inicio. Sin calendario, a quien dirige le ofrece crearlo y a un jugador no le muestra nada.
  let { campaignId, isDM }: Props = $props();
  let calendar = $state.raw<WorldCalendar | null>(null);
  let loaded = $state(false);
  let season = $derived(calendar && seasonOf(calendar.config, calendar.date));

  $effect(() => onSnapshot(calendarRef(campaignId), (entry) => {
    calendar = readCalendar(entry);
    // Sin conexión contesta la memoria, que no sabe si existe.
    loaded = entry.exists() || !entry.metadata.fromCache;
  }, (cause) => console.error('No se pudo leer el calendario:', cause)));
</script>

{#if calendar}
  <a href={`/campaigns/${campaignId}/calendar`} class="line">
    <Icon name={WEATHER_ICONS[calendar.weather.kind]} class="text-2xl" />
    <span class="min-w-0 flex-1 break-words"><strong class="block leading-tight">{dateText(calendar.config, calendar.date)}</strong>{[season ? seasonName(season) : '', weatherText(calendar.weather)].filter(Boolean).join(m.calendar.separator)}</span>
    <Icon name="right" />
  </a>
{:else if loaded && isDM}
  <a href={`/campaigns/${campaignId}/calendar`} class="line"><Icon name="calendar" class="text-2xl" /><span class="min-w-0 flex-1 break-words">{m.calendar.homeCreate}</span><Icon name="right" /></a>
{/if}

<style>
  .line { display: flex; align-items: center; gap: 0.75rem; min-height: 2.75rem; margin-bottom: 0.75rem; padding: 0.625rem 1rem; border: 1px solid color-mix(in srgb, var(--parchment) 45%, transparent); border-radius: 0.75rem; color: var(--parchment); font-size: 1.0625rem; }
  .line:hover { border-color: var(--parchment); background: color-mix(in srgb, var(--parchment) 10%, transparent); }
  .line:focus-visible { outline: 2px solid var(--parchment); outline-offset: 2px; }
</style>
