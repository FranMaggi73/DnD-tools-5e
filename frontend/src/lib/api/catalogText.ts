import { createSubscriber } from 'svelte/reactivity';
import { DEFAULT_LOCALE, locale, m, type Locale } from '$lib/i18n';
import { isOwn } from '$lib/rules/creatures';
import type { CharacterOption } from '$lib/rules/characterBuilder';
import { plainText } from '$lib/utils/plainText';
import { json, manifest, type CatalogKind } from './catalogFiles';

// Las traducciones del catálogo, solo para mostrar. Las fichas, las reglas y lo que se guarda siguen en inglés:
// de acá sale el texto que va en la pantalla, y nada que se compare o se escriba en Firestore.
//
// Todo se lee sin esperar: lo que falta se pide en ese momento, mientras tanto se ve el inglés y, cuando llega, la
// pantalla se actualiza sola, igual que al cambiar de idioma. En inglés no se descarga nada.

/** Nombre traducido; el inglés, si es distinto, y la línea de descripción de los objetos. */
type Row = [name: string, english?: string, line?: string];
type Names = Record<string, Row>;
interface Index { names: Names; packs: Record<string, string>; byName: Map<string, string> }
type Pack = Record<string, Record<string, string>>;
interface Published { schemaVersion: number; catalogVersion: string; languages: Partial<Record<Locale, Partial<Record<CatalogKind, string>>>> }

let changed = () => {};
const track = createSubscriber((update) => {
  changed = update;
  return () => (changed = () => {});
});

/** Con la descarga caída se ve el inglés; pasado este tiempo, la próxima vez que haga falta se vuelve a pedir. */
const RETRY = 30_000;
const TIMEOUT = 15_000;
interface Entry { value?: unknown; pending?: Promise<unknown>; failedAt?: number }
const cache = new Map<string, Entry>();
function request<T>(id: string, load: () => Promise<T>): Entry {
  let entry = cache.get(id);
  if (!entry) cache.set(id, (entry = {}));
  const known = entry;
  if ('value' in known || known.pending || (known.failedAt !== undefined && Date.now() - known.failedAt < RETRY)) return known;
  known.pending = load().then(
    (value) => { known.value = value; },
    () => { known.failedAt = Date.now(); }
  ).finally(() => { known.pending = undefined; changed(); });
  return known;
}
const get = <T>(path: string, immutable = true) => json<T>(path, immutable, AbortSignal.timeout(TIMEOUT));

/** Los archivos de cada idioma, o nada si se armaron para otra versión del catálogo. */
let published: Promise<Published['languages']> | undefined;
const languages = () => (published ||= Promise.all([manifest(), get<Published>('/catalog/i18n-manifest.json', false)])
  .then(([{ version }, value]) => (value.schemaVersion === 1 && value.catalogVersion === version ? value.languages : {}))
  .catch((error) => { published = undefined; throw error; }));

const indexEntry = (kind: CatalogKind, language: Locale) => request<Index | null>(`${language}/${kind}`, async () => {
  const path = (await languages())[language]?.[kind];
  if (!path) return null;
  const { names, packs } = await get<Omit<Index, 'byName'>>(path);
  return { names, packs, byName: new Map(Object.values(names).map(([name, english]) => [english || name, name])) };
});
function index(kind: CatalogKind): Index | undefined {
  track();
  const language = locale();
  return language === DEFAULT_LOCALE ? undefined : (indexEntry(kind, language).value as Index | null | undefined) ?? undefined;
}

/** Los nombres traducidos, para buscar y ordenar. Nunca falla: sin ellos se busca en inglés. */
export async function loadNames(kind: CatalogKind): Promise<Names | undefined> {
  const language = locale();
  if (language === DEFAULT_LOCALE) return;
  const entry = indexEntry(kind, language);
  await entry.pending;
  return (entry.value as Index | null | undefined)?.names;
}

/**
 * El nombre en el idioma elegido, si sigue siendo el del catálogo: uno cambiado a mano queda como está.
 * Sin clave, o con una de las viejas («goblin», «aboleth_bf», sin la fuente adelante), se busca por el nombre.
 */
