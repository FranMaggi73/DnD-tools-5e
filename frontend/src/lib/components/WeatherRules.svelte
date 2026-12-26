<script lang="ts">
  import { m } from '$lib/i18n';
  import { WEATHER_RULES, type ExtremeWeather } from '$lib/rules/calendar';
  interface Props { kind: ExtremeWeather }

  // El resumen del SRD para un clima extremo. Es solo para leer: quien dirige decide si usa la regla.
  let { kind }: Props = $props();
  let rules = $derived(WEATHER_RULES[kind]);
</script>

<section class="panel mt-4 space-y-2" aria-labelledby="weather-rules">
  <h2 class="group-title font-body" id="weather-rules">{m.calendar.rules.title}</h2>
  {#if rules.length > 1}<p>{m.calendar.rules.composed}</p>{/if}
  {#each rules as rule (rule)}<p><strong class="block">{m.calendar.rules[rule].name}</strong>{m.calendar.rules[rule].text}</p>{/each}
  <p>{m.calendar.rules.decide}</p>
  <p class="text-ink-soft">{kind === 'heat' ? m.calendar.rules.water : m.calendar.rules.edition}</p>
  <a class="link inline-block py-2.5" href="/sources#srd-2024">{m.navigation.sources}</a>
</section>
