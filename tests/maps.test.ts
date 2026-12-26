import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Bytes, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { mapsApi, NO_SECRET, NO_TABLE, type StoredMap } from '../frontend/src/lib/api/maps';
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { encodeBackup, parseBackup } from '../frontend/src/lib/rules/backup';
import { changeOf, decodeWalls, makeWall, tokenFields } from '../frontend/src/lib/mesa/stored';
import { newArea } from '../frontend/src/lib/mesa/measure';
import type { Scene, Token } from '../frontend/src/lib/mesa/scene';
import { createEmptyCharacterForm } from '../frontend/src/lib/types';

let env: RulesTestEnvironment;
function login(uid: string) {
  state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
  state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dnd-maps', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
});
beforeEach(async () => { await env.clearFirestore(); });
afterAll(async () => { await env?.cleanup(); });

const count = async (name: string) => {
  let size = 0;
  await env.withSecurityRulesDisabled(async (context) => { size = (await getDocs(collection(context.firestore() as any, name))).size; });
  return size;
};
const picture = { data: new Uint8Array([82, 73, 70, 70, 1, 2, 3]), type: 'image/webp' as const, width: 1000, height: 800 };
const token = (id: string, more: Partial<Token> = {}): Token => ({ id, name: id, x: 1.5, y: 1.5, size: 'medium', color: '#112233', darkvision: 0, ...more });
const WALLS = [makeWall({ x1: 0, y1: 0, x2: 100, y2: 0 }, 'wall'), makeWall({ x1: 100, y1: 0, x2: 150, y2: 0 }, 'secret'), makeWall({ x1: 150, y1: 0, x2: 300, y2: 0 }, 'wall'), makeWall({ x1: 300, y1: 0, x2: 350, y2: 0 }, 'door')];
const HERO = { bright: 20, dim: 20, color: '#ffc880' };

/** Una mesa con dos mapas: el primero a la vista, con una ficha de cada jugador, un lobo a la vista y una sombra oculta. */
async function table() {
  login('dm');
  const campaign = await api.createCampaign({ name: 'Aventura' });
  const link = await api.invitationLinks.generate(campaign.id, { maxUses: 20, expiresIn: 1 });
  for (const uid of ['lyra', 'bruna']) { login(uid); await api.invitationLinks.join(link.code); }
  login('dm');
  const shown = await mapsApi.createMap(campaign.id, [], { name: 'Cripta', picture, walls: WALLS, notes: 'La sombra ataca en la segunda ronda.', tokens: [
    token('', { name: 'Lyra', userId: 'lyra' }), token('', { name: 'Bruna', userId: 'bruna', light: HERO }), token('', { name: 'Lobo', x: 5.5, creature: 'srd-2024_wolf' } as any), token('', { name: 'Sombra', x: 7.5, hidden: true, light: HERO })] });
  const other = await mapsApi.createMap(campaign.id, [{ id: shown, order: 0 }], { name: 'Guarida secreta', picture, tokens: [token('', { name: 'Dragón', userId: 'lyra' })] });
  await mapsApi.setTable(campaign.id, { ...NO_TABLE, mapId: shown });
  const tokens = Object.fromEntries((await getDocs(query(collection(state.db, 'map_tokens'), where('campaignId', '==', campaign.id)))).docs.map((entry) => [entry.data().name, entry.id])) as Record<string, string>;
  return { c: campaign.id, shown, other, tokens };
}
const seen = (c: string, map: string) => query(collection(state.db, 'map_tokens'), where('campaignId', '==', c), where('mapId', '==', map), where('hidden', '==', false));
const at = (path: string) => doc(state.db, path);

