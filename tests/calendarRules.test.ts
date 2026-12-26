import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { calendarRef, eventsRef, readCalendar, readPublicEvents, readSecrets, secretsRef } from '../frontend/src/lib/api/calendar';
import { encodeBackup, parseBackup } from '../frontend/src/lib/rules/backup';
import { defaultConfig, dropMonth, resizeMonth, type CalendarEvent } from '../frontend/src/lib/rules/calendar';

// Quién lee y quién cambia el calendario del mundo, y que un secreto no salga nunca del documento del DM.
let env: RulesTestEnvironment;
function login(uid: string) {
  state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
  state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dnd-calendar', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
});
beforeEach(async () => { await env.clearFirestore(); });
afterAll(async () => { await env?.cleanup(); });

const NAMES = ['campaign_calendars', 'calendar_events', 'calendar_secrets'];
const raw = async (path: string) => {
  let data: any;
  await env.withSecurityRulesDisabled(async (context) => { data = (await getDoc(doc(context.firestore() as any, path))).data(); });
  return data;
};
async function table(created = true) {
  login('dm');
  const { id } = await api.createCampaign({ name: 'Aventura' });
  const link = await api.invitationLinks.generate(id, { maxUses: 5, expiresIn: 1 });
  login('lyra'); await api.invitationLinks.join(link.code);
  login('dm'); if (created) await api.createCalendar(id);
  return id;
}
const event = (title: string, more: Partial<CalendarEvent> = {}) => ({ title, text: '', year: 1, month: 'm1', day: 5, length: 1, yearly: false, secret: false, ...more });
const calendar = async (id: string) => readCalendar(await getDoc(calendarRef(id)))!;
const secrets = async (id: string) => readSecrets(await getDoc(secretsRef(id)));
const shared = async (id: string) => readPublicEvents(await getDoc(eventsRef(id)));

