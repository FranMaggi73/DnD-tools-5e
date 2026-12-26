import { m } from '$lib/i18n';

// El calendario del mundo del juego. Todas las cuentas pasan por un número de día corrido: el 0 es el primer día del
// año 1. Los años duran siempre lo mismo; no hay bisiestos.

/**
 * Un mes o un festival: los dos son tramos del año, en el orden en que pasan, y una fecha dice en cuál está. Un festival no
 * pertenece a ningún mes. Con `aside` sus días quedan fuera de la semana: el siguiente sigue donde había quedado.
 */
export interface Month { id: string; name: string; days: number; festival?: 'aside' | 'week' }
export interface Weekday { id: string; name: string }
export const CLIMATES = ['cold', 'cool', 'mild', 'hot', 'wet', 'dry'] as const;
export type Climate = (typeof CLIMATES)[number];
/** Incluye el primer y el último día. Si termina antes de empezar, cruza el año. */
export interface Season { id: string; name: string; climate: Climate; startMonth: string; startDay: number; endMonth: string; endDay: number }
export interface CalendarConfig {
  /** Un nombre vacío es el del calendario genérico: se muestra en el idioma de quien mira. */
  months: Month[];
  weekdays: Weekday[];
  /** Qué día de la semana es el primer día del año 1. */
  weekdayShift: number;
  seasons: Season[];
}
export interface WorldDate { year: number; month: string; day: number }
export const COMMON_WEATHERS = ['clear', 'cloudy', 'fog', 'breeze', 'warm', 'rain', 'snow', 'frost'] as const;
/** Los que tienen una regla del SRD para mostrarle a quien dirige. */
export const EXTREME_WEATHERS = ['heat', 'freeze', 'downpour', 'snowfall', 'wind', 'storm', 'blizzard'] as const;
export type ExtremeWeather = (typeof EXTREME_WEATHERS)[number];
export const WEATHERS = [...COMMON_WEATHERS, ...EXTREME_WEATHERS] as const;
export type WeatherKind = (typeof WEATHERS)[number] | 'custom';
/** `text` va solo con `custom`: lo escribe quien dirige. */
export interface Weather { kind: WeatherKind; text: string }
export interface CalendarEvent extends WorldDate {
  id: string;
  title: string;
  text: string;
  /** Cuántos días dura, contando el primero. */
  length: number;
  yearly: boolean;
  /** Lo ve solo quien dirige. No se guarda con el evento: lo dice el documento en el que está. */
  secret: boolean;
}
/** Un evento que llegó y que quien dirige todavía no marcó como visto. */
export interface Arrival { id: string; year: number }
/** Una vez que pasa un evento, en días corridos. */
export interface Occurrence { event: CalendarEvent; start: number; end: number }

export const LIMITS = { months: 24, festivals: 24, monthDays: 100, weekdays: 10, seasons: 8, year: 99999, name: 40, title: 100, text: 1000, length: 999, weather: 60, step: 99999, stored: 250000 };

const isMap = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
const whole = (value: unknown, min: number, max: number, fallback: number) => (typeof value === 'number' && Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : fallback);
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const isId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(value);
const mod = (value: number, size: number) => ((value % size) + size) % size;
const parse = (value: unknown): unknown => { if (typeof value !== 'string') return value; try { return JSON.parse(value); } catch { return null; } };
export const newId = () => crypto.randomUUID().slice(0, 13);

// ----- El calendario -----