describe('Qué recibe cada quien', () => {
  test('the player gets the shown map, its image and its visible tokens, and nothing else', async () => {
    const { c, shown, other, tokens } = await table();
    login('lyra');
    const map = (await getDoc(at(`maps/${shown}`))).data()!;
    expect((await mapsApi.getPicture(shown))?.data).toEqual(picture.data);
    expect((await getDocs(seen(c, shown))).docs.map((entry) => entry.data().name).sort()).toEqual(['Bruna', 'Lobo', 'Lyra']);
    // La puerta secreta llegó como una pared entera, y nada dice que haya algo reservado.
    expect(decodeWalls(map.wallsJson).map(({ kind, x1, x2 }) => [kind, x1, x2])).toEqual([['wall', 0, 300], ['door', 300, 350]]);
    expect(Object.keys(map).sort()).toEqual(['ambient', 'campaignId', 'createdAt', 'epoch', 'fog', 'grid', 'height', 'id', 'lightsJson', 'name', 'order', 'wallsJson', 'width']);
    for (const path of [`maps/${other}`, `map_images/${other}`, `map_secrets/${shown}`, `map_secrets/${other}`, `map_tokens/${tokens.Sombra}`, `map_tokens/${tokens['Dragón']}`]) await assertFails(getDoc(at(path)));
    await assertFails(getDocs(query(collection(state.db, 'maps'), where('campaignId', '==', c))));
    await assertFails(getDocs(query(collection(state.db, 'map_tokens'), where('campaignId', '==', c), where('mapId', '==', shown))));
    await assertFails(getDocs(query(collection(state.db, 'map_tokens'), where('campaignId', '==', c), where('mapId', '==', shown), where('hidden', '==', true))));
    await assertFails(getDocs(seen(c, other)));
    await assertFails(getDocs(query(collection(state.db, 'map_explored'), where('campaignId', '==', c))));
  });
  test('a creature token does not say which creature it is', async () => {
    const { tokens } = await table();
    login('lyra');
    expect(JSON.stringify((await getDoc(at(`map_tokens/${tokens.Lobo}`))).data())).not.toContain('wolf');
  });
  test('someone outside the campaign gets nothing', async () => {
    const { c, shown, tokens } = await table();
    login('ajena');
    for (const path of [`map_tables/${c}`, `maps/${shown}`, `map_images/${shown}`, `map_secrets/${shown}`, `map_tokens/${tokens.Lyra}`, `map_explored/${shown}_lyra`]) {
      if (path.startsWith('map_explored')) { await mapsApi.getExplored(shown, 'lyra', 0); continue; } // Todavía no existe: no dice nada.
      await assertFails(getDoc(at(path)));
    }
    await assertFails(getDocs(seen(c, shown)));
    await assertFails(mapsApi.moveToken(tokens.Lyra, { x: 2, y: 2 }));
    await assertFails(mapsApi.saveExplored(c, shown, 0, new Uint8Array(4)));
  });
  test('with no map on the table, players read none; the DM keeps working', async () => {
    const { c, shown } = await table();
    await mapsApi.setTable(c, NO_TABLE);
    login('bruna');
    expect((await getDoc(at(`map_tables/${c}`))).data()?.mapId).toBe('');
    await assertFails(getDoc(at(`maps/${shown}`)));
    await assertFails(getDoc(at(`map_images/${shown}`)));
    await assertFails(getDocs(seen(c, shown)));
    login('dm');
    await assertSucceeds(getDoc(at(`map_secrets/${shown}`)));
  });
  test('hiding a token takes it off the player live, without saying anything else about it', async () => {
    const { c, shown, tokens } = await table();
    login('lyra');
    const player = state.db;
    const got: Record<string, any>[][] = [];
    const stop = onSnapshot(query(collection(player, 'map_tokens'), where('campaignId', '==', c), where('mapId', '==', shown), where('hidden', '==', false)), (rows) => got.push(rows.docs.map((entry) => entry.data())));
    await vi.waitFor(() => expect(got.at(-1)).toHaveLength(3));
    login('dm');
    await updateDoc(at(`map_tokens/${tokens.Lobo}`), { hidden: true, x: 40.5 });
    await vi.waitFor(() => expect(got.at(-1)).toHaveLength(2));
    expect(JSON.stringify(got)).not.toContain('40.5');
    await updateDoc(at(`map_tokens/${tokens.Lobo}`), { hidden: false });
    await vi.waitFor(() => expect(got.at(-1)!.find(({ name }) => name === 'Lobo')?.x).toBe(40.5));
    stop();
  });
});

