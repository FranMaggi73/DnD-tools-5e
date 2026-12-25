import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { chooseLocale, LOCALES, locale, m, setLocale, startLocale, type Locale } from '../frontend/src/lib/i18n';
import { errorText } from '../frontend/src/lib/i18n/errors';
import { readOpenGameContent } from '../frontend/src/lib/utils/openGameContent';
import { compareText, formatDate, formatNumber } from '../frontend/src/lib/i18n/format';
import { validateCampaignName } from '../frontend/src/lib/utils/validation';
import { byInitiative } from '../frontend/src/lib/rules/tablePlay';

const CODES = Object.keys(LOCALES) as Locale[];
const OTHERS = CODES.filter((code) => code !== 'en');
const messages = async (code: Locale) => (await LOCALES[code].load()).default;
/** Cada texto con su camino: `dashboard.players`. */
const leaves = (value: object, path = ''): [string, unknown][] =>
  Object.entries(value).flatMap(([key, entry]) => (typeof entry === 'object' ? leaves(entry, `${path}${key}.`) : [[path + key, entry] as [string, unknown]]));
const plain = (value: unknown): string => (Array.isArray(value) ? value.map((part) => (typeof part === 'string' ? part : part.text)).join('') : String(value));

afterEach(async () => { vi.unstubAllGlobals(); await setLocale('es'); });

describe('los cuatro idiomas dicen lo mismo', () => {
  test.each(OTHERS)('%s tiene exactamente las claves del inglés', async (code) => {
    const shape = (all: object) => leaves(all).map(([path, entry]) => `${path}: ${typeof entry}`).sort();
    expect(shape(await messages(code))).toEqual(shape(await messages('en')));
  });

  test.each(CODES)('%s no deja textos vacíos ni pierde los datos que recibe', async (code) => {
    const english = new Map(leaves(await messages('en')));
    await setLocale(code);
    for (const [path, entry] of leaves(await messages(code))) {
      if (typeof entry !== 'function') { expect(plain(entry).trim(), path).not.toBe(''); continue; }
      // La cantidad de datos la da el inglés: una traducción que ignore uno no lo declararía.
      const values = Array.from({ length: (english.get(path) as Function).length }, (_, index) => 201 + index);
      const text = plain(entry(...values));
      for (const value of values) expect(text, path).toContain(String(value));
    }
  });

  test('cada carpeta tiene los mismos archivos', () => {
    const files = (code: Locale) => readdirSync(`frontend/src/lib/i18n/locales/${code}`).sort();
    for (const code of OTHERS) expect(files(code)).toEqual(files('en'));
  });
});

describe('elegir el idioma', () => {
  const browser = (saved: string | null) => {
    const store = new Map(saved === null ? [] : [['language', saved]]);
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) });
    vi.stubGlobal('navigator', { language: 'pt-BR', languages: ['pt-BR'] });
    vi.stubGlobal('document', { documentElement: { lang: '' } });
    return store;
  };

  test.each([null, 'fr', 'toString'])('sin una elección válida (%s) abre en inglés, aunque el navegador esté en otro idioma', async (saved) => {
    const store = browser(saved);
    await startLocale();
    expect(locale()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    // Abrir no cuenta como elegir.
    expect(store.get('language') ?? null).toBe(saved);
  });

  test('recuerda lo elegido y marca el idioma de la página', async () => {
    const store = browser(null);
    await chooseLocale('zh-Hans');
    expect(store.get('language')).toBe('zh-Hans');
    expect(document.documentElement.lang).toBe('zh-Hans');
    await setLocale('en');
    await startLocale();
    expect(locale()).toBe('zh-Hans');
  });

  test('si el navegador no deja guardar, igual cambia', async () => {
    const blocked = () => { throw new Error('bloqueado'); };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    await startLocale();
    expect(locale()).toBe('en');
    await chooseLocale('pt-BR');
    expect(m.common.close).toBe('Fechar');
  });

  test('entre dos cambios seguidos gana el último', async () => {
    const store = browser(null);
    await Promise.all([chooseLocale('zh-Hans'), chooseLocale('pt-BR')]);
    expect(locale()).toBe('pt-BR');
    expect(store.get('language')).toBe('pt-BR');
  });
});

describe('textos y formatos', () => {
  test('plurales según cada idioma', async () => {
    const seen: Record<string, string[]> = {};
    for (const code of CODES) { await setLocale(code); seen[code] = [1, 2].map((count) => m.dashboard.players(count)); }
    expect(seen).toEqual({ en: ['1 player', '2 players'], es: ['1 jugador', '2 jugadores'], 'pt-BR': ['1 jogador', '2 jogadores'], 'zh-Hans': ['1 名玩家', '2 名玩家'] });
  });

  test('fechas y números', async () => {
    const day = new Date(2026, 11, 5, 15, 30);
    const seen: Record<string, string[]> = {};
    for (const code of CODES) { await setLocale(code); seen[code] = [formatDate(day), formatNumber(12345.5)]; }
    expect(seen).toEqual({ en: ['12/5/2026', '12,345.5'], es: ['5/12/2026', '12.345,5'], 'pt-BR': ['05/12/2026', '12.345,5'], 'zh-Hans': ['2026/12/5', '12,345.5'] });
    await setLocale('es');
    expect(['b', 'á', 'a'].sort(compareText)).toEqual(['a', 'á', 'b']);
  });

  test('los errores de validación y de Firebase salen en el idioma elegido', async () => {
    await setLocale('en');
    expect(validateCampaignName('ab').error).toBe('The name must have at least 3 characters');
    expect(errorText({ code: 'permission-denied', message: 'Missing or insufficient permissions.' })).toBe('You do not have permission to do that.');
    expect(errorText(new Error('Algo puntual'))).toBe('Algo puntual');
    expect(errorText(null, 'Otra cosa')).toBe('Otra cosa');
    expect(errorText(null)).toBe('There was an unexpected error.');
  });

  test('el orden de los turnos no depende del idioma', async () => {
    const fighters = ['Zoe', 'ñandú', 'nutria', 'Ángel', '龙', 'orc 10', 'orc 2'].map((name) => ({ id: name, name, initiative: 10 }));
    const orders = [];
    for (const code of CODES) { await setLocale(code); orders.push([...fighters].sort(byInitiative).map(({ name }) => name).join()); }
    expect(new Set(orders).size).toBe(1);
  });

  // La pantalla de fuentes traduce los avisos que el catálogo trae escritos en español. Si cambian allá, hay que retraducirlos.
  test('los avisos propios de la pantalla de fuentes coinciden con los del catálogo', () => {
    const manifest = JSON.parse(readFileSync('frontend/static/catalog/manifest.json', 'utf8'));
    const credits = JSON.parse(readFileSync(`frontend/static${manifest.sources}`, 'utf8'));
    expect(m.sources.modifications).toBe(credits.modifications);
    for (const source of credits.sources) if (source.contentMode === 'mechanics') expect(m.sources.mechanicsNotice, source.key).toBe(source.attribution);
    const { publications, declarations } = readOpenGameContent(credits.openGameContent)!;
    // Rearmado, es el mismo texto: no se pierde ni una palabra de los editores.
    expect(['OPEN GAME CONTENT Y PRODUCT IDENTITY', m.sources.openContent(publications), m.sources.productIdentity,
      ...declarations.map(({ name, url, text }) => `${m.sources.declaration(name)} (${url}):\n${text}`)].join('\n\n')).toBe(credits.openGameContent);
    expect(readOpenGameContent('Otro aviso.')).toBeNull();
  });
});