export function catalogName(kind: CatalogKind, name: string, key = ''): string {
  if (!name || isOwn(key)) return name;
  const found = index(kind);
  if (!found) return name;
  if (!/_(?!bf$)/.test(key)) return found.byName.get(name) ?? name;
  const row = Object.hasOwn(found.names, key) ? found.names[key] : undefined;
  return row && (row[1] || row[0]) === name ? row[0] : name;
}
/** La ficha no tiene traducción, y no es que falte descargarla: se avisa que está en inglés. */
export function englishOnly(kind: CatalogKind, key: string): boolean {
  const found = isOwn(key) ? undefined : index(kind);
  return !!found && !Object.hasOwn(found.names, key);
}
/** La línea que acompaña a un objeto en una lista. */
export const catalogLine = (key: string, line: string): string => index('items')?.names[key]?.[2] ?? line;

/** Una criatura del combate: «Goblin 2» es la segunda «Goblin». */
export function creatureName(name: string, key = ''): string {
  const [, base, number] = /^(.*?)(\s\d{1,3})?$/s.exec(name)!;
  return `${catalogName('monsters', base, key)}${number || ''}`;
}
/** Quien pelea. A los personajes los nombra su jugador. */
export const fighterName = (fighter: { name: string; characterId?: string; monsterSlug?: string }): string =>
  fighter.characterId ? fighter.name : creatureName(fighter.name, fighter.monsterSlug);
/** Solo los objetos que salieron del catálogo: el nombre de uno propio es de quien lo escribió. */
export const itemName = (item: { name: string; open5eSlug?: string }): string => (item.open5eSlug ? catalogName('items', item.name, item.open5eSlug) : item.name);
/** La clase como se guarda en la ficha: «Fighter» o «Fighter 5 / Wizard 3». */
export const classText = (text: string): string => text.split(' / ').map((part) => {
  const [, name, level] = /^(.*?)(\s\d+)?$/s.exec(part)!;
  return `${(m.library.filters.classes as Record<string, string>)[name] ?? catalogName('options', name)}${level || ''}`;
}).join(' / ');

/** En qué archivo está cada ficha ya abierta: el traducido lleva el mismo número. */
const packOf = new Map<string, number>();
export const rememberPack = (kind: CatalogKind, key: string, pack: number) => packOf.set(`${kind}:${key}`, pack);

function texts(kind: CatalogKind, key: string): Record<string, string> | undefined {
  const number = packOf.get(`${kind}:${key}`);
  const path = index(kind)?.packs[number ?? ''];
  return path ? (request<Pack>(path, () => get<Pack>(path)).value as Pack | undefined)?.[key] : undefined;
}
/**
 * Una copia de la ficha con los textos que tengan traducción; los demás quedan en inglés, campo por campo.
 * Es para mostrar: las cuentas y lo que se guarda usan siempre la original.
 */
export function translated<T extends { slug: string; name: string }>(kind: CatalogKind, record: T): T {
  if (isOwn(record.slug)) return record;
  const name = catalogName(kind, record.name, record.slug);
  const fields = texts(kind, record.slug);
  if (!fields && name === record.name) return record;
  const copy = JSON.parse(JSON.stringify(record));
  copy.name = name;
  for (const [path, text] of Object.entries(fields || {})) {
    const steps = path.split('.');
    const last = steps.pop()!;
    const target = steps.reduce((value, step) => value?.[step], copy);
    if (typeof target?.[last] === 'string') target[last] = text;
  }
  return copy;
}
/** El nombre de un rasgo. Lo que decide con él la ficha se compara antes, en inglés. */
export function featureName(option: CharacterOption, name: string): string {
  const at = option.features.findIndex((feature) => feature.name === name);
  return at < 0 ? name : texts('options', option.slug)?.[`features.${at}.name`] ?? name;
}

/**
 * La descripción traducida de un objeto copiado, con su formato, si nadie la cambió. Lo guardado es el texto del catálogo sin formato
 * y, si era largo, cortado con «…».
 */
export function itemDescription(saved: string, record: { slug: string; name: string; desc: string }): string {
  const text = translated('items', record).desc;
  if (text === record.desc) return saved;
  const [now, original] = [plainText(saved), plainText(record.desc)];
  const same = now === original || (now.length >= 200 && now.endsWith('…') && original.startsWith(now.slice(0, -1)));
  return same ? text : saved;
}