describe('Mover fichas', () => {
  test('each player moves their own, and only moves it', async () => {
    const { tokens } = await table();
    login('lyra');
    await assertSucceeds(mapsApi.moveToken(tokens.Lyra, { x: 3.5, y: 2.5 }));
    await assertFails(mapsApi.moveToken(tokens.Bruna, { x: 3.5, y: 2.5 }));
    await assertFails(mapsApi.moveToken(tokens.Lobo, { x: 3.5, y: 2.5 }));
    await assertFails(mapsApi.moveToken(tokens.Sombra, { x: 3.5, y: 2.5 }));
    await assertFails(mapsApi.moveToken(tokens['Dragón'], { x: 3.5, y: 2.5 })); // Es suya, pero ese mapa no está a la vista.
    for (const patch of [{ name: 'Otra' }, { darkvision: 300 }, { size: 'tiny' }, { hidden: true }, { userId: 'bruna' }, { light: HERO }, { x: 'lejos' }, { x: 99999 }]) await assertFails(updateDoc(at(`map_tokens/${tokens.Lyra}`), patch));
    await assertFails(deleteDoc(at(`map_tokens/${tokens.Lyra}`)));
    await assertFails(setDoc(at('map_tokens/nueva'), { ...(await getDoc(at(`map_tokens/${tokens.Lyra}`))).data(), id: 'nueva' }));
  });
  test('a locked token does not move, nor any when all are locked; the DM still can', async () => {
    const { c, shown, tokens } = await table();
    await updateDoc(at(`map_tokens/${tokens.Lyra}`), { locked: true });
    login('lyra');
    await assertFails(mapsApi.moveToken(tokens.Lyra, { x: 3.5, y: 2.5 }));
    await assertFails(updateDoc(at(`map_tokens/${tokens.Lyra}`), { locked: false }));
    login('dm');
    await assertSucceeds(mapsApi.moveToken(tokens.Lyra, { x: 3.5, y: 2.5 }));
    await mapsApi.setTable(c, { mapId: shown, diagonals: 'alternate', locked: true });
    login('bruna');
    await assertFails(mapsApi.moveToken(tokens.Bruna, { x: 3.5, y: 2.5 }));
    await assertFails(mapsApi.setTable(c, { mapId: shown, diagonals: 'simple', locked: false }));
  });
  test('a hidden token does not move for its player', async () => {
    const { tokens } = await table();
    await updateDoc(at(`map_tokens/${tokens.Lyra}`), { hidden: true });
    login('lyra');
    await assertFails(mapsApi.moveToken(tokens.Lyra, { x: 3.5, y: 2.5 }));
  });
});