describe('Permisos', () => {
  test('un jugador lee la fecha y los eventos visibles, y no puede cambiar nada', async () => {
    const id = await table();
    await api.saveCalendarEvent(id, event('Feria')); await api.saveCalendarEvent(id, event('Traición', { secret: true, text: 'El duque miente' }));
    await api.changeDate(id, { days: 10 });
    const before = await Promise.all(NAMES.map((name) => raw(`${name}/${id}`)));
    login('lyra');
    expect((await calendar(id)).date).toEqual({ year: 1, month: 'm1', day: 11 });
    expect((await shared(id)).map(({ title }) => title)).toEqual(['Feria']);
    for (const work of [() => api.changeDate(id, { days: 1 }), () => api.setWeather(id, { kind: 'fog', text: '' }), () => api.saveCalendarEvent(id, event('Mía')), () => api.createCalendar(id),
      () => api.dismissArrivals(id)]) await work().then(() => {}, (cause) => expect(cause.code).toBe('permission-denied'));
    for (const [index, name] of NAMES.entries()) {
      await assertFails(setDoc(doc(state.db, name, id), { ...before[index], updatedAt: serverTimestamp() })); await assertFails(updateDoc(doc(state.db, name, id), { updatedAt: serverTimestamp() }));
      await assertFails(deleteDoc(doc(state.db, name, id)));
    }
    expect(await Promise.all(NAMES.map((name) => raw(`${name}/${id}`)))).toEqual(before);
  });
  test('los secretos no le llegan a un jugador por ningún lado', async () => {
    const id = await table();
    await api.saveCalendarEvent(id, event('Feria')); await api.saveCalendarEvent(id, event('Traición', { secret: true, text: 'El duque miente' })); await api.changeDate(id, { days: 10 });
    expect((await secrets(id)).arrivals).toHaveLength(2);
    login('lyra');
    await assertFails(getDoc(secretsRef(id)));
    for (const name of NAMES) { await assertFails(getDocs(collection(state.db, name))); await assertFails(getDocs(query(collection(state.db, name), where('campaignId', '==', id)))); }
    // Todo lo que sí puede leer del calendario, entero.
    const readable = JSON.stringify([(await getDoc(calendarRef(id))).data(), (await getDoc(eventsRef(id))).data()]);
    expect(readable).toContain('Feria'); expect(readable).not.toMatch(/Traici|duque|arrivals|secret/);
    const activity = await getDocs(query(collection(state.db, 'campaign_activity'), where('campaignId', '==', id), where('visibility', '==', 'public')));
    expect(JSON.stringify(activity.docs.map((entry) => entry.data()))).not.toMatch(/Traici|duque/);
  });
  test('un secreto nuevo no toca lo que ven los jugadores', async () => {
    const id = await table();
    await api.saveCalendarEvent(id, event('Feria'));
    const before = await Promise.all(['campaign_calendars', 'calendar_events'].map((name) => raw(`${name}/${id}`)));
    await api.saveCalendarEvent(id, event('Traición', { secret: true })); const [hidden] = (await secrets(id)).events;
    await api.saveCalendarEvent(id, { ...hidden, title: 'Traición doble' }); await api.deleteCalendarEvent(id, hidden);
    expect(await Promise.all(['campaign_calendars', 'calendar_events'].map((name) => raw(`${name}/${id}`)))).toEqual(before);
  });
  test('alguien ajeno, sin sesión o expulsado no lee ni escribe', async () => {
    const id = await table(); await api.saveCalendarEvent(id, event('Feria')); await api.saveCalendarEvent(id, event('Traición', { secret: true }));
    const closed = async () => { for (const name of NAMES) {
      await assertFails(getDoc(doc(state.db, name, id))); await assertFails(updateDoc(doc(state.db, name, id), { updatedAt: serverTimestamp() }));
    } };
    login('otro'); await closed();
    const own = await api.createCampaign({ name: 'Otra mesa' }); await api.createCalendar(own.id);
    // Ser DM de otra mesa no abre esta, ni deja escribir acá un documento que diga ser de la propia.
    await closed();
    await assertFails(setDoc(calendarRef(id), { ...(await getDoc(calendarRef(own.id))).data(), updatedAt: serverTimestamp() }));
    await assertFails(setDoc(calendarRef(own.id), { ...(await getDoc(calendarRef(own.id))).data(), campaignId: id, updatedAt: serverTimestamp() }));
    state.db = env.unauthenticatedContext().firestore(); await closed();
    login('dm'); await api.removePlayer(id, 'lyra'); login('lyra'); await closed();
  });
  test('sin calendario se puede preguntar, y al borrar la campaña no queda acceso', async () => {
    const id = await table(false);
    for (const uid of ['dm', 'lyra']) { login(uid); expect(readCalendar(await getDoc(calendarRef(id)))).toBeNull(); expect(await shared(id)).toEqual([]); }
    login('dm'); expect(await secrets(id)).toEqual({ events: [], arrivals: [] });
    await expect(api.changeDate(id, { days: 1 })).rejects.toThrow('todavía no tiene calendario');
    await api.createCalendar(id); await api.saveCalendarEvent(id, event('Feria')); await api.deleteCampaign(id);
    for (const uid of ['dm', 'lyra']) { login(uid); for (const name of NAMES) await assertFails(getDoc(doc(state.db, name, id))); }
  });
  test('el DM tampoco puede guardar cualquier cosa', async () => {
    const id = await table(); const good = { ...(await getDoc(calendarRef(id))).data(), updatedAt: serverTimestamp() } as any;
    await assertSucceeds(setDoc(calendarRef(id), good));
    for (const bad of [{ year: 0 }, { year: 1.5 }, { day: 101 }, { month: '' }, { weather: 5 }, { weatherText: 'x'.repeat(61) }, { configJson: 'x'.repeat(20001) }, { extra: 1 }, { updatedAt: new Date(2020, 1, 1) }])
      await assertFails(setDoc(calendarRef(id), { ...good, ...bad }));
    const events = { campaignId: id, eventsJson: '[]', updatedAt: serverTimestamp() };
    // Los avisos nombran secretos: no entran en el documento que leen los jugadores.
    await assertFails(setDoc(eventsRef(id), { ...events, arrivalsJson: '[]' })); await assertFails(setDoc(eventsRef(id), { ...events, eventsJson: 'x'.repeat(250001) })); await assertSucceeds(setDoc(eventsRef(id), events));
  });
});

