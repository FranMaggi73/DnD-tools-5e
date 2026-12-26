import { Bytes, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, setDoc, Timestamp, updateDoc, where, writeBatch, type DocumentReference, type Query, type Unsubscribe } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { m } from '$lib/i18n';
import type { Ambient, Diagonals, Grid, Scene, Token } from '$lib/mesa/scene';
import type { Picture } from '$lib/mesa/image';
import { SHAPES, type Area } from '$lib/mesa/measure';
import type { SharedArea } from '$lib/mesa/measuring.svelte';
import { AMBIENTS, decodeLights, decodeWalls, encodeLights, encodeWalls, LIMITS, place, publicWalls, readGrid, readToken, tokenFields, type Change } from '$lib/mesa/stored';
import { effectiveSpeed } from '$lib/rules/2024';
import { speedOf } from '$lib/rules/forms';
import type { Character } from '$lib/types';
import { currentUser, fromDoc } from './firestore';

// Los mapas de la mesa. Solo lo usan la pantalla de la Mesa, la copia de seguridad y el borrado de la campaña, y todos
// lo cargan recién cuando hace falta: quien no usa mapas no lo descarga.

/** Qué mapa ven los jugadores y cómo se juega con él. */
export interface MapTable { mapId: string; diagonals: Diagonals; /** Nadie mueve su ficha, salvo quien dirige. */ locked: boolean }
export interface StoredMap {
  id: string; name: string; order: number; width: number; height: number; grid: Grid; ambient: Ambient;
  /** Los jugadores ven solo lo que ven sus fichas. */
  fog: boolean;
  wallsJson: string; lightsJson: string; epoch: number;
  /** Distingue la imagen de este mapa de la del que antes ocupaba su lugar. */
  born: number;
}
export interface MapSecret {
  notes: string;
  /** Todas las paredes como se dibujaron. Vacío si son iguales a las publicadas. */
  wallsJson: string;
  /** Qué criatura de la biblioteca es cada ficha. */
  creatures: Record<string, string>;
}
export const NO_SECRET: MapSecret = { notes: '', wallsJson: '', creatures: {} };
export const NO_TABLE: MapTable = { mapId: '', diagonals: 'simple', locked: false };

const imageRef = (id: string) => doc(db, 'map_images', id);
const secretRef = (id: string) => doc(db, 'map_secrets', id);
const mapRef = (id: string) => doc(db, 'maps', id);
const tokenRef = (id: string) => doc(db, 'map_tokens', id);
const tokensOf = (campaignId: string, mapId: string) => query(collection(db, 'map_tokens'), where('campaignId', '==', campaignId), where('mapId', '==', mapId));
const areasOf = (campaignId: string, mapId: string) => query(collection(db, 'map_areas'), where('campaignId', '==', campaignId), where('mapId', '==', mapId));
/** Un dato que no se entiende no se dibuja. */
const readArea = (id: string, { shape, x, y, size, width, angle, label, userId }: any): SharedArea[] => (SHAPES.includes(shape) && [x, y, size, width, angle].every(Number.isFinite) ? [{ id, userId, shape, x, y, size, width, angle, label: String(label || '') }] : []);
/** Cuántas áreas puede tener a la vista cada quien. */
export const AREAS = 5;
const readMap = (id: string, data: any): StoredMap => ({
  id, name: String(data.name || ''), order: data.order || 0, width: data.width, height: data.height, grid: readGrid(data.grid), ambient: AMBIENTS.includes(data.ambient) ? data.ambient : 'day',
  fog: data.fog !== false, wallsJson: data.wallsJson, lightsJson: data.lightsJson, epoch: data.epoch || 0, born: data.createdAt?.toMillis?.() ?? 0
});
function readSecret(data: any): MapSecret {
  let creatures: Record<string, string> = {};
  try { creatures = Object.fromEntries(Object.entries(JSON.parse(data?.creaturesJson || '{}')).filter((entry): entry is [string, string] => typeof entry[1] === 'string')); } catch { /* sin vínculos */ }
  return { notes: data?.notes || '', wallsJson: data?.wallsJson || '', creatures };
}
const secretData = (campaignId: string, { notes, wallsJson, creatures }: MapSecret) => ({ campaignId, notes: notes.slice(0, 10000), wallsJson, creaturesJson: JSON.stringify(creatures) });
/** Lo publicado y, si hace falta, lo reservado. */
function encodeBoth(walls: Scene['walls']) {
  const open = encodeWalls(publicWalls(walls)), full = encodeWalls(walls);
  return { wallsJson: open, secretWalls: full === open ? '' : full };
}

