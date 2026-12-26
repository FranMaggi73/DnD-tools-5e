import { doc, getDoc, runTransaction, serverTimestamp, updateDoc, writeBatch, type DocumentData, type DocumentSnapshot, type Transaction } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { m } from '$lib/i18n';
import {
  carryOver, cleanEvent, defaultConfig, encodeEvents, LIMITS, moveDate, newId, nextArrivals, readArrivals, readConfig, readEvents, readWeather, realDate,
  rollWeather, seasonOf, shiftFor, toDayNumber, weatherFor, type Arrival, type CalendarConfig, type CalendarEvent, type Weather, type WorldDate
} from '$lib/rules/calendar';
import type { CalendarCopy } from '$lib/rules/backup';
import { currentUser } from './firestore';

// Un calendario son tres documentos con el id de la campaña, y no uno por día ni por evento: abrirlo cuesta lo mismo con
// un evento que con cien. Los secretos van en un documento propio, que las reglas no le entregan a ningún jugador.

export interface WorldCalendar { config: CalendarConfig; date: WorldDate; weather: Weather }
export interface CalendarSecrets { events: CalendarEvent[]; arrivals: Arrival[] }

export const calendarRef = (campaignId: string) => doc(db, 'campaign_calendars', campaignId);
export const eventsRef = (campaignId: string) => doc(db, 'calendar_events', campaignId);
export const secretsRef = (campaignId: string) => doc(db, 'calendar_secrets', campaignId);

export function readCalendar(entry: DocumentSnapshot): WorldCalendar | null {
  const data = entry.data();
  if (!data) return null;
  const config = readConfig(data.configJson);
  return { config, date: realDate(config, { year: data.year, month: data.month, day: data.day }), weather: readWeather({ kind: data.weather, text: data.weatherText }) };
}
export const readPublicEvents = (entry: DocumentSnapshot) => readEvents(entry.data()?.eventsJson, false);
export const readSecrets = (entry: DocumentSnapshot): CalendarSecrets => ({ events: readEvents(entry.data()?.eventsJson, true), arrivals: readArrivals(entry.data()?.arrivalsJson) });

const place = ({ year, month, day }: WorldDate, weather: Weather) => ({ year, month, day, weather: weather.kind, weatherText: weather.text, updatedAt: serverTimestamp() });
const calendarData = (campaignId: string, { config, date, weather }: WorldCalendar): DocumentData => ({ campaignId, configJson: JSON.stringify(config), ...place(date, weather) });
function storedEvents(events: CalendarEvent[]) {
  const eventsJson = encodeEvents(events);
  if (eventsJson.length > LIMITS.stored) throw new Error(m.calendar.full);
  return eventsJson;
}
const eventsData = (campaignId: string, events: CalendarEvent[]): DocumentData => ({ campaignId, eventsJson: storedEvents(events), updatedAt: serverTimestamp() });
const secretsData = (campaignId: string, { events, arrivals }: CalendarSecrets): DocumentData => ({ ...eventsData(campaignId, events), arrivalsJson: JSON.stringify(arrivals) });

async function calendarIn(tx: Transaction, campaignId: string) {
  const calendar = readCalendar(await tx.get(calendarRef(campaignId)));
  if (!calendar) throw new Error(m.calendar.missing);
  return calendar;
}
async function eventsIn(tx: Transaction, campaignId: string) {
  const [shared, hidden] = await Promise.all([tx.get(eventsRef(campaignId)), tx.get(secretsRef(campaignId))]);
  return { shared: readPublicEvents(shared), secrets: readSecrets(hidden) };
}

