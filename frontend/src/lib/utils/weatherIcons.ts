import type { IconName } from '$lib/components/Icon.svelte';
import type { WeatherKind } from '$lib/rules/calendar';

export const WEATHER_ICONS: Record<WeatherKind, IconName> = {
  clear: 'sun', heat: 'sun', cloudy: 'cloud', fog: 'fog', breeze: 'wind', wind: 'wind', warm: 'sun', rain: 'rain', downpour: 'rain', storm: 'storm', snow: 'snow', snowfall: 'snow', blizzard: 'snow', frost: 'snow', freeze: 'snow', custom: 'spark'
};
