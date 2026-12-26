import { afterEach, describe, expect, test } from 'vitest';
import { setLocale } from '../frontend/src/lib/i18n';
import {
  arrivals, carryOver, dateText, daysToNextWeek, daysWithoutSeason, defaultConfig, displaced, dropMonth, encodeEvents, festivalsBeside, fromDayNumber, isExtreme, monthIndexOf, monthName, moveDate, nextWeekday, nextArrivals, occurrences, pendingArrivals, readConfig,
  readEvents, readWeather, realDate, resizeMonth, rollWeather, seasonOf, shiftFor, storedName, toDayNumber, upcoming, validDate, weatherFor, weekdayIndex, whenText, yearLength, CLIMATES,
  EXTREME_WEATHERS, WEATHER_RULES, WEATHERS, type CalendarConfig, type CalendarEvent, type Month, type WorldDate
} from '../frontend/src/lib/rules/calendar';

/** Tal como lo guardaba la versión sin festivales: 12 meses de 30 días. Todo lo que no habla de festivales se prueba con él. */
const SAVED = JSON.stringify({
  months: Array.from({ length: 12 }, (_, index) => ({ id: `m${index + 1}`, name: '', days: 30 })), weekdays: Array.from({ length: 7 }, (_, index) => ({ id: `d${index + 1}`, name: '' })), weekdayShift: 0,
  seasons: [['spring', 'mild', 'm3', 'm5'], ['summer', 'hot', 'm6', 'm8'], ['autumn', 'cool', 'm9', 'm11'], ['winter', 'cold', 'm12', 'm2']].map(([id, climate, startMonth, endMonth]) => ({ id, name: '', climate, startMonth, startDay: 1, endMonth, endDay: 30 }))
});
const config = readConfig(SAVED);
/** Un año corto y desparejo: 10 + 5 + 20 días, con semana de 4. */
const odd: CalendarConfig = readConfig({
  months: [{ id: 'a', name: 'Alba', days: 10 }, { id: 'b', name: 'Bruma', days: 5 }, { id: 'c', name: 'Ceniza', days: 20 }], weekdays: ['w', 'x', 'y', 'z'].map((id) => ({ id, name: id })), weekdayShift: 1,
  seasons: [{ id: 's1', name: 'Seca', climate: 'dry', startMonth: 'a', startDay: 4, endMonth: 'b', endDay: 5 }, { id: 's2', name: 'Fría', climate: 'cold', startMonth: 'c', startDay: 11, endMonth: 'a', endDay: 3 }]
});
const on = (year: number, month: string, day: number): WorldDate => ({ year, month, day });
const event = (id: string, date: WorldDate, more: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title: id, text: '', length: 1, yearly: false, secret: false, ...date, ...more });
const span = (rows: { event: CalendarEvent; start: number; end: number }[], of = config) => rows.map(({ event: { id }, start, end }) => [id, dateText(of, fromDayNumber(of, start)), end - start + 1]);
const dayTextOf = (of: CalendarConfig, day: number) => dateText(of, fromDayNumber(of, day));
afterEach(() => setLocale('es'));

