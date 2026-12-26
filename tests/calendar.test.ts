import { afterEach, describe, expect, test } from 'vitest';
import { setLocale } from '../frontend/src/lib/i18n';
import {
  arrivals, carryOver, dateText, daysWithoutSeason, defaultConfig, displaced, dropMonth, encodeEvents, fromDayNumber, monthName, moveDate, nextArrivals, occurrences, pendingArrivals, readConfig,
  readEvents, readWeather, realDate, resizeMonth, rollWeather, seasonOf, shiftFor, storedName, toDayNumber, upcoming, validDate, weatherFor, weekdayIndex, whenText, yearLength, CLIMATES,
  type CalendarConfig, type CalendarEvent, type WorldDate
} from '../frontend/src/lib/rules/calendar';

const config = defaultConfig();
/** Un año corto y desparejo: 10 + 5 + 20 días, con semana de 4. */
const odd: CalendarConfig = readConfig({
  months: [{ id: 'a', name: 'Alba', days: 10 }, { id: 'b', name: 'Bruma', days: 5 }, { id: 'c', name: 'Ceniza', days: 20 }], weekdays: ['w', 'x', 'y', 'z'].map((id) => ({ id, name: id })), weekdayShift: 1,
  seasons: [{ id: 's1', name: 'Seca', climate: 'dry', startMonth: 'a', startDay: 4, endMonth: 'b', endDay: 5 }, { id: 's2', name: 'Fría', climate: 'cold', startMonth: 'c', startDay: 11, endMonth: 'a', endDay: 3 }]
});
const on = (year: number, month: string, day: number): WorldDate => ({ year, month, day });
const event = (id: string, date: WorldDate, more: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title: id, text: '', length: 1, yearly: false, secret: false, ...date, ...more });
const span = (rows: { event: CalendarEvent; start: number; end: number }[], of = config) => rows.map(({ event: { id }, start, end }) => [id, dateText(of, fromDayNumber(of, start)), end - start + 1]);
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