export function defaultConfig(): CalendarConfig {
  const season = (id: string, climate: Climate, startMonth: string, endMonth: string): Season => ({ id, name: '', climate, startMonth, startDay: 1, endMonth, endDay: 30 });
  return {
    months: Array.from({ length: 12 }, (_, index): Month => ({ id: `m${index + 1}`, name: '', days: 30 }))
      .flatMap((month): Month[] => (month.id === 'm6' ? [month, { id: 'f1', name: '', days: 1, festival: 'aside' }] : month.id === 'm12' ? [month, { id: 'f2', name: '', days: 2, festival: 'aside' }] : [month])),
    weekdays: Array.from({ length: 7 }, (_, index) => ({ id: `d${index + 1}`, name: '' })),
    weekdayShift: 0,
    seasons: [season('spring', 'mild', 'm3', 'm5'), season('summer', 'hot', 'm6', 'm8'), season('autumn', 'cool', 'm9', 'm11'), season('winter', 'cold', 'm12', 'm2')]
  };
}
type NameGroup = 'months' | 'festivals' | 'weekdays' | 'seasons';
const defaults = (group: NameGroup, id: string): string => {
  const names = m.calendar.defaults[group] as Record<string, string>;
  return Object.hasOwn(names, id) ? names[id] : '';
};
export const monthName = (month: Month) => month.name || defaults(month.festival ? 'festivals' : 'months', month.id) || '—';
export const weekdayName = (weekday: Weekday) => weekday.name || defaults('weekdays', weekday.id) || '—';
export const seasonName = (season: Season) => season.name || defaults('seasons', season.id) || '—';
/** Lo que se guarda de un nombre escrito: si es el del calendario genérico, nada, así cada quien lo lee en su idioma. */
export const storedName = (group: NameGroup, id: string, name: string) => (text(name, LIMITS.name) === defaults(group, id) ? '' : text(name, LIMITS.name));

/** Lo guardado, o lo que trae una copia. Lo que esté mal se corrige: siempre devuelve un calendario que se puede usar. */
export function readConfig(source: unknown): CalendarConfig {
  const value = parse(source);
  const base = defaultConfig();
  if (!isMap(value)) return base;
  const rows = (entry: unknown, max: number) => {
    const seen = new Set<string>();
    return (Array.isArray(entry) ? entry : []).filter((row): row is Record<string, any> => isMap(row) && isId(row.id) && !seen.has(row.id) && !!seen.add(row.id)).slice(0, max);
  };
  // Lo guardado antes de que hubiera festivales no trae `festival`: son todos meses.
  const left = { month: LIMITS.months, festival: LIMITS.festivals };
  const months = rows(value.months, LIMITS.months + LIMITS.festivals)
    .map((row): Month => ({ id: row.id, name: text(row.name, LIMITS.name), days: whole(row.days, 1, LIMITS.monthDays, row.festival ? 1 : 30), ...(row.festival ? { festival: row.festival === 'week' ? 'week' : 'aside' } : {}) }))
    .filter(({ festival }) => left[festival ? 'festival' : 'month']-- > 0);
  if (!months.some(({ festival }) => !festival)) return base;
  const weekdays = rows(value.weekdays, LIMITS.weekdays).map((row): Weekday => ({ id: row.id, name: text(row.name, LIMITS.name) }));
  const daysOf = (id: string) => months.find((month) => month.id === id)?.days ?? 0;
  const seasons = rows(value.seasons, LIMITS.seasons).filter((row) => daysOf(row.startMonth) && daysOf(row.endMonth)).map((row): Season => ({
    id: row.id, name: text(row.name, LIMITS.name), climate: CLIMATES.includes(row.climate) ? row.climate : 'mild',
    startMonth: row.startMonth, startDay: whole(row.startDay, 1, daysOf(row.startMonth), 1), endMonth: row.endMonth, endDay: whole(row.endDay, 1, daysOf(row.endMonth), daysOf(row.endMonth))
  }));
  const week = weekdays.length ? weekdays : base.weekdays;
  return { months, weekdays: week, weekdayShift: whole(value.weekdayShift, 0, week.length - 1, 0), seasons };
}

// ----- Cuentas de fechas -----