export interface Live<T> { value: T; /** Hay cambios propios que todavía no llegaron. */ pending: boolean; /** Es lo último que se supo, no lo de ahora. */ stale: boolean }
type Watch<T> = (live: Live<T>) => void;
function watchDoc<T>(ref: DocumentReference, read: (data: any) => T, use: Watch<T>, fail: (cause: unknown) => void): Unsubscribe {
  return onSnapshot(ref, { includeMetadataChanges: true }, (snapshot) => use({ value: read(snapshot.data()), pending: snapshot.metadata.hasPendingWrites, stale: snapshot.metadata.fromCache }), fail);
}
function watchAll<T>(source: Query, read: (id: string, data: any) => T, use: Watch<T[]>, fail: (cause: unknown) => void): Unsubscribe {
  return onSnapshot(source, { includeMetadataChanges: true }, (snapshot) => use({ value: snapshot.docs.map((entry) => read(entry.id, entry.data())), pending: snapshot.metadata.hasPendingWrites, stale: snapshot.metadata.fromCache }), fail);
}

/** Lo que va en la copia de seguridad. */
export interface MapCopy {
  name: string; width: number; height: number; grid: Grid; ambient: Ambient; fog: boolean; wallsJson: string; lightsJson: string; notes: string;
  image: { type: Picture['type']; data: string };
  tokens: (Omit<Token, 'id'> & { creature?: string })[];
}
export interface NewMap extends Partial<Pick<StoredMap, 'grid' | 'ambient' | 'fog'>> { name: string; picture: Picture; walls?: Scene['walls']; lights?: Scene['lights']; notes?: string; tokens?: MapCopy['tokens'] }

const base64 = (bytes: Uint8Array) => Bytes.fromUint8Array(bytes).toBase64();