export const calendarApi = {
  async createCalendar(campaignId: string) {
    const config = defaultConfig();
    const date = realDate(config, { year: 1, month: config.months[0].id, day: 1 });
    await runTransaction(db, async (tx) => {
      // Si ya lo creó en otra pestaña, queda ese.
      if ((await tx.get(calendarRef(campaignId))).exists()) return;
      tx.set(calendarRef(campaignId), calendarData(campaignId, { config, date, weather: weatherFor(campaignId, config, date) }));
    });
  },

  /** Avanza o retrocede, o va a una fecha. Sortea el clima de ese día y anota los eventos que llegaron. */
  async changeDate(campaignId: string, to: { days: number } | WorldDate) {
    await runTransaction(db, async (tx) => {
      const [{ config, date }, { shared, secrets }] = await Promise.all([calendarIn(tx, campaignId), eventsIn(tx, campaignId)]);
      const next = 'days' in to ? moveDate(config, date, to.days) : realDate(config, to);
      const [from, until] = [toDayNumber(config, date), toDayNumber(config, next)];
      if (from === until) return;
      tx.update(calendarRef(campaignId), place(next, weatherFor(campaignId, config, next)));
      const pending = nextArrivals(config, [...shared, ...secrets.events], secrets.arrivals, from, until);
      if (JSON.stringify(pending) !== JSON.stringify(secrets.arrivals)) tx.set(secretsRef(campaignId), secretsData(campaignId, { ...secrets, arrivals: pending }));
    });
  },
  async dismissArrivals(campaignId: string) {
    await updateDoc(secretsRef(campaignId), { arrivalsJson: '[]', updatedAt: serverTimestamp() });
  },

  async setWeather(campaignId: string, weather: Weather) {
    const { kind, text } = readWeather(weather);
    await updateDoc(calendarRef(campaignId), { weather: kind, weatherText: text, updatedAt: serverTimestamp() });
  },
  async rerollWeather(campaignId: string, { config, date, weather }: WorldCalendar) {
    await calendarApi.setWeather(campaignId, rollWeather(seasonOf(config, date)?.climate ?? 'mild', Math.random(), weather.kind));
  },

  /** Crea o cambia un evento. Si pasa de secreto a visible, o al revés, se muda de documento en la misma operación. */
  async saveCalendarEvent(campaignId: string, input: Omit<CalendarEvent, 'id'> & { id?: string }) {
    const event = cleanEvent({ ...input, id: input.id || newId() });
    if (!event.title) throw new Error(m.calendar.untitled);
    await runTransaction(db, async (tx) => {
      const { shared, secrets } = await eventsIn(tx, campaignId);
      const put = (rows: CalendarEvent[], here: boolean) => {
        if (!here) return rows.filter(({ id }) => id !== event.id);
        return rows.some(({ id }) => id === event.id) ? rows.map((row) => (row.id === event.id ? event : row)) : [...rows, event];
      };
      const isIn = (rows: CalendarEvent[]) => rows.some(({ id }) => id === event.id);
      if (!event.secret || isIn(shared)) tx.set(eventsRef(campaignId), eventsData(campaignId, put(shared, !event.secret)));
      if (event.secret || isIn(secrets.events)) tx.set(secretsRef(campaignId), secretsData(campaignId, { ...secrets, events: put(secrets.events, event.secret) }));
    });
  },
  async deleteCalendarEvent(campaignId: string, { id, secret }: CalendarEvent) {
    await runTransaction(db, async (tx) => {
      const { shared, secrets } = await eventsIn(tx, campaignId);
      const rest = (rows: CalendarEvent[]) => rows.filter((row) => row.id !== id);
      if (secret) tx.set(secretsRef(campaignId), secretsData(campaignId, { ...secrets, events: rest(secrets.events) }));
      else tx.set(eventsRef(campaignId), eventsData(campaignId, rest(shared)));
    });
  },

  /** Cambia meses, festivales, semana y estaciones. Los eventos de un mes o un festival que se sacó pasan a lo que tenía al lado: no se pierde ninguno. */
  async saveCalendarConfig(campaignId: string, input: CalendarConfig, today: { year: number; weekday: number }) {
    const next = readConfig(input);
    await runTransaction(db, async (tx) => {
      const { config, date, weather } = await calendarIn(tx, campaignId);
      const removed = config.months.some(({ id }) => !next.months.some((month) => month.id === id));
      const events = removed ? await eventsIn(tx, campaignId) : null;
      const now = realDate(next, { ...carryOver(config, next, date), year: today.year });
      tx.set(calendarRef(campaignId), calendarData(campaignId, { config: { ...next, weekdayShift: shiftFor(next, now, today.weekday) }, date: now, weather }));
      if (!events) return;
      const carry = (rows: CalendarEvent[]) => rows.map((event) => carryOver(config, next, event));
      const moves = (rows: CalendarEvent[]) => rows.some((event) => !next.months.some(({ id }) => id === event.month));
      if (moves(events.shared)) tx.set(eventsRef(campaignId), eventsData(campaignId, carry(events.shared)));
      if (moves(events.secrets.events)) tx.set(secretsRef(campaignId), secretsData(campaignId, { ...events.secrets, events: carry(events.secrets.events) }));
    });
  },

  // ----- Copias de seguridad -----

  async copyCalendar(campaignId: string): Promise<CalendarCopy | null> {
    currentUser();
    const calendar = readCalendar(await getDoc(calendarRef(campaignId)));
    if (!calendar) return null;
    const [shared, hidden] = await Promise.all([getDoc(eventsRef(campaignId)), getDoc(secretsRef(campaignId))]);
    return { ...calendar, events: [...readPublicEvents(shared), ...readSecrets(hidden).events] };
  },
  /** Deja el calendario como en la copia, exista o no. */
  async restoreCalendar(campaignId: string, { events, ...calendar }: CalendarCopy) {
    const batch = writeBatch(db);
    batch.set(calendarRef(campaignId), calendarData(campaignId, calendar));
    batch.set(eventsRef(campaignId), eventsData(campaignId, events.filter(({ secret }) => !secret)));
    batch.set(secretsRef(campaignId), secretsData(campaignId, { events: events.filter(({ secret }) => secret), arrivals: [] }));
    await batch.commit();
  }
};