export const yearLength = (config: CalendarConfig) => config.months.reduce((total, month) => total + month.days, 0);
const lastDay = (config: CalendarConfig) => LIMITS.year * yearLength(config) - 1;
/** Un día que el mes ya no tiene cae en el último: así un evento del 31 se sigue viendo si el mes pasa a tener 30. */
function dayOfYear(config: CalendarConfig, month: string, day: number) {
  let before = 0;
  for (const entry of config.months) {
    if (entry.id === month) return before + Math.min(entry.days, Math.max(1, day)) - 1;
    before += entry.days;
  }
  return 0;
}
export const toDayNumber = (config: CalendarConfig, date: WorldDate) => (date.year - 1) * yearLength(config) + dayOfYear(config, date.month, date.day);
export function fromDayNumber(config: CalendarConfig, number: number): WorldDate {
  const total = yearLength(config);
  const wanted = Math.min(lastDay(config), Math.max(0, number));
  let rest = wanted % total;
  for (const { id, days } of config.months) {
    if (rest < days) return { year: Math.floor(wanted / total) + 1, month: id, day: rest + 1 };
    rest -= days;
  }
  throw new Error('unreachable');
}
/** La misma fecha, pero que exista: con un mes y un día de este calendario. */
export const realDate = (config: CalendarConfig, date: WorldDate) => fromDayNumber(config, toDayNumber(config, date));
/** Si lo escrito es una fecha de este calendario, sin corregir nada. */
export const validDate = (config: CalendarConfig, { year, month, day }: WorldDate) =>
  Number.isInteger(year) && year >= 1 && year <= LIMITS.year && Number.isInteger(day) && day >= 1 && config.months.some((entry) => entry.id === month && day <= entry.days);
/** Avanza o, con un número negativo, retrocede. No pasa del primer día del año 1. */
export const moveDate = (config: CalendarConfig, date: WorldDate, days: number) => fromDayNumber(config, toDayNumber(config, date) + days);

/** El mes o el festival de ese día. */
export const placeOf = (config: CalendarConfig, number: number) => { const { month } = fromDayNumber(config, number); return config.months.find(({ id }) => id === month)!; };
/** Cuántos días de los que cuentan para la semana hubo antes de ese. */
function weekDaysBefore(config: CalendarConfig, number: number) {
  const total = yearLength(config);
  let rest = mod(number, total), inYear = 0, before = 0;
  for (const { days, festival } of config.months) {
    if (festival === 'aside') { rest -= Math.min(days, Math.max(0, rest)); continue; }
    inYear += days;
    before += Math.min(days, Math.max(0, rest));
    rest -= Math.min(days, Math.max(0, rest));
  }
  return Math.floor(number / total) * inYear + before;
}
/** El día de la semana de ese día o, si está fuera de la semana, el del primero que sigue. */
export const nextWeekday = (config: CalendarConfig, number: number) => mod(weekDaysBefore(config, number) + config.weekdayShift, config.weekdays.length);
/** Nada para el día de un festival que no cuenta para la semana. */
export const weekdayIndex = (config: CalendarConfig, number: number) => (placeOf(config, number).festival === 'aside' ? null : nextWeekday(config, number));
/** El desplazamiento con el que esa fecha, o la primera que sigue si está fuera de la semana, cae en ese día. */
export const shiftFor = (config: CalendarConfig, date: WorldDate, weekday: number) => mod(weekday - weekDaysBefore(config, toDayNumber(config, date)), config.weekdays.length);
/** Cuántos días hay hasta el mismo día de la semana que viene, con los festivales que haya en el medio. */
export function daysToNextWeek(config: CalendarConfig, number: number) {
  const target = weekDaysBefore(config, number) + config.weekdays.length;
  let next = number + config.weekdays.length;
  while (next < lastDay(config) && (weekDaysBefore(config, next) < target || placeOf(config, next).festival === 'aside')) next++;
  return next - number;
}