describe('Fechas', () => {
  test('cada día tiene su número y vuelve a la misma fecha', () => {
    for (const calendar of [config, odd]) for (let day = 0; day < yearLength(calendar) * 3; day++) expect(toDayNumber(calendar, fromDayNumber(calendar, day))).toBe(day);
    expect(fromDayNumber(odd, 0)).toEqual(on(1, 'a', 1));
    expect(fromDayNumber(odd, 34)).toEqual(on(1, 'c', 20));
    expect(fromDayNumber(odd, 35)).toEqual(on(2, 'a', 1));
  });
  test('avanzar cambia de mes y de año', () => {
    expect(moveDate(config, on(3, 'm4', 30), 1)).toEqual(on(3, 'm5', 1));
    expect(moveDate(config, on(3, 'm12', 30), 1)).toEqual(on(4, 'm1', 1));
    expect(moveDate(config, on(3, 'm12', 25), 7)).toEqual(on(4, 'm1', 2));
    expect(moveDate(odd, on(1, 'a', 10), 6)).toEqual(on(1, 'c', 1));
    expect(moveDate(config, on(3, 'm2', 9), 360 * 5)).toEqual(on(8, 'm2', 9));
  });
  test('retroceder también, y se detiene en el primer día', () => {
    expect(moveDate(config, on(3, 'm5', 1), -1)).toEqual(on(3, 'm4', 30));
    expect(moveDate(config, on(4, 'm1', 1), -1)).toEqual(on(3, 'm12', 30));
    expect(moveDate(odd, on(2, 'a', 1), -21)).toEqual(on(1, 'b', 5));
    expect(moveDate(config, on(1, 'm1', 3), -50)).toEqual(on(1, 'm1', 1));
    expect(moveDate(config, on(99999, 'm12', 30), 1)).toEqual(on(99999, 'm12', 30));
  });
  test('la semana sigue de largo entre meses y años', () => {
    expect([0, 1, 3, 4].map((day) => weekdayIndex(odd, day))).toEqual([1, 2, 0, 1]);
    expect(weekdayIndex(odd, toDayNumber(odd, on(2, 'a', 1)))).toBe((weekdayIndex(odd, 34) + 1) % 4);
    const date = on(7, 'b', 2);
    for (const weekday of [0, 1, 2, 3]) expect(weekdayIndex({ ...odd, weekdayShift: shiftFor(odd, date, weekday) }, toDayNumber(odd, date))).toBe(weekday);
  });
  test('un día que no existe cae en el último del mes', () => {
    expect(realDate(odd, on(2, 'b', 31))).toEqual(on(2, 'b', 5));
    expect([on(2, 'b', 5), on(2, 'b', 6), on(0, 'b', 1), on(2, 'q', 1), on(2, 'b', 1.5), { ...on(2, 'b', 1), year: null as any }].map((date) => validDate(odd, date))).toEqual([true, false, false, false, false, false]);
  });
});

describe('Estaciones y clima', () => {
  test('una estación puede cruzar el año', () => {
    const names = (rows: WorldDate[], of = config) => rows.map((date) => seasonOf(of, date)?.id);
    expect(names([on(1, 'm11', 30), on(1, 'm12', 1), on(1, 'm12', 30), on(2, 'm1', 1), on(2, 'm2', 30), on(2, 'm3', 1)])).toEqual(['autumn', 'winter', 'winter', 'winter', 'winter', 'spring']);
    expect(names([on(1, 'c', 10), on(1, 'c', 11), on(1, 'c', 20), on(2, 'a', 3), on(2, 'a', 4), on(2, 'b', 5)], odd)).toEqual([undefined, 's2', 's2', 's2', 's1', 's1']);
    expect([daysWithoutSeason(config), daysWithoutSeason(odd)]).toEqual([0, 10]);
  });
  test('el clima sale de la estación, y el de una fecha es siempre el mismo', () => {
    const seen = (climate: (typeof CLIMATES)[number]) => new Set(Array.from({ length: 200 }, (_, index) => rollWeather(climate, index / 200).kind));
    expect(seen('cold').has('snow')).toBe(true); expect(seen('hot').has('snow')).toBe(false); expect(seen('cold').has('heat')).toBe(false);
    for (const climate of CLIMATES) for (let index = 0; index < 100; index++) expect(rollWeather(climate, index / 100, 'clear').kind).not.toBe('clear');
    const winter = Array.from({ length: 90 }, (_, day) => weatherFor('mesa', config, moveDate(config, on(4, 'm12', 1), day)).kind);
    expect(winter).toEqual(Array.from({ length: 90 }, (_, day) => weatherFor('mesa', config, moveDate(config, on(4, 'm12', 1), day)).kind));
    expect(winter.filter((kind) => kind === 'snow').length).toBeGreaterThan(8);
    expect(winter).not.toContain('heat'); expect(new Set(winter).size).toBeGreaterThan(4);
  });
  test('lo guardado mal vuelve a un clima conocido', () => {
    expect([readWeather({ kind: 'custom', text: ' Lluvia de ceniza ' }), readWeather({ kind: 'custom', text: '' }), readWeather({ kind: 'rana' }), readWeather({ kind: 'fog', text: 'x' })])
      .toEqual([{ kind: 'custom', text: 'Lluvia de ceniza' }, { kind: 'clear', text: '' }, { kind: 'clear', text: '' }, { kind: 'fog', text: '' }]);
  });
});