describe('Lo que solo hace quien dirige', () => {
  test('a player cannot write maps, images, secrets or the table', async () => {
    const { c, shown } = await table();
    login('lyra');
    await assertFails(mapsApi.setMap(shown, { name: 'Mío' }));
    await assertFails(updateDoc(at(`maps/${shown}`), { wallsJson: '[]' }));
    await assertFails(mapsApi.createMap(c, [{ id: shown, order: 0 }, { id: `${c}_1`, order: 1 }], { name: 'Mío', picture }));
    await assertFails(mapsApi.setSecret(c, shown, NO_SECRET));
    await assertFails(deleteDoc(at(`map_images/${shown}`)));
    await assertFails(deleteDoc(at(`map_tables/${c}`)));
  });
  test('there are 20 places for maps, and the image never changes', async () => {
    const { c, shown } = await table();
    await assertFails(setDoc(at(`maps/${c}_20`), { ...(await getDoc(at(`maps/${shown}`))).data(), id: `${c}_20` }));
    await assertFails(setDoc(at(`map_images/${c}_20`), { campaignId: c, type: 'image/webp', data: Bytes.fromUint8Array(picture.data) }));
    await assertFails(updateDoc(at(`map_images/${shown}`), { type: 'image/jpeg' }));
    await assertFails(updateDoc(at(`maps/${shown}`), { width: 5 }));
    await expect(mapsApi.createMap(c, Array.from({ length: 20 }, (_, slot) => ({ id: `${c}_${slot}`, order: slot })), { name: 'Otro', picture })).rejects.toThrow('20');
    await assertFails(setDoc(at(`map_images/${c}_2`), { campaignId: c, type: 'image/webp', data: Bytes.fromUint8Array(new Uint8Array(716801)) }));
    await assertSucceeds(setDoc(at(`map_images/${c}_2`), { campaignId: c, type: 'image/webp', data: Bytes.fromUint8Array(new Uint8Array(716800)) }));
  });
  test('the DM of another campaign cannot touch these maps', async () => {
    const { c, shown, tokens } = await table();
    login('otra'); const mine = await api.createCampaign({ name: 'Otra mesa' });
    await assertFails(getDoc(at(`maps/${shown}`)));
    await assertFails(setDoc(at(`map_tokens/${tokens.Lyra}`), { id: tokens.Lyra, campaignId: mine.id, mapId: `${mine.id}_0`, ...tokenFields(token('a')) }));
    await assertFails(setDoc(at('map_tokens/x'), { id: 'x', campaignId: mine.id, mapId: shown, ...tokenFields(token('a')) }));
    await assertFails(mapsApi.setTable(mine.id, { ...NO_TABLE, mapId: shown }));
    await assertFails(mapsApi.deleteMap(c, shown));
  });
  test('saving writes only what changed, and opening the secret door publishes it as an ordinary door', async () => {
    const { c, shown } = await table();
    const first = async (id: string) => new Promise<StoredMap>((done, fail) => { const stop = mapsApi.watchMap(id, ({ value, stale }) => { if (value && !stale) { queueMicrotask(() => stop()); done(value); } }, fail); });
    const map = await first(shown);
    const before: Scene = { width: 1000, height: 800, grid: map.grid, ambient: map.ambient, walls: WALLS, lights: [], tokens: [] };
    const after = { ...before, walls: before.walls.map((wall) => (wall.kind === 'secret' ? { ...wall, open: true } : wall)) };
    const secret = { notes: 'n', wallsJson: '', creatures: {} };
    await mapsApi.save(c, map, secret, changeOf(before, after)!, []);
    login('lyra');
    expect(decodeWalls((await getDoc(at(`maps/${shown}`))).data()!.wallsJson).map(({ kind, open }) => [kind, !!open])).toEqual([['wall', false], ['door', true], ['wall', false], ['door', false]]);
    login('dm');
    expect(decodeWalls((await getDoc(at(`map_secrets/${shown}`))).data()!.wallsJson).map(({ kind }) => kind)).toEqual(['wall', 'secret', 'wall', 'door']);
  });
});

describe('Lo explorado', () => {
  test('it belongs to each player: another one cannot read it or write it', async () => {
    const { c, shown } = await table();
    login('lyra');
    expect(await mapsApi.getExplored(shown, 'lyra', 0)).toBeUndefined();
    await mapsApi.saveExplored(c, shown, 0, new Uint8Array([7, 7]));
    expect(await mapsApi.getExplored(shown, 'lyra', 0)).toEqual(new Uint8Array([7, 7]));
    await assertFails(setDoc(at(`map_explored/${shown}_bruna`), { campaignId: c, mapId: shown, userId: 'bruna', epoch: 0, data: Bytes.fromUint8Array(new Uint8Array(2)) }));
    await assertFails(setDoc(at(`map_explored/${shown}_lyra`), { campaignId: c, mapId: shown, userId: 'lyra', epoch: 0, data: Bytes.fromUint8Array(new Uint8Array(8193)) }));
    login('bruna');
    await assertFails(mapsApi.getExplored(shown, 'lyra', 0));
    login('dm');
    expect(await mapsApi.getExplored(shown, 'lyra', 0)).toEqual(new Uint8Array([7, 7]));
  });
  test('erasing it is one write, and what was saved before no longer counts', async () => {
    const { c, shown } = await table();
    login('lyra'); await mapsApi.saveExplored(c, shown, 0, new Uint8Array([7]));
    login('dm'); await mapsApi.setMap(shown, { epoch: 1 });
    login('lyra'); expect(await mapsApi.getExplored(shown, 'lyra', 1)).toBeUndefined();
  });
});