/** Los festivales que van pegados antes o después de unos días, con el número de su primer día. Al final del año sigue con el que viene. */
export function festivalsBeside(config: CalendarConfig, first: number, last: number) {
  const before: { festival: Month; start: number }[] = [], after: typeof before = [];
  for (let day = first - 1; day >= 0;) { const festival = placeOf(config, day); if (!festival.festival) break; day -= festival.days; before.unshift({ festival, start: day + 1 }); }
  for (let day = last + 1; day <= lastDay(config);) { const festival = placeOf(config, day); if (!festival.festival) break; after.push({ festival, start: day }); day += festival.days; }
  return { before, after };
}
/** El mes que se abre para ver un día, contando desde el primero del año 1. El de un festival es el que pasó antes. */
export function monthIndexOf(config: CalendarConfig, number: number) {
  const { year, month } = fromDayNumber(config, number);
  const until = config.months.slice(0, config.months.findIndex(({ id }) => id === month) + 1);
  return Math.max(0, (year - 1) * plainMonths(config).length + plainMonths({ months: until }).length - 1);
}
export const plainMonths = ({ months }: Pick<CalendarConfig, 'months'>) => months.filter(({ festival }) => !festival);

function inSeason(config: CalendarConfig, season: Season, day: number) {
  const start = dayOfYear(config, season.startMonth, season.startDay);
  const end = dayOfYear(config, season.endMonth, season.endDay);
  return start <= end ? day >= start && day <= end : day >= start || day <= end;
}
/** Si dos se pisan, vale la primera de la lista. Un festival que quedó entre dos estaciones sigue en la que venía. */
function seasonAt(config: CalendarConfig, day: number): Season | null {
  const found = config.seasons.find((season) => inSeason(config, season, day));
  if (found) return found;
  const place = placeOf(config, day);
  return place.festival ? seasonAt(config, mod(dayOfYear(config, place.id, 1) - 1, yearLength(config))) : null;
}
export const seasonOf = (config: CalendarConfig, date: WorldDate) => seasonAt(config, dayOfYear(config, date.month, date.day));
export const daysWithoutSeason = (config: CalendarConfig) => Array.from({ length: yearLength(config) }, (_, day) => day).filter((day) => !seasonAt(config, day)).length;

// ----- Clima -----

const ODDS: Record<Climate, Partial<Record<WeatherKind, number>>> = {
  cold: { snow: 5, cloudy: 4, frost: 4, clear: 3, breeze: 1, fog: 1, freeze: 1, snowfall: 1, blizzard: 1 },
  cool: { cloudy: 4, rain: 4, breeze: 4, clear: 3, fog: 2, wind: 1, downpour: 1, storm: 1 },
  mild: { clear: 6, cloudy: 4, rain: 4, breeze: 2, fog: 1, downpour: 1, storm: 1 },
  hot: { clear: 7, warm: 5, cloudy: 3, breeze: 1, heat: 2, storm: 1 },
  wet: { rain: 6, cloudy: 4, fog: 2, clear: 1, breeze: 1, downpour: 2, storm: 2 },
  dry: { clear: 7, warm: 3, breeze: 3, cloudy: 1, heat: 2, wind: 2 }
};
/**
 * Qué reglas del SRD resumir con cada clima. Los textos están en `m.calendar.rules`; nada se aplica solo.
 *
 * SRD 5.2.1 (reglas de 2024, CC-BY-4.0), «Environmental Effects», p. 195; en la edición oficial en español, p. 214:
 * - `cold`: «Extreme Cold». `heat`: «Extreme Heat». `precipitation`: «Heavy Precipitation». `wind`: «Strong Wind».
 * SRD 5.1 (reglas de 2014, CC-BY-4.0): no tiene ninguna de esas cuatro. Para el calor solo cambia cuánta agua hace falta:
 * - `water`: «Water», p. 87.
 * https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf
 * https://media.dndbeyond.com/compendium-images/srd/5.2/SP_SRD_CC_v5.2.1.pdf
 * https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1.pdf
 *
 * Ninguno de los dos tiene una regla para la tormenta ni para la ventisca: se muestran las de lo que traen.
 */