describe('Eventos', () => {
  const fair = event('feria', on(3, 'm9', 28), { length: 5, yearly: true });
  const night = event('noche', on(3, 'm12', 29), { length: 4, yearly: true });
  const duel = event('duelo', on(4, 'm1', 2));
  const all = [fair, night, duel];
  const between = (from: WorldDate, to: WorldDate) => span(occurrences(config, all, toDayNumber(config, from), toDayNumber(config, to)));
  test('uno largo se ve en los dos meses, y uno anual cruza el año', () => {
    expect(between(on(3, 'm9', 1), on(3, 'm9', 30))).toEqual([['feria', '28 de Mesa Llena, año 3', 5]]);
    expect(between(on(3, 'm10', 1), on(3, 'm10', 30))).toEqual([['feria', '28 de Mesa Llena, año 3', 5]]);
    expect(between(on(3, 'm10', 3), on(3, 'm10', 30))).toEqual([]);
    expect(between(on(4, 'm1', 1), on(4, 'm1', 30))).toEqual([['noche', '29 de Noche Honda, año 3', 4], ['duelo', '2 de Hogar Blanco, año 4', 1]]);
    expect(between(on(3, 'm1', 1), on(3, 'm1', 30))).toEqual([]);
    expect(between(on(9, 'm9', 30), on(9, 'm9', 30))).toEqual([['feria', '28 de Mesa Llena, año 9', 5]]);
    expect(between(on(2, 'm9', 28), on(2, 'm9', 30))).toEqual([]);
  });
  test('uno anual que dura más que el año no se pisa', () => {
    const always = event('siempre', on(1, 'a', 3), { length: 900, yearly: true });
    for (let day = 40; day < 80; day++) expect(occurrences(odd, [always], day, day)).toHaveLength(1);
  });
  test('avanzar de golpe avisa todo lo que empezó en el medio, una vez cada uno', () => {
    const come = (from: WorldDate, to: WorldDate) => span(arrivals(config, all, toDayNumber(config, from), toDayNumber(config, to))).map(([id, when]) => [id, when]);
    expect(come(on(3, 'm9', 27), on(3, 'm9', 28))).toEqual([['feria', '28 de Mesa Llena, año 3']]);
    expect(come(on(3, 'm9', 28), on(3, 'm10', 5))).toEqual([]);
    expect(come(on(3, 'm9', 20), on(4, 'm1', 20)).map(([id]) => id)).toEqual(['feria', 'noche', 'duelo']);
    expect(come(on(4, 'm2', 1), on(9, 'm1', 1))).toEqual([['feria', '28 de Mesa Llena, año 8'], ['noche', '29 de Noche Honda, año 8']]);
  });
  test('los avisos se juntan, y al retroceder se van los que quedaron adelante', () => {
    const go = (pending: any, from: WorldDate, to: WorldDate) => nextArrivals(config, all, pending, toDayNumber(config, from), toDayNumber(config, to));
    const first = go([], on(3, 'm9', 27), on(3, 'm9', 28));
    const second = go(first, on(3, 'm9', 28), on(4, 'm1', 3));
    expect(second).toEqual([{ id: 'feria', year: 3 }, { id: 'noche', year: 3 }, { id: 'duelo', year: 4 }]);
    expect(go(second, on(4, 'm1', 3), on(4, 'm1', 1)).map(({ id }) => id)).toEqual(['feria', 'noche']);
    expect(go(second, on(4, 'm1', 3), on(3, 'm9', 1))).toEqual([]);
    expect(go(second, on(4, 'm1', 3), on(4, 'm9', 28)).map(({ id, year }) => `${id} ${year}`)).toEqual(['noche 3', 'duelo 4', 'feria 4']);
    expect(pendingArrivals(config, [duel], second).map((row) => row.event.id)).toEqual(['duelo']);
  });
  test('lo que viene, en orden', () => {
    expect(span(upcoming(config, all, toDayNumber(config, on(3, 'm12', 29)), 5)).map(([id, when]) => [id, when])).toEqual([['duelo', '2 de Hogar Blanco, año 4'], ['feria', '28 de Mesa Llena, año 4'], ['noche', '29 de Noche Honda, año 4']]);
    expect(upcoming(config, all, toDayNumber(config, on(5, 'm1', 1)), 1)).toHaveLength(1);
  });
  test('lo guardado se lee igual, y lo dañado no rompe el resto', () => {
    expect(readEvents(encodeEvents(all), false)).toEqual(all);
    expect(encodeEvents([{ ...duel, secret: true }])).not.toContain('secret');
    const rows = readEvents([{ ...duel, day: 900, length: -3, year: 'x' }, null, 5, { ...duel, title: 'repetido' }, { id: 'mal id', month: 'm1', title: 'a' }, { ...duel, id: 'vacio', title: '  ' }], true);
    expect(rows).toEqual([{ ...duel, day: 100, year: 1, secret: true }]);
    for (const broken of ['{', 'null', undefined, 4]) expect(readEvents(broken, false)).toEqual([]);
  });
});