export const mapsApi = {
  watchTable: (campaignId: string, use: Watch<MapTable>, fail: (cause: unknown) => void) =>
    watchDoc(doc(db, 'map_tables', campaignId), (data): MapTable => (data ? { mapId: data.mapId, diagonals: data.diagonals, locked: data.locked } : NO_TABLE), use, fail),
  /** Todos los de la campaña. Solo quien dirige. */
  watchMaps: (campaignId: string, use: Watch<StoredMap[]>, fail: (cause: unknown) => void) =>
    watchAll(query(collection(db, 'maps'), where('campaignId', '==', campaignId)), readMap, (live) => use({ ...live, value: live.value.sort((a, b) => a.order - b.order || a.born - b.born) }), fail),
  /** El que está a la vista. */
  watchMap: (id: string, use: Watch<StoredMap | null>, fail: (cause: unknown) => void) => watchDoc(mapRef(id), (data) => (data ? readMap(id, data) : null), use, fail),
  watchSecret: (id: string, use: Watch<MapSecret>, fail: (cause: unknown) => void) => watchDoc(secretRef(id), readSecret, use, fail),
  /** A los jugadores, las ocultas ni se les piden: las reglas no las entregan. */
  watchTokens: (campaignId: string, mapId: string, all: boolean, use: Watch<Token[]>, fail: (cause: unknown) => void) =>
    watchAll(all ? tokensOf(campaignId, mapId) : query(tokensOf(campaignId, mapId), where('hidden', '==', false)), readToken, use, fail),
  watchAreas: (campaignId: string, mapId: string, use: Watch<SharedArea[]>, fail: (cause: unknown) => void) =>
    watchAll(areasOf(campaignId, mapId), readArea, (live) => use({ ...live, value: live.value.flat() }), fail),
  /** La velocidad de un personaje con sus efectos y estados: el combate los guarda también en la ficha. */
  watchSpeed: (characterId: string, use: (feet: number | null) => void, fail: (cause: unknown) => void) => onSnapshot(doc(db, 'characters', characterId), (snapshot) => {
    if (!snapshot.exists()) { use(null); return; }
    const character = fromDoc<Character>(snapshot);
    use(effectiveSpeed(speedOf(character), character.rules, character.conditions));
  }, fail),
  /** El primer lugar libre, o vacío si ya usó los cinco. */
  newAreaId(mapId: string, areas: Pick<SharedArea, 'id'>[]): string {
    const { uid } = currentUser();
    return Array.from({ length: AREAS }, (_, slot) => `${mapId}_${uid}_${slot}`).find((id) => !areas.some((area) => area.id === id)) ?? '';
  },
  shareArea: (campaignId: string, mapId: string, id: string, { shape, x, y, size, width, angle, label }: Area) =>
    setDoc(doc(db, 'map_areas', id), { campaignId, mapId, userId: currentUser().uid, shape, ...place({ x, y }), size, width, angle, label: label.trim().slice(0, 40) }),
  removeArea: (id: string) => deleteDoc(doc(db, 'map_areas', id)),

  async getPicture(id: string): Promise<Pick<Picture, 'data' | 'type'> | null> {
    const data = (await getDoc(imageRef(id))).data();
    return data ? { data: (data.data as Bytes).toUint8Array(), type: data.type } : null;
  },

  /** Guarda la imagen y el mapa juntos: o están los dos, o ninguno. */
  async createMap(campaignId: string, maps: Pick<StoredMap, 'id' | 'order'>[], map: NewMap): Promise<string> {
    const used = new Set(maps.map(({ id }) => id));
    const id = Array.from({ length: LIMITS.maps }, (_, slot) => `${campaignId}_${slot}`).find((entry) => !used.has(entry));
    if (!id) throw new Error(m.mesa.tooMany(LIMITS.maps));
    const { picture, tokens = [] } = map;
    const { wallsJson, secretWalls } = encodeBoth(map.walls ?? []);
    const batch = writeBatch(db);
    const creatures: Record<string, string> = {};
    for (const { creature, ...token } of tokens.slice(0, LIMITS.tokens)) {
      const ref = doc(collection(db, 'map_tokens'));
      batch.set(ref, { id: ref.id, campaignId, mapId: id, ...tokenFields(token) });
      if (creature) creatures[ref.id] = creature;
    }
    batch.set(imageRef(id), { campaignId, type: picture.type, data: Bytes.fromUint8Array(picture.data) });
    batch.set(secretRef(id), secretData(campaignId, { notes: map.notes ?? '', wallsJson: secretWalls, creatures }));
    batch.set(mapRef(id), {
      id, campaignId, name: map.name.trim().slice(0, 80) || m.mesa.untitled, order: Math.max(-1, ...maps.map(({ order }) => order)) + 1, width: picture.width, height: picture.height,
      // Lo más común es que un mapa tenga unos 30 casilleros de lado; después se ajusta.
      grid: map.grid ?? { size: Math.max(4, Math.round(Math.max(picture.width, picture.height) / 30)), x: 0, y: 0, feet: 5 },
      ambient: map.ambient ?? 'day', fog: map.fog ?? true, wallsJson, lightsJson: encodeLights(map.lights ?? []), epoch: 0, createdAt: Timestamp.now()
    });
    await batch.commit();
    return id;
  },
  setMap: (id: string, fields: Partial<Pick<StoredMap, 'name' | 'fog' | 'epoch'>>) => updateDoc(mapRef(id), fields),
  /** Deja los mapas en este orden, escribiendo solo los que cambian de lugar. */
  async sortMaps(maps: StoredMap[]) {
    const batch = writeBatch(db);
    maps.forEach(({ id, order }, index) => { if (order !== index) batch.update(mapRef(id), { order: index }); });
    await batch.commit();
  },
  setTable: (campaignId: string, table: MapTable) => setDoc(doc(db, 'map_tables', campaignId), { campaignId, ...table }),
  setSecret: (campaignId: string, id: string, secret: MapSecret) => setDoc(secretRef(id), secretData(campaignId, secret)),

  /** Escribe solo lo que cambió, todo junto. */
  async save(campaignId: string, map: StoredMap, secret: MapSecret, { tokens, walls, lights, ...rest }: Change, before: Token[]) {
    const batch = writeBatch(db);
    const fields: Record<string, unknown> = { ...rest };
    if (lights) fields.lightsJson = encodeLights(lights);
    if (walls) {
      const { wallsJson, secretWalls } = encodeBoth(walls);
      // Si lo publicado queda igual no se escribe: hasta el momento de una escritura le diría algo a quien mira.
      if (wallsJson !== map.wallsJson) fields.wallsJson = wallsJson;
      if (secretWalls !== secret.wallsJson) batch.set(secretRef(map.id), secretData(campaignId, { ...secret, wallsJson: secretWalls }));
    }
    if (Object.keys(fields).length) batch.update(mapRef(map.id), fields);
    const old = new Map(before.map((token) => [token.id, token]));
    for (const [id, token] of Object.entries(tokens ?? {})) {
      if (!token) { batch.delete(tokenRef(id)); continue; }
      const had = old.get(id);
      if (!had) { batch.set(tokenRef(id), { id, campaignId, mapId: map.id, ...tokenFields(token as Token) }); continue; }
      const next = tokenFields({ ...had, ...token });
      const named = Object.keys(token) as (keyof typeof next)[];
      batch.update(tokenRef(id), Object.fromEntries(named.map((key) => [key, next[key]])));
    }
    await batch.commit();
  },
  /** Lo único que puede escribir quien juega, y una sola vez: al soltarla. */
  moveToken: (id: string, at: Pick<Token, 'x' | 'y'>) => updateDoc(tokenRef(id), place(at)),
  newTokenId: () => doc(collection(db, 'map_tokens')).id,

  async getExplored(mapId: string, userId: string, epoch: number): Promise<Uint8Array | undefined> {
    const data = (await getDoc(doc(db, 'map_explored', `${mapId}_${userId}`))).data();
    return data?.epoch === epoch ? (data.data as Bytes).toUint8Array() : undefined;
  },
  saveExplored(campaignId: string, mapId: string, epoch: number, data: Uint8Array) {
    const { uid } = currentUser();
    return setDoc(doc(db, 'map_explored', `${mapId}_${uid}`), { campaignId, mapId, userId: uid, epoch, data: Bytes.fromUint8Array(data) });
  },

  async deleteMap(campaignId: string, id: string) {
    const [tokens, areas, explored] = await Promise.all([getDocs(tokensOf(campaignId, id)), getDocs(areasOf(campaignId, id)), getDocs(query(collection(db, 'map_explored'), where('campaignId', '==', campaignId), where('mapId', '==', id)))]);
    // El mapa va en la última tanda: si se corta antes, sigue en la lista y se puede volver a borrar.
    await remove([...tokens.docs, ...areas.docs, ...explored.docs].map(({ ref }) => ref).concat(imageRef(id), secretRef(id), mapRef(id)));
  },
  /** Todo lo de los mapas de una campaña. Se busca antes de borrarla, y se borra después. */
  async collect(campaignId: string): Promise<() => Promise<void>> {
    const [maps, tokens, areas, explored] = await Promise.all(['maps', 'map_tokens', 'map_areas', 'map_explored'].map((name) => getDocs(query(collection(db, name), where('campaignId', '==', campaignId)))));
    const refs = [...explored.docs, ...areas.docs, ...tokens.docs].map(({ ref }) => ref).concat(maps.docs.flatMap(({ id }) => [imageRef(id), secretRef(id), mapRef(id)]));
    return async () => { if (refs.length) await remove([...refs, doc(db, 'map_tables', campaignId)]); };
  },

  async exportMaps(campaignId: string): Promise<MapCopy[]> {
    const maps = (await getDocs(query(collection(db, 'maps'), where('campaignId', '==', campaignId)))).docs.map((entry) => readMap(entry.id, entry.data())).sort((a, b) => a.order - b.order);
    const tokens = await getDocs(query(collection(db, 'map_tokens'), where('campaignId', '==', campaignId)));
    const copies: MapCopy[] = [];
    // De a uno: veinte imágenes juntas son mucha memoria para un celular.
    for (const { id, name, width, height, grid, ambient, fog, wallsJson, lightsJson } of maps) {
      const [picture, secret] = await Promise.all([mapsApi.getPicture(id), getDoc(secretRef(id)).then((entry) => readSecret(entry.data()))]);
      if (!picture) continue;
      copies.push({ name, width, height, grid, ambient, fog, wallsJson: secret.wallsJson || wallsJson, lightsJson, notes: secret.notes, image: { type: picture.type, data: base64(picture.data) },
        tokens: tokens.docs.filter((entry) => entry.data().mapId === id).map((entry) => {
          const { id: key, ...token } = readToken(entry.id, entry.data());
          return { ...token, ...(secret.creatures[key] ? { creature: secret.creatures[key] } : {}) };
        }) });
    }
    return copies;
  },
  /** Suma los mapas de la copia que no estén. Quedan sin mostrar. */
  async restoreMaps(campaignId: string, source: MapCopy[], players: string[], creatures: Map<string, string>): Promise<{ added: number; left: number }> {
    const copies = source.flatMap(readMapCopy);
    const saved = (await getDocs(query(collection(db, 'maps'), where('campaignId', '==', campaignId)))).docs.map((entry) => readMap(entry.id, entry.data()));
    const key = (map: Pick<MapCopy, 'name' | 'width' | 'height' | 'lightsJson'>, walls: string) => JSON.stringify([map.name, map.width, map.height, encodeWalls(publicWalls(decodeWalls(walls)))]);
    const had = new Set(saved.map((map) => key(map, map.wallsJson)));
    const fresh = copies.filter((copy) => !had.has(key(copy, copy.wallsJson)));
    let added = 0;
    for (const { image, tokens, wallsJson, lightsJson, ...copy } of fresh.slice(0, LIMITS.maps - saved.length)) {
      const id = await mapsApi.createMap(campaignId, saved, { ...copy, walls: decodeWalls(wallsJson), lights: decodeLights(lightsJson),
        picture: { type: image.type, data: Bytes.fromBase64String(image.data).toUint8Array(), width: copy.width, height: copy.height },
        // La ficha de alguien que no está en la mesa vuelve como una ficha más.
        tokens: tokens.map(({ userId, characterId, creature, ...token }) => ({ ...token, ...(userId && players.includes(userId) ? { userId, characterId: `${userId}_${campaignId}` } : {}),
          ...(creature ? { creature: creatures.get(creature) ?? creature } : {}) })) });
      saved.push({ id, order: Math.max(-1, ...saved.map(({ order }) => order)) + 1 } as StoredMap);
      added++;
    }
    return { added, left: fresh.length - added };
  }
};