export const WEATHER_RULES: Record<ExtremeWeather, ('cold' | 'heat' | 'precipitation' | 'wind')[]> = {
  heat: ['heat'], freeze: ['cold'], downpour: ['precipitation'], snowfall: ['precipitation'], wind: ['wind'], storm: ['precipitation', 'wind'], blizzard: ['precipitation', 'wind', 'cold']
};
export const isExtreme = (kind: WeatherKind): kind is ExtremeWeather => EXTREME_WEATHERS.includes(kind as ExtremeWeather);
/** `except` es el clima que ya había: sortear otra vez siempre cambia algo. */
export function rollWeather(climate: Climate, random = Math.random(), except?: WeatherKind): Weather {
  const odds = Object.entries(ODDS[climate]).filter(([kind]) => kind !== except) as [WeatherKind, number][];
  let left = random * odds.reduce((total, [, weight]) => total + weight, 0);
  for (const [kind, weight] of odds) if ((left -= weight) < 0) return { kind, text: '' };
  return { kind: odds[0][0], text: '' };
}
/** El clima sorteado de una fecha. Sale siempre igual: si se avanza por error y se vuelve, el día sigue como estaba. */
export function weatherFor(seed: string, config: CalendarConfig, date: WorldDate): Weather {
  let hash = 2166136261;
  for (const letter of `${seed}/${toDayNumber(config, date)}`) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  return rollWeather(seasonOf(config, date)?.climate ?? 'mild', ((hash ^ (hash >>> 16)) >>> 0) / 4294967296);
}
export function readWeather(value: unknown): Weather {
  const kind = isMap(value) ? value.kind : '';
  const own = isMap(value) ? text(value.text, LIMITS.weather) : '';
  if (kind === 'custom' && own) return { kind, text: own };
  return { kind: WEATHERS.includes(kind) ? kind : 'clear', text: '' };
}
export const weatherText = (weather: Weather) => (weather.kind === 'custom' ? weather.text : m.calendar.weathers[weather.kind]);

// ----- Eventos -----

export function readEvents(source: unknown, secret: boolean): CalendarEvent[] {
  const value = parse(source);
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : []).flatMap((row): CalendarEvent[] => {
    if (!isMap(row) || !isId(row.id) || seen.has(row.id) || !isId(row.month)) return [];
    const event = cleanEvent({ ...row, secret } as CalendarEvent);
    if (!event.title) return [];
    seen.add(row.id);
    return [event];
  });
}
/** Deja un evento dentro de lo permitido. */
export const cleanEvent = (event: CalendarEvent): CalendarEvent => ({
  id: event.id, title: text(event.title, LIMITS.title), text: text(event.text, LIMITS.text), year: whole(event.year, 1, LIMITS.year, 1), month: event.month,
  day: whole(event.day, 1, LIMITS.monthDays, 1), length: whole(event.length, 1, LIMITS.length, 1), yearly: event.yearly === true, secret: event.secret === true
});
export const encodeEvents = (events: CalendarEvent[]) => JSON.stringify(events.map(({ secret, ...event }) => event));

function occurrence(config: CalendarConfig, event: CalendarEvent, year = event.year): Occurrence {
  const start = toDayNumber(config, { ...event, year });
  // Uno anual que dure más que el año se pisaría a sí mismo.
  const length = event.yearly ? Math.min(event.length, yearLength(config)) : event.length;
  return { event, start, end: start + length - 1 };
}
const byStart = (a: Occurrence, b: Occurrence) => a.start - b.start || b.end - a.end || (a.event.id < b.event.id ? -1 : 1);
const yearOf = (config: CalendarConfig, number: number) => Math.floor(number / yearLength(config)) + 1;