describe('Cambiar el calendario', () => {
  const rows = [event('fin', on(2, 'c', 20)), event('bruma', on(2, 'b', 3)), event('alba', on(2, 'a', 10))];
  test('al sacar un mes sus eventos pasan al vecino y no se pierde ninguno', () => {
    const after = dropMonth(odd, 'b');
    expect(displaced(odd, after, rows)).toBe(1);
    expect(rows.map((row) => carryOver(odd, after, row)).map(({ id, year, month, day }) => [id, year, month, day])).toEqual([['fin', 2, 'c', 20], ['bruma', 2, 'a', 10], ['alba', 2, 'a', 10]]);
    const first = dropMonth(odd, 'a');
    expect(carryOver(odd, first, rows[2])).toMatchObject({ year: 2, month: 'b', day: 1 });
    const last = readConfig({ ...odd, months: [{ id: 'nuevo', name: 'Nuevo', days: 8 }], seasons: [] });
    expect(rows.map((row) => carryOver(odd, last, row).month)).toEqual(['nuevo', 'nuevo', 'nuevo']);
  });
  test('al acortar un mes el evento se corre, y si se alarga vuelve a su día', () => {
    const short = resizeMonth(odd, 'c', 12);
    expect(displaced(odd, short, rows)).toBe(1);
    expect(span(occurrences(short, rows, 0, 200), short).map(([id, when]) => `${id}: ${when}`)).toContain('fin: 12 de Ceniza, año 2');
    expect(span(occurrences(resizeMonth(short, 'c', 25), rows, 0, 200), resizeMonth(short, 'c', 25)).map(([id, when]) => `${id}: ${when}`)).toContain('fin: 20 de Ceniza, año 2');
  });
  test('las estaciones acompañan los cambios de los meses', () => {
    expect(resizeMonth(odd, 'b', 9).seasons[0]).toMatchObject({ endMonth: 'b', endDay: 9 });
    expect(resizeMonth(odd, 'c', 6).seasons[1]).toMatchObject({ startMonth: 'c', startDay: 6 });
    expect(dropMonth(odd, 'b').seasons[0]).toMatchObject({ startMonth: 'a', endMonth: 'a', endDay: 10 });
    expect(dropMonth(odd, 'c').seasons[1]).toMatchObject({ startMonth: 'a', startDay: 1, endMonth: 'a', endDay: 3 });
    expect(daysWithoutSeason(dropMonth(config, 'm12'))).toBe(0);
    expect(dropMonth({ ...odd, months: [odd.months[0]] }, 'a').months).toHaveLength(1);
  });
  test('un calendario dañado se puede usar igual', () => {
    for (const broken of ['', '{}', '[]', null, { months: [] }]) expect(readConfig(broken)).toEqual(defaultConfig());
    const fixed = readConfig({ months: [{ id: 'a', days: 5000 }, { id: 'a', days: 3 }, { id: 'b', days: -1 }], weekdays: 'no', weekdayShift: 99, seasons: [{ id: 's', climate: 'x', startMonth: 'a', startDay: 500, endMonth: 'b' }, { id: 't', startMonth: 'q', endMonth: 'a' }] });
    expect(fixed.months.map(({ days }) => days)).toEqual([100, 1]);
    expect(fixed.weekdays).toHaveLength(7); expect(fixed.weekdayShift).toBe(6);
    expect(fixed.seasons).toEqual([{ id: 's', name: '', climate: 'mild', startMonth: 'a', startDay: 100, endMonth: 'b', endDay: 1 }]);
    expect(readConfig(JSON.stringify(odd))).toEqual(odd);
  });
});

