import type { IconName } from '$lib/components/Icon.svelte';
import type { WeatherKind } from '$lib/rules/calendar';

export const WEATHER_ICONS: Record<WeatherKind, IconName> = {
  clear: 'sun', heat: 'sun', cloudy: 'cloud', fog: 'fog', wind: 'wind', rain: 'rain', storm: 'storm', snow: 'snow', blizzard: 'snow', frost: 'snow', custom: 'spark'
};