/** Todo lo que pasa entre dos días, también lo que empezó antes y sigue. Uno anual se repite desde su año en adelante. */
export function occurrences(config: CalendarConfig, events: CalendarEvent[], from: number, to: number): Occurrence[] {
  return events.flatMap((event) => {
    if (!event.yearly) return [occurrence(config, event)];
    const first = Math.max(event.year, yearOf(config, from) - 1);
    return Array.from({ length: Math.max(0, yearOf(config, to) - first + 1) }, (_, index) => occurrence(config, event, first + index));
  }).filter(({ start, end }) => start <= to && end >= from).sort(byStart);
}
/** Los que empiezan después de un día y hasta otro. De uno anual que pasó varias veces va solo la última. */
export function arrivals(config: CalendarConfig, events: CalendarEvent[], after: number, upTo: number): Occurrence[] {
  return events.flatMap((event) => {
    const year = yearOf(config, upTo);
    const starts = (event.yearly ? [year, year - 1].filter((entry) => entry >= event.year) : [event.year]).map((entry) => occurrence(config, event, entry));
    return starts.find(({ start }) => start > after && start <= upTo) ?? [];
  }).sort(byStart);
}
/** Lo próximo que empieza después de ese día. */
export function upcoming(config: CalendarConfig, events: CalendarEvent[], today: number, max: number): Occurrence[] {
  const year = yearOf(config, today);
  return events.flatMap((event) => {
    const years = event.yearly ? [Math.max(event.year, year), Math.max(event.year, year + 1)] : [event.year];
    return years.map((entry) => occurrence(config, event, entry)).find(({ start }) => start > today) ?? [];
  }).sort(byStart).slice(0, max);
}

// ----- Avisos a quien dirige -----

export function readArrivals(source: unknown): Arrival[] {
  const value = parse(source);
  return (Array.isArray(value) ? value : []).filter((row) => isMap(row) && isId(row.id) && Number.isInteger(row.year)).map(({ id, year }) => ({ id, year }));
}
/** Los avisos pendientes con sus fechas. Los de un evento borrado se van solos. */
export const pendingArrivals = (config: CalendarConfig, events: CalendarEvent[], pending: Arrival[]): Occurrence[] =>
  pending.flatMap(({ id, year }) => { const event = events.find((entry) => entry.id === id); return event ? [occurrence(config, event, event.yearly ? year : event.year)] : []; }).sort(byStart);
/** Los avisos después de cambiar la fecha: al avanzar se suman los que llegaron; al retroceder se van los que quedaron adelante. */
export function nextArrivals(config: CalendarConfig, events: CalendarEvent[], pending: Arrival[], from: number, to: number): Arrival[] {
  const fresh = arrivals(config, events, from, to);
  const kept = pendingArrivals(config, events, pending).filter(({ start, event }) => start <= to && !fresh.some((entry) => entry.event.id === event.id));
  return [...kept, ...fresh].map(({ event, start }) => ({ id: event.id, year: yearOf(config, start) }));
}

// ----- Cambiar el calendario -----