describe('Festivales', () => {
  const fest = (id: string, days = 1, festival: Month['festival'] = 'aside'): Month => ({ id, name: id, days, festival });
  /** 12 meses de 30 días, semana de 10 y 5 festivales de un día: uno al principio, uno al final y tres entre meses. */
  const long: CalendarConfig = readConfig({
    months: [fest('inicio'), ...Array.from({ length: 12 }, (_, index) => ({ id: `m${index + 1}`, name: `Mes ${index + 1}`, days: 30 })).flatMap((month, index) => [month, ...([2, 5, 8].includes(index) ? [fest(`f${index + 1}`)] : [])]), fest('cierre')],
    weekdays: Array.from({ length: 10 }, (_, index) => ({ id: `d${index}`, name: `d${index}` })), weekdayShift: 0, seasons: [{ id: 's', name: 'Todo', climate: 'mild', startMonth: 'm1', startDay: 1, endMonth: 'm12', endDay: 30 }]
  });
  const weekday = (of: CalendarConfig, date: WorldDate) => weekdayIndex(of, toDayNumber(of, date));

  test('un año de 12 meses de 30 días, semana de 10 y 5 festivales tiene 365 días', () => {
    expect(yearLength(long)).toBe(365);
    for (let day = 0; day < 365 * 4; day++) expect(toDayNumber(long, fromDayNumber(long, day))).toBe(day);
    // Los festivales no corren la semana: el día 1 de cada mes de cada año cae en el mismo.
    for (const year of [1, 2, 3, 500, 99999]) for (let month = 1; month <= 12; month++) for (const day of [1, 10, 11, 30]) expect(weekday(long, on(year, `m${month}`, day))).toBe((day - 1) % 10);
    for (const id of ['inicio', 'f3', 'f6', 'f9', 'cierre']) expect(weekday(long, on(7, id, 1))).toBeNull();
  });
  test('se pasa por ellos avanzando y retrocediendo, también al cambiar de año', () => {
    const walk = (from: WorldDate, steps: number, by: number) => Array.from({ length: steps }, (_, index) => moveDate(long, from, (index + 1) * by)).map((date) => `${date.year} ${date.month} ${date.day} ${weekday(long, date) ?? '-'}`);
    expect(walk(on(4, 'm3', 29), 4, 1)).toEqual(['4 m3 30 9', '4 f3 1 -', '4 m4 1 0', '4 m4 2 1']);
    expect(walk(on(4, 'm4', 2), 4, -1)).toEqual(['4 m4 1 0', '4 f3 1 -', '4 m3 30 9', '4 m3 29 8']);
    expect(walk(on(4, 'm12', 30), 4, 1)).toEqual(['4 cierre 1 -', '5 inicio 1 -', '5 m1 1 0', '5 m1 2 1']);
    expect(walk(on(5, 'm1', 1), 3, -1)).toEqual(['5 inicio 1 -', '4 cierre 1 -', '4 m12 30 9']);
    expect(moveDate(long, on(4, 'f3', 1), 365 * 3)).toEqual(on(7, 'f3', 1));
    expect(moveDate(long, on(1, 'm1', 1), -9)).toEqual(on(1, 'inicio', 1));
  });
  test('uno de varios días puede contar para la semana o no', () => {
    const between = (festival: Month['festival']) => ({ ...odd, months: [odd.months[0], fest('fiesta', 6, festival), ...odd.months.slice(1)] });
    const days = (of: CalendarConfig) => Array.from({ length: 10 }, (_, index) => weekday(of, moveDate(of, on(3, 'a', 9), index)));
    const start = (of: CalendarConfig) => weekday(of, on(3, 'a', 9))!;
    const aside = between('aside'), counted = between('week');
    expect(days(aside)).toEqual([start(aside), (start(aside) + 1) % 4, null, null, null, null, null, null, (start(aside) + 2) % 4, (start(aside) + 3) % 4]);
    expect(days(counted)).toEqual(Array.from({ length: 10 }, (_, index) => (start(counted) + index) % 4));
    // Los que no cuentan dejan cada fecha en el mismo día de la semana que sin festival; con los que cuentan, el año se corre.
    for (let day = 0; day < 35 * 5; day++) expect(weekday(aside, fromDayNumber(odd, day))).toBe(weekdayIndex(odd, day));
    expect(weekday(counted, on(2, 'a', 1))).toBe((weekday(counted, on(1, 'a', 1))! + 41) % 4);
    for (const of of [aside, counted]) for (const date of [on(7, 'b', 2), on(7, 'fiesta', 3)]) for (const wanted of [0, 1, 2, 3])
      expect(nextWeekday({ ...of, weekdayShift: shiftFor(of, date, wanted) }, toDayNumber(of, date))).toBe(wanted);
  });
  test('una semana después cae en el mismo día de la semana', () => {
    for (let day = 0; day < 800; day++) { const next = day + daysToNextWeek(long, day); expect(weekdayIndex(long, next)).toBe(nextWeekday(long, day)); expect(next - day).toBeLessThan(14); }
    expect(daysToNextWeek(long, toDayNumber(long, on(2, 'm3', 25)))).toBe(11);
    for (const day of [0, 100]) expect(daysToNextWeek(config, day)).toBe(7);
    expect(moveDate(long, on(99999, 'm12', 30), daysToNextWeek(long, toDayNumber(long, on(99999, 'm12', 30))))).toEqual(on(99999, 'cierre', 1));
  });
  test('uno entre dos estaciones sigue en la que venía, salvo que otra lo nombre', () => {
    const of = defaultConfig();
    expect(yearLength(of)).toBe(363); expect(daysWithoutSeason(of)).toBe(0); expect(daysWithoutSeason(long)).toBe(0);
    expect([on(1, 'm6', 30), on(1, 'f1', 1), on(1, 'm12', 30), on(1, 'f2', 2)].map((date) => seasonOf(of, date)?.id)).toEqual(['summer', 'summer', 'winter', 'winter']);
    const edge = { ...of, months: [...of.months.slice(0, 5), fest('justo', 2), ...of.months.slice(5)] };
    expect(seasonOf(edge, on(1, 'justo', 2))?.id).toBe('spring');
    const named = { ...edge, seasons: edge.seasons.map((season) => (season.id === 'summer' ? { ...season, startMonth: 'justo', startDay: 2 } : season)) };
    expect([seasonOf(named, on(1, 'justo', 1))?.id, seasonOf(named, on(1, 'justo', 2))?.id]).toEqual(['spring', 'summer']);
    expect(seasonOf({ ...long, seasons: [] }, on(1, 'f3', 1))).toBeNull();
    expect(WEATHERS).toContain(weatherFor('mesa', of, on(3, 'f1', 1)).kind);
  });
  test('un evento puede caer, durar y repetirse en uno', () => {
    const rows = [event('baile', on(2, 'f6', 1), { yearly: true, length: 3 }), event('puente', on(2, 'm6', 29), { length: 4 }), event('año nuevo', on(2, 'cierre', 1), { yearly: true, length: 2 })];
    expect(occurrences(long, rows, toDayNumber(long, on(2, 'f6', 1)), toDayNumber(long, on(2, 'f6', 1))).map((row) => [row.event.id, whenText(long, row)])).toEqual([['puente', '29 de Mes 6 al 1 de Mes 7, año 2'], ['baile', 'f6, año 2 al 2 de Mes 7, año 2']]);
    expect(occurrences(long, rows, toDayNumber(long, on(8, 'inicio', 1)), toDayNumber(long, on(8, 'm1', 1))).map((row) => whenText(long, row))).toEqual(['cierre, año 7 al inicio, año 8']);
    expect(arrivals(long, rows, toDayNumber(long, on(5, 'm6', 30)), toDayNumber(long, on(5, 'm7', 1))).map((row) => row.event.id)).toEqual(['baile']);
    expect(upcoming(long, rows, toDayNumber(long, on(5, 'f6', 1)), 2).map((row) => dayTextOf(long, row.start))).toEqual(['cierre, año 5', 'f6, año 6']);
  });
  test('al borrar uno no se pierde ningún evento, y las estaciones que lo nombraban se acomodan', () => {
    const rows = [event('a', on(2, 'f6', 1)), event('b', on(2, 'inicio', 1), { yearly: true }), event('c', on(2, 'm7', 4))];
    const moved = (id: string) => { const after = dropMonth(long, id); return [displaced(long, after, rows), ...rows.map((row) => carryOver(long, after, row)).map(({ month, day }) => `${month} ${day}`)]; };
    expect(moved('f6')).toEqual([1, 'm6 30', 'inicio 1', 'm7 4']);
    expect(moved('inicio')).toEqual([1, 'f6 1', 'm1 1', 'm7 4']);
    const named = { ...long, seasons: [{ ...long.seasons[0], startMonth: 'inicio', endMonth: 'cierre', endDay: 1 }] };
    expect(dropMonth(dropMonth(named, 'inicio'), 'cierre').seasons[0]).toMatchObject({ startMonth: 'm1', startDay: 1, endMonth: 'm12', endDay: 30 });
    // Un año de solo festivales no tendría qué mostrar.
    const one = readConfig({ months: [{ id: 'a', days: 3 }, fest('x')] });
    expect(dropMonth(one, 'a')).toBe(one); expect(dropMonth(one, 'x').months).toHaveLength(1);
  });
  test('en la vista del mes quedan pegados al de antes y al de después', () => {
    const beside = (of: CalendarConfig, year: number, id: string) => {
      const first = toDayNumber(of, on(year, id, 1)); const { before, after } = festivalsBeside(of, first, first + 29);
      return [before, after].map((rows) => rows.map(({ festival, start }) => { const { year, month, day } = fromDayNumber(of, start); expect(month).toBe(festival.id); return `${year} ${month} ${day}`; }));
    };
    expect(beside(long, 1, 'm1')).toEqual([['1 inicio 1'], []]); expect(beside(long, 2, 'm1')).toEqual([['1 cierre 1', '2 inicio 1'], []]);
    expect(beside(long, 2, 'm3')).toEqual([[], ['2 f3 1']]); expect(beside(long, 2, 'm12')).toEqual([[], ['2 cierre 1', '3 inicio 1']]);
    expect(beside(long, 99999, 'm12')).toEqual([[], ['99999 cierre 1']]); expect(beside(defaultConfig(), 1, 'm12')).toEqual([[], ['1 f2 1']]); expect(beside(config, 1, 'm12')).toEqual([[], []]);
    expect([on(1, 'inicio', 1), on(1, 'm1', 1), on(1, 'f3', 1), on(1, 'm4', 1), on(2, 'inicio', 1), on(2, 'm1', 1)].map((date) => monthIndexOf(long, toDayNumber(long, date)))).toEqual([0, 0, 2, 3, 11, 12]);
  });
  test('lo guardado sin festivales sigue igual, y uno dañado se corrige', () => {
    expect(JSON.stringify(readConfig(SAVED))).toBe(SAVED);
    for (let day = 0; day < 800; day++) expect(weekdayIndex(config, day)).toBe(day % 7);
    expect(JSON.stringify(readConfig(JSON.stringify(long)))).toBe(JSON.stringify(long));
    expect(readConfig({ months: [fest('x')] })).toEqual(defaultConfig());
    expect(readConfig({ months: [{ id: 'a', name: 'A', days: 5 }, { id: 'x', name: 'X', days: 500, festival: 'rana' }, { id: 'y', name: 'Y', festival: true }] }).months).toEqual([{ id: 'a', name: 'A', days: 5 }, fest('x', 100), fest('y')].map((row) => ({ ...row, name: row.id.toUpperCase() })));
    const many = readConfig({ months: [...Array.from({ length: 40 }, (_, index) => fest(`x${index}`)), { id: 'a', name: 'A', days: 5 }] });
    expect(many.months.filter(({ festival }) => festival)).toHaveLength(24);
  });
  test('la fecha de uno se dice con su nombre, en los cuatro idiomas', async () => {
    const of = defaultConfig(); const seen: string[][] = [];
    for (const code of ['en', 'es', 'pt-BR', 'zh-Hans'] as const) { await setLocale(code); seen.push([dateText(of, on(3, 'f1', 1)), dateText(of, on(3, 'f2', 2))]); }
    expect(seen).toEqual([['Lantern Night, year 3', 'Open Doors, day 2, year 3'], ['Noche de Faroles, año 3', 'Puertas Abiertas, día 2, año 3'], ['Noite de Lanternas, ano 3', 'Portas Abertas, dia 2, ano 3'], ['3 年提灯夜', '3 年敞门节第 2 天']]);
    await setLocale('es');
    expect(whenText(of, occurrences(of, [event('x', on(1, 'f2', 1), { length: 2 })], 0, 400)[0])).toBe('Puertas Abiertas, año 1');
    expect([storedName('festivals', 'f1', 'Noche de Faroles'), storedName('festivals', 'f1', 'Vigilia')]).toEqual(['', 'Vigilia']);
  });
});