describe('Áreas a la vista', () => {
  const area = newArea({ x: 5, y: 5 }, { shape: 'cone', size: 15, angle: 45, label: 'Manos ardientes' });
  const areas = (c: string, map: string) => getDocs(query(collection(state.db, 'map_areas'), where('campaignId', '==', c), where('mapId', '==', map)));
  test('anyone at the table shows theirs, everyone sees it, and it is removed by its author or the DM', async () => {
    const { c, shown } = await table();
    login('lyra');
    const id = mapsApi.newAreaId(shown, []);
    await assertSucceeds(mapsApi.shareArea(c, shown, id, area));
    await assertSucceeds(mapsApi.shareArea(c, shown, id, { ...area, angle: 90 }));
    login('bruna');
    expect((await areas(c, shown)).docs.map((entry) => entry.data())).toMatchObject([{ userId: 'lyra', angle: 90, label: 'Manos ardientes' }]);
    await assertFails(mapsApi.removeArea(id));
    await assertFails(updateDoc(at(`map_areas/${id}`), { angle: 0 }));
    login('dm');
    await assertFails(updateDoc(at(`map_areas/${id}`), { angle: 0 }));
    await assertSucceeds(mapsApi.removeArea(id));
    login('lyra');
    await assertSucceeds(mapsApi.shareArea(c, shown, id, area));
    await assertSucceeds(mapsApi.removeArea(id));
  });
  test('five each, and only what an area can be', async () => {
    const { c, shown } = await table();
    login('lyra');
    const ids: { id: string }[] = [];
    for (let i = 0; i < 5; i++) { const id = mapsApi.newAreaId(shown, ids); await mapsApi.shareArea(c, shown, id, area); ids.push({ id }); }
    expect(mapsApi.newAreaId(shown, ids)).toBe('');
    const good = (await getDoc(at(`map_areas/${ids[0].id}`))).data()!;
    await assertFails(setDoc(at(`map_areas/${shown}_lyra_5`), good));
    await assertFails(setDoc(at(`map_areas/${shown}_bruna_0`), good));
    await assertFails(setDoc(at(`map_areas/${shown}_bruna_0`), { ...good, userId: 'bruna' }));
    for (const patch of [{ shape: 'estrella' }, { size: 0 }, { size: 5000 }, { angle: 400 }, { label: 'x'.repeat(41) }, { x: 'a' }, { extra: 1 }]) await assertFails(setDoc(at(`map_areas/${ids[0].id}`), { ...good, ...patch }));
  });
  test('nobody outside sees them, nor a player on a map that is not on the table', async () => {
    const { c, shown, other } = await table();
    const id = mapsApi.newAreaId(other, []);
    await assertSucceeds(mapsApi.shareArea(c, other, id, area));
    login('lyra');
    await assertFails(areas(c, other));
    await assertFails(mapsApi.shareArea(c, other, mapsApi.newAreaId(other, []), area));
    login('ajeno');
    await assertFails(areas(c, shown));
    await assertFails(mapsApi.shareArea(c, shown, mapsApi.newAreaId(shown, []), area));
  });
});

