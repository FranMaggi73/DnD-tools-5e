<script lang="ts">
  import { onSnapshot } from 'firebase/firestore';
  import { api } from '$lib/api/api';
  import { calendarRef, readCalendar, type WorldCalendar } from '$lib/api/calendar';
  import { m } from '$lib/i18n';
  import { dateText, seasonName, seasonOf, weatherText } from '$lib/rules/calendar';
  import { WEATHER_ICONS } from '$lib/utils/weatherIcons';
  import Icon from './Icon.svelte';
  interface Props {
    campaignId: string;
    isDM: boolean;
    /** Un renglón chico para la Mesa: quien dirige puede pasar el día desde ahí. */
    compact?: boolean;
  }

  // La fecha, la estación y el clima en Inicio. Sin calendario, a quien dirige le ofrece crearlo y a un jugador no le muestra nada.
  let { campaignId, isDM, compact = false }: Props = $props();
  let calendar = $state.raw<WorldCalendar | null>(null);
  let loaded = $state(false);
  let busy = $state(false);
  let failed = $state(false);
  async function advance() {
    if (busy) return;
    busy = true;
    failed = false;
    try { await api.changeDate(campaignId, { days: 1 }); } catch { failed = true; } finally { busy = false; }
  }
  let season = $derived(calendar && seasonOf(calendar.config, calendar.date));

  $effect(() => onSnapshot(calendarRef(campaignId), (entry) => {
    calendar = readCalendar(entry);
    // Sin conexión contesta la memoria, que no sabe si existe.
    loaded = entry.exists() || !entry.metadata.fromCache;
  }, (cause) => console.error('No se pudo leer el calendario:', cause)));
</script>

{#if compact}
  {#if calendar}
    <p class="thin">
      <a href={`/campaigns/${campaignId}/calendar`}><Icon name={WEATHER_ICONS[calendar.weather.kind]} class="text-xl" /><span><strong>{dateText(calendar.config, calendar.date)}</strong>{[season ? seasonName(season) : '', weatherText(calendar.weather)].filter(Boolean).map((text) => m.calendar.separator + text).join('')}</span></a>
      {#if isDM}<button type="button" class="btn-icon" disabled={busy} aria-label={m.calendar.oneDay} title={m.calendar.oneDay} onclick={advance}><Icon name="right" /></button>{/if}
    </p>
    {#if failed}<p class="notice mb-2" role="alert">{m.table.dayFailed}</p>{/if}
  {/if}
{:else if calendar}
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
  .thin { display: flex; align-items: center; gap: 0.25rem; min-width: 0; color: var(--parchment); }
  .thin a { display: flex; align-items: center; gap: 0.5rem; min-width: 0; min-height: 2.75rem; padding-inline: 0.25rem; border-radius: 0.5rem; line-height: 1.2; }
  .thin span { min-width: 0; overflow-wrap: anywhere; }
  .thin a:hover { text-decoration: underline; text-underline-offset: 0.2em; }
  .thin a:focus-visible { outline: 2px solid var(--parchment); }
  .line:focus-visible { outline: 2px solid var(--parchment); outline-offset: 2px; }
</style>