describe('Clima extremo', () => {
  test('solo los extremos tienen regla: ni la nieve, ni la helada, ni la lluvia comunes', () => {
    expect(WEATHERS.filter(isExtreme)).toEqual([...EXTREME_WEATHERS]);
    for (const kind of ['clear', 'snow', 'frost', 'rain', 'breeze', 'warm', 'fog', 'custom'] as const) expect(isExtreme(kind)).toBe(false);
    expect(WEATHER_RULES.freeze).toEqual(['cold']); expect(WEATHER_RULES.snowfall).toEqual(['precipitation']); expect(WEATHER_RULES.storm).toEqual(['precipitation', 'wind']);
  });
  test('es menos frecuente que el común en todos los climas', () => {
    for (const climate of CLIMATES) {
      const share = Array.from({ length: 1000 }, (_, index) => rollWeather(climate, index / 1000).kind).filter(isExtreme).length / 1000;
      expect(share, climate).toBeGreaterThan(0); expect(share, climate).toBeLessThan(0.25);
    }
  });
  test('los climas que ya estaban guardados se siguen leyendo', () => {
    for (const kind of ['clear', 'cloudy', 'fog', 'wind', 'rain', 'storm', 'snow', 'blizzard', 'frost', 'heat'] as const) expect(readWeather({ kind, text: '' }).kind).toBe(kind);
    // Las reglas publicadas aceptan hasta 20 caracteres.
    for (const kind of WEATHERS) expect(kind.length).toBeLessThanOrEqual(20);
  });
});