describe('Borrar y copiar', () => {
  test('deleting a map deletes everything it had, and its place can be used again', async () => {
    const { c, shown } = await table();
    login('lyra'); await mapsApi.saveExplored(c, shown, 0, new Uint8Array([7]));
    await mapsApi.shareArea(c, shown, mapsApi.newAreaId(shown, []), newArea({ x: 1, y: 1 }));
    login('dm');
    await mapsApi.setTable(c, NO_TABLE);
    await mapsApi.deleteMap(c, shown);
    expect(await count('map_areas')).toBe(0);
    expect([await count('maps'), await count('map_images'), await count('map_secrets'), await count('map_tokens'), await count('map_explored')]).toEqual([1, 1, 1, 1, 0]);
    expect(await mapsApi.createMap(c, [{ id: `${c}_1`, order: 1 }], { name: 'Nuevo', picture })).toBe(shown);
  });
  test('deleting the campaign leaves none of its maps taking up space', async () => {
    const { c, shown } = await table();
    login('lyra'); await mapsApi.saveExplored(c, shown, 0, new Uint8Array([7]));
    await mapsApi.shareArea(c, shown, mapsApi.newAreaId(shown, []), newArea({ x: 1, y: 1 }));
    login('dm'); await api.deleteCampaign(c);
    for (const name of ['maps', 'map_areas', 'map_images', 'map_secrets', 'map_tokens', 'map_explored', 'map_tables']) expect([name, await count(name)]).toEqual([name, 0]);
  });
  test('deleting a campaign without maps works as always', async () => {
    login('dm'); const c = await api.createCampaign({ name: 'Vacía' });
    await api.deleteCampaign(c.id);
    expect(await api.getCampaigns()).toEqual([]);
  });
  test('the campaign copy carries the maps, and loading it does not show or repeat them', async () => {
    const { c } = await table();
    const file = encodeBackup(await api.exportCampaign(c));
    const read = parseBackup(file);
    if (read.kind !== 'campaign') throw new Error();
    expect(read.campaign.maps).toHaveLength(2);
    const again = await api.restoreCampaign(c, read.campaign, { characters: [], templates: false, notes: false, maps: true });
    expect([again.maps, again.failed]).toEqual([{ added: 0, left: 0 }, []]);

    const next = await api.createCampaign({ name: 'Otra vuelta' });
    const link = await api.invitationLinks.generate(next.id, { maxUses: 5, expiresIn: 1 });
    login('lyra'); await api.invitationLinks.join(link.code); login('dm');
    const report = await api.restoreCampaign(next.id, read.campaign, { characters: [], templates: false, notes: false, maps: true });
    expect([report.maps, report.failed]).toEqual([{ added: 2, left: 0 }, []]);
    const id = `${next.id}_0`;
    expect((await getDoc(at(`maps/${id}`))).data()).toMatchObject({ name: 'Cripta', width: 1000 });
    expect((await mapsApi.getPicture(id))?.data).toEqual(picture.data);
    expect((await getDoc(at(`map_secrets/${id}`))).data()!.notes).toContain('segunda ronda');
    expect(decodeWalls((await getDoc(at(`map_secrets/${id}`))).data()!.wallsJson).filter(({ kind }) => kind === 'secret')).toHaveLength(1);
    const tokens = (await getDocs(query(collection(state.db, 'map_tokens'), where('campaignId', '==', next.id), where('mapId', '==', id)))).docs.map((entry) => entry.data());
    expect(tokens.find(({ name }) => name === 'Lyra')).toMatchObject({ userId: 'lyra', characterId: `lyra_${next.id}` });
    expect(tokens.find(({ name }) => name === 'Bruna')).toMatchObject({ userId: '', characterId: '' }); // No está en esta mesa.
    expect(tokens.find(({ name }) => name === 'Sombra')).toMatchObject({ hidden: true });
    expect((await getDoc(at(`map_tables/${next.id}`))).exists()).toBe(false);
  });
  test('a copy from before the maps, or with a damaged one, loads the rest', async () => {
    const { c } = await table();
    const copy = JSON.parse(encodeBackup(await api.exportCampaign(c)));
    copy.campaign.maps[0].image.data = '<script>';
    const damaged = parseBackup(JSON.stringify(copy));
    if (damaged.kind !== 'campaign') throw new Error();
    const next = await api.createCampaign({ name: 'Otra vuelta' });
    expect((await api.restoreCampaign(next.id, damaged.campaign, { characters: [], templates: false, notes: false, maps: true })).maps).toEqual({ added: 1, left: 0 });
    delete copy.campaign.maps;
    expect(parseBackup(JSON.stringify(copy))).toMatchObject({ campaign: { maps: [] } });
  });
});

// Se usa para que el archivo falle si cambia la forma de crear personajes que esperan las fichas.
test('a character id is its player and its campaign', async () => {
  const { c } = await table();
  login('lyra');
  expect((await api.createCharacter(c, { ...createEmptyCharacterForm(), name: 'Lyra' })).id).toBe(`lyra_${c}`);
});