/** Un archivo puede estar cortado o editado a mano: se guarda solo lo que se entiende. */
export function readMapCopy(value: any): MapCopy[] {
  const side = (entry: unknown) => typeof entry === 'number' && Number.isInteger(entry) && entry >= 1 && entry <= 8192;
  const { image } = value;
  if (!side(value.width) || !side(value.height) || !['image/webp', 'image/jpeg'].includes(image?.type) || typeof image.data !== 'string' || image.data.length > (LIMITS.image * 4) / 3 + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image.data)) return [];
  return [{
    name: typeof value.name === 'string' ? value.name.trim().slice(0, 80) : '', width: value.width, height: value.height, grid: readGrid(value.grid),
    ambient: AMBIENTS.includes(value.ambient) ? value.ambient : 'day', fog: value.fog !== false, notes: typeof value.notes === 'string' ? value.notes.slice(0, 10000) : '',
    wallsJson: encodeWalls(decodeWalls(value.wallsJson)), lightsJson: encodeLights(decodeLights(value.lightsJson)), image: { type: image.type, data: image.data },
    tokens: (Array.isArray(value.tokens) ? value.tokens : []).slice(0, LIMITS.tokens).map((entry: any) => {
      const { id: _, ...token } = readToken('', entry);
      return { ...token, ...(typeof entry?.creature === 'string' ? { creature: entry.creature.slice(0, 200) } : {}) };
    })
  }];
}

async function remove(refs: DocumentReference[]) {
  for (let offset = 0; offset < refs.length; offset += 400) {
    const batch = writeBatch(db);
    refs.slice(offset, offset + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}