test('el calendario genérico se lee en el idioma de cada persona hasta que alguien le cambia el nombre', async () => {
  const seen: string[] = [];
  for (const code of ['en', 'es', 'pt-BR', 'zh-Hans'] as const) { await setLocale(code); seen.push(dateText(config, on(1492, 'm10', 5))); }
  expect(seen).toEqual(['Redleaf 5, year 1492', '5 de Hoja Roja, año 1492', '5 de Folha Vermelha, ano 1492', '1492 年红叶月 5 日']);
  await setLocale('es');
  expect([storedName('months', 'm10', ' Hoja Roja '), storedName('months', 'm10', 'Otoñal'), storedName('months', 'otro', 'Hoja Roja')]).toEqual(['', 'Otoñal', 'Hoja Roja']);
  expect(monthName({ id: 'm10', name: 'Otoñal', days: 30 })).toBe('Otoñal');
  expect(whenText(config, occurrences(config, [event('x', on(1, 'm1', 30), { length: 3 })], 0, 50)[0])).toBe('30 de Hogar Blanco al 2 de Primer Deshielo, año 1');
  expect(whenText(config, occurrences(config, [event('x', on(1, 'm12', 30), { length: 3 })], 350, 370)[0])).toBe('30 de Noche Honda, año 1 al 2 de Hogar Blanco, año 2');
});