/** A dónde va lo que estaba en un mes o en un festival que se sacó: al final del anterior o, si no queda ninguno antes, al principio del que sigue. */
function moveOut(before: CalendarConfig, after: CalendarConfig, month: string): { month: string; day: number } | null {
  if (after.months.some(({ id }) => id === month)) return null;
  const index = before.months.findIndex(({ id }) => id === month);
  const left = (rows: Month[]) => rows.map(({ id }) => after.months.find((entry) => entry.id === id)).find((entry) => !!entry);
  const previous = left(before.months.slice(0, Math.max(0, index)).reverse());
  if (previous) return { month: previous.id, day: previous.days };
  return { month: (left(before.months.slice(index + 1)) ?? after.months[0]).id, day: 1 };
}
/** Pasa una fecha o un evento al calendario nuevo. Un día que ya no existe se deja: vuelve a su lugar si el mes se alarga. */
export function carryOver<T extends WorldDate>(before: CalendarConfig, after: CalendarConfig, date: T): T {
  const moved = moveOut(before, after, date.month);
  return moved ? { ...date, ...moved } : date;
}
/** Cuántos eventos se van a ver en otra fecha con el calendario nuevo. */
export const displaced = (before: CalendarConfig, after: CalendarConfig, events: CalendarEvent[]) => events.filter((event) => {
  const month = after.months.find(({ id }) => id === event.month);
  const previous = before.months.find(({ id }) => id === event.month);
  return !month || Math.min(event.day, month.days) !== Math.min(event.day, previous?.days ?? event.day);
}).length;
/** Las estaciones después de sacar un mes o un festival: se acortan. La que entraba entera ahí queda de un solo día. Un mes tiene que quedar. */
export function dropMonth(config: CalendarConfig, id: string): CalendarConfig {
  const after = { ...config, months: config.months.filter((month) => month.id !== id) };
  if (!plainMonths(after).length) return config;
  const index = config.months.findIndex((month) => month.id === id);
  const place = moveOut(config, after, id);
  if (!place) return config;
  const next = config.months[index + 1] ?? after.months[0];
  const previous = config.months[index - 1] ?? after.months[after.months.length - 1];
  return {
    ...after,
    seasons: config.seasons.map((season) => {
      const starts = season.startMonth === id, ends = season.endMonth === id;
      if (starts && ends) return { ...season, startMonth: place.month, startDay: place.day, endMonth: place.month, endDay: place.day };
      return { ...season, ...(starts ? { startMonth: next.id, startDay: 1 } : {}), ...(ends ? { endMonth: previous.id, endDay: previous.days } : {}) };
    })
  };
}
/** Cambia los días de un mes o de un festival. La estación que terminaba el último día lo sigue haciendo. */
export function resizeMonth(config: CalendarConfig, id: string, value: number): CalendarConfig {
  const days = whole(value, 1, LIMITS.monthDays, config.months.find((month) => month.id === id)?.days ?? 30);
  const before = config.months.find((month) => month.id === id)?.days ?? days;
  return {
    ...config, months: config.months.map((month) => (month.id === id ? { ...month, days } : month)),
    seasons: config.seasons.map((season) => ({
      ...season, startDay: season.startMonth === id ? Math.min(days, season.startDay) : season.startDay,
      endDay: season.endMonth === id ? (season.endDay >= before ? days : Math.min(days, season.endDay)) : season.endDay
    }))
  };
}

// ----- Textos -----

const monthOf = (config: CalendarConfig, date: WorldDate) => config.months.find(({ id }) => id === date.month) ?? config.months[0];
const monthText = (config: CalendarConfig, date: WorldDate) => monthName(monthOf(config, date));
export function dateText(config: CalendarConfig, date: WorldDate) {
  const { festival, days } = monthOf(config, date);
  if (!festival) return m.calendar.date(String(date.day), monthText(config, date), String(date.year));
  return days === 1 ? m.calendar.monthYear(monthText(config, date), String(date.year)) : m.calendar.festivalDate(String(date.day), monthText(config, date), String(date.year));
}
export const dayText = (config: CalendarConfig, number: number) => dateText(config, fromDayNumber(config, number));
export function whenText(config: CalendarConfig, { start, end }: Occurrence): string {
  if (start === end) return dayText(config, start);
  const [from, to] = [fromDayNumber(config, start), fromDayNumber(config, end)];
  const [first, last] = [monthOf(config, from), monthOf(config, to)];
  // El festival entero se dice con su nombre solo.
  if (first.festival && first === last && end - start === first.days - 1) return m.calendar.monthYear(monthName(first), String(from.year));
  if (from.year !== to.year || first.festival || last.festival) return m.calendar.range(dateText(config, from), dateText(config, to));
  return m.calendar.rangeInYear(String(from.day), monthText(config, from), String(to.day), monthText(config, to), String(to.year));
}
