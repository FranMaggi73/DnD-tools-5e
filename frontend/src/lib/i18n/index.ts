import { createSubscriber } from 'svelte/reactivity';
import type { Messages } from './types';

/**
 * Los textos de la aplicación. `m.area.clave` sirve igual en un .svelte y en un .ts:
 * si se lee desde una plantilla, un `$derived` o un `$effect`, se actualiza al cambiar de idioma.
 * La guía está en docs/idiomas.md.
 */
export const LOCALES = {
  en: { name: 'English', format: 'en-US', load: () => import('./locales/en') },
  es: { name: 'Español', format: 'es-AR', load: () => import('./locales/es') },
  'pt-BR': { name: 'Português (Brasil)', format: 'pt-BR', load: () => import('./locales/pt-BR') },
  'zh-Hans': { name: '简体中文', format: 'zh-CN', load: () => import('./locales/zh-Hans') }
} satisfies Record<string, { name: string; format: string; load: () => Promise<{ default: Messages }> }>;
export type Locale = keyof typeof LOCALES;
export const DEFAULT_LOCALE: Locale = 'en';

const KEY = 'language';
const isLocale = (value: unknown): value is Locale => typeof value === 'string' && Object.hasOwn(LOCALES, value);

let current: Locale = DEFAULT_LOCALE;
let messages: Messages | undefined;
let request = 0;
let changed = () => {};
const track = createSubscriber((update) => {
  changed = update;
  return () => (changed = () => {});
});

export function locale(): Locale {
  track();
  return current;
}

export const m = new Proxy({} as Messages, {
  get(_, area) {
    track();
    if (!messages) throw new Error('Los textos todavía no se cargaron: falta esperar a startLocale().');
    return messages[area as keyof Messages];
  }
});

/** Cambia el idioma. Si no se puede descargar, rechaza y queda el que estaba. */
export async function setLocale(next: Locale) {
  const mine = ++request;
  const loaded = (await LOCALES[next].load()).default;
  // Si mientras tanto se eligió otro, manda el último.
  if (mine !== request) return;
  messages = loaded;
  current = next;
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  changed();
}

/** Lo elige la persona: además de cambiarlo, lo recuerda en este navegador. */
export async function chooseLocale(next: Locale) {
  await setLocale(next);
  if (current !== next) return;
  try { localStorage.setItem(KEY, next); } catch {}
}

/** Al abrir: el idioma elegido antes o inglés. El del navegador no se mira, a propósito. */
export async function startLocale() {
  let saved: string | null = null;
  try { saved = localStorage.getItem(KEY); } catch {}
  const wanted = isLocale(saved) ? saved : DEFAULT_LOCALE;
  try {
    await setLocale(wanted);
  } catch (cause) {
    if (wanted === DEFAULT_LOCALE) throw cause;
    await setLocale(DEFAULT_LOCALE);
  }
}