describe('Uso', () => {
  test('avanzar varios días avisa los visibles y los secretos, hasta marcarlos como vistos', async () => {
    const id = await table();
    await api.saveCalendarEvent(id, event('Feria', { day: 3, length: 4 })); await api.saveCalendarEvent(id, event('Traición', { day: 8, secret: true })); await api.saveCalendarEvent(id, event('Lejos', { day: 25 }));
    await api.changeDate(id, { days: 1 }); expect((await secrets(id)).arrivals).toEqual([]);
    await api.changeDate(id, { days: 9 }); expect((await secrets(id)).arrivals).toHaveLength(2);
    // Crear o cambiar un secreto no borra los avisos.
    await api.saveCalendarEvent(id, event('Otro', { day: 1, secret: true })); expect((await secrets(id)).arrivals).toHaveLength(2);
    await api.changeDate(id, { days: -5 }); expect((await secrets(id)).arrivals).toHaveLength(1);
    await api.dismissArrivals(id); expect((await secrets(id)).arrivals).toEqual([]); expect((await secrets(id)).events).toHaveLength(2);
    await api.changeDate(id, { year: 2, month: 'm3', day: 30 }); expect((await secrets(id)).arrivals).toHaveLength(2); expect((await calendar(id)).date).toEqual({ year: 2, month: 'm3', day: 30 });
  });
  test('el clima se elige a mano y se sortea al cambiar de día', async () => {
    const id = await table();
    await api.setWeather(id, { kind: 'custom', text: 'Lluvia de ceniza' }); expect((await calendar(id)).weather).toEqual({ kind: 'custom', text: 'Lluvia de ceniza' });
    await api.changeDate(id, { days: 1 }); const { weather } = await calendar(id); expect(weather.kind).not.toBe('custom');
    await api.rerollWeather(id, await calendar(id)); expect((await calendar(id)).weather.kind).not.toBe(weather.kind);
  });
  test('un evento cambia de secreto a visible y vuelve, sin quedar en los dos lados', async () => {
    const id = await table(); await api.saveCalendarEvent(id, event('Traición', { secret: true }));
    const [hidden] = (await secrets(id)).events;
    await api.saveCalendarEvent(id, { ...hidden, secret: false }); expect([(await shared(id)).length, (await secrets(id)).events.length]).toEqual([1, 0]);
    await api.saveCalendarEvent(id, { ...hidden, secret: true }); expect([(await shared(id)).length, (await secrets(id)).events.length]).toEqual([0, 1]);
    expect((await raw(`calendar_events/${id}`)).eventsJson).toBe('[]');
  });
  test('cambiar los meses conserva todos los eventos, la fecha y el día de la semana', async () => {
    const id = await table();
    for (const [title, month, secret] of [['Uno', 'm1', false], ['Dos', 'm2', false], ['Tres', 'm2', true], ['Cuatro', 'm12', true]] as const) await api.saveCalendarEvent(id, event(title, { month, day: 30, secret }));
    await api.changeDate(id, { year: 1, month: 'm2', day: 9 });
    const { config } = await calendar(id);
    await api.saveCalendarConfig(id, dropMonth(resizeMonth(config, 'm12', 20), 'm2'), { year: 812, weekday: 4 });
    const after = await calendar(id);
    expect(after.date).toEqual({ year: 812, month: 'm1', day: 30 }); expect(after.config.months.filter(({ festival }) => !festival)).toHaveLength(11);
    expect([...(await shared(id)), ...(await secrets(id)).events].map(({ title, month, day }) => [title, month, day])).toEqual([['Uno', 'm1', 30], ['Dos', 'm1', 30], ['Tres', 'm1', 30], ['Cuatro', 'm12', 30]]);
    const { toDayNumber, weekdayIndex } = await import('../frontend/src/lib/rules/calendar');
    expect(weekdayIndex(after.config, toDayNumber(after.config, after.date))).toBe(4);
  });
  test('se puede estar en un festival, ponerle eventos y borrarlo sin perderlos', async () => {
    const id = await table();
    for (const secret of [false, true]) await api.saveCalendarEvent(id, event(secret ? 'Robo' : 'Baile', { month: 'f1', day: 1, yearly: true, secret }));
    await api.changeDate(id, { year: 3, month: 'm6', day: 30 }); await api.dismissArrivals(id); await api.changeDate(id, { days: 1 });
    expect((await calendar(id)).date).toEqual({ year: 3, month: 'f1', day: 1 }); expect((await secrets(id)).arrivals).toHaveLength(2);
    await api.rerollWeather(id, await calendar(id)); await api.setWeather(id, { kind: 'snowfall', text: '' }); expect((await calendar(id)).weather.kind).toBe('snowfall');
    await api.changeDate(id, { days: 1 }); expect((await calendar(id)).date).toEqual({ year: 3, month: 'm7', day: 1 });
    await api.changeDate(id, { days: -1 }); expect((await calendar(id)).date).toEqual({ year: 3, month: 'f1', day: 1 });
    login('lyra'); expect((await calendar(id)).date.month).toBe('f1'); expect((await shared(id)).map(({ title }) => title)).toEqual(['Baile']); login('dm');
    const backup = parseBackup(encodeBackup(await api.exportCampaign(id))); if (backup.kind !== 'campaign') throw new Error('tipo');
    await api.saveCalendarConfig(id, dropMonth((await calendar(id)).config, 'f1'), { year: 3, weekday: 2 });
    expect((await calendar(id)).date).toEqual({ year: 3, month: 'm6', day: 30 });
    expect([...(await shared(id)), ...(await secrets(id)).events].map(({ title, month, day, yearly }) => [title, month, day, yearly])).toEqual([['Baile', 'm6', 30, true], ['Robo', 'm6', 30, true]]);
    // La copia lo trae de vuelta, con la fecha adentro.
    await api.restoreCampaign(id, backup.campaign, { characters: [], templates: false, notes: false, calendar: true });
    expect((await calendar(id)).date.month).toBe('f1'); expect((await calendar(id)).config).toEqual(backup.campaign.calendar!.config); expect((await secrets(id)).events[0].month).toBe('f1');
  });
  test('el calendario más grande que deja armar el editor entra en las reglas', async () => {
    const id = await table(); const name = '"'.repeat(40); const row = (index: number) => ({ id: `aaaaaaaa-${1000 + index}`, name });
    const months = Array.from({ length: 48 }, (_, index) => ({ ...row(index), days: 100, ...(index % 2 ? { festival: 'aside' as const } : {}) }));
    const seasons = Array.from({ length: 8 }, (_, index) => ({ ...row(index), climate: 'mild' as const, startMonth: months[index].id, startDay: 100, endMonth: months[index + 1].id, endDay: 100 }));
    await api.saveCalendarConfig(id, { months, seasons, weekdays: Array.from({ length: 10 }, (_, index) => row(index)), weekdayShift: 0 }, { year: 99999, weekday: 9 });
    expect((await calendar(id)).config.months).toHaveLength(48);
  });
  test('un calendario y una copia de la versión sin festivales siguen iguales', async () => {
    const id = await table(); const config = defaultConfig(); const old = { ...config, months: config.months.filter(({ festival }) => !festival) };
    await assertSucceeds(setDoc(calendarRef(id), { campaignId: id, configJson: JSON.stringify(old), year: 1042, month: 'm6', day: 30, weather: 'wind', weatherText: '', updatedAt: serverTimestamp() }));
    await api.saveCalendarEvent(id, event('Feria', { year: 1042, month: 'm7', day: 1, yearly: true })); await api.changeDate(id, { days: 1 });
    expect(await calendar(id)).toMatchObject({ config: old, date: { year: 1042, month: 'm7', day: 1 } }); expect((await secrets(id)).arrivals).toHaveLength(1);
    const copy = { app: 'dnd-tools', version: 1, kind: 'campaign', createdAt: new Date().toISOString(), campaign: { name: 'Vieja', calendar: { config: old, date: { year: 7, month: 'm12', day: 30 }, weather: { kind: 'heat', text: '' }, events: [{ ...event('Eco', { secret: true }), id: 'eco' }] } } };
    const { app, version } = JSON.parse(encodeBackup(await api.exportCampaign(id)));
    const backup = parseBackup(JSON.stringify({ ...copy, app, version })); if (backup.kind !== 'campaign') throw new Error('tipo');
    await api.restoreCampaign(id, backup.campaign, { characters: [], templates: false, notes: false, calendar: true });
    expect(await calendar(id)).toEqual({ config: old, date: { year: 7, month: 'm12', day: 30 }, weather: { kind: 'heat', text: '' } });
    // Y se le puede sumar un festival sin mover los eventos.
    await api.saveCalendarConfig(id, { ...old, months: [...old.months, { id: 'nuevo', name: 'Nuevo', days: 1, festival: 'aside' }] }, { year: 7, weekday: 3 });
    await api.changeDate(id, { days: 1 }); expect((await calendar(id)).date).toEqual({ year: 7, month: 'nuevo', day: 1 }); expect((await secrets(id)).events[0]).toMatchObject({ month: 'm1', day: 5 });
  });
  test('va en la copia de la campaña con los secretos, y vuelve reemplazando al que haya', async () => {
    const id = await table();
    await api.saveCalendarEvent(id, event('Feria', { yearly: true, length: 3 })); await api.saveCalendarEvent(id, event('Traición', { secret: true })); await api.setWeather(id, { kind: 'storm', text: '' });
    const backup = parseBackup(encodeBackup(await api.exportCampaign(id))); if (backup.kind !== 'campaign') throw new Error('tipo');
    await api.saveCalendarEvent(id, event('De más')); await api.changeDate(id, { days: 100 });
    const only = { characters: [], templates: false, notes: false };
    expect((await api.restoreCampaign(id, backup.campaign, only)).calendar).toBe(false); expect(await shared(id)).toHaveLength(2);
    expect(await api.restoreCampaign(id, backup.campaign, { ...only, calendar: true })).toMatchObject({ calendar: true, failed: [] });
    expect(await calendar(id)).toMatchObject({ date: { year: 1, month: 'm1', day: 1 }, weather: { kind: 'storm' } });
    expect((await shared(id)).map(({ title, length, yearly }) => [title, length, yearly])).toEqual([['Feria', 3, true]]); expect((await secrets(id)).events.map(({ title }) => title)).toEqual(['Traición']);
    const without = await table(false); expect((await api.exportCampaign(without) as any).campaign.calendar).toBeNull();
    // Una copia de antes de que existiera el calendario.
    const old = JSON.parse(encodeBackup(backup)); delete old.campaign.calendar; expect((parseBackup(JSON.stringify(old)) as any).campaign.calendar).toBeNull();
  });
});
