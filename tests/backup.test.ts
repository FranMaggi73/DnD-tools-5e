import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, Timestamp, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { fundId } from '../frontend/src/lib/api/holders';
import { sparkInventory as inventory } from '../frontend/src/lib/api/sparkInventory';
import { backupFileName, encodeBackup, parseBackup, type Backup } from '../frontend/src/lib/rules/backup';
import { normalizeBuild } from '../frontend/src/lib/rules/characterBuilder';
import { createEmptyCharacterForm, type Character } from '../frontend/src/lib/types';

// Bajar una copia y volver a cargarla: que vuelva todo, y que un archivo cualquiera no pueda romper nada.
let env: RulesTestEnvironment;
function login(uid: string) {
  state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
  state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dnd-backup',
    firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
  const network = globalThis.fetch;
  vi.stubGlobal('fetch', async (path: any, init?: any) => typeof path === 'string' && path.startsWith('/catalog/')
    ? new Response(await readFile(resolve('frontend/static', `.${path}`), 'utf8')) : network(path, init));
});
beforeEach(async () => { await env.clearFirestore(); });
afterAll(async () => { vi.unstubAllGlobals(); await env?.cleanup(); });

async function campaign(name: string, players: string[]) {
  login('dm');
  const c = await api.createCampaign({ name });
  const link = await api.invitationLinks.generate(c.id, { maxUses: 5, expiresIn: 1 });
  for (const uid of players) { login(uid); await api.invitationLinks.join(link.code); }
  login('dm');
  return c;
}
/** Una ficha con todo lo que se puede perder: clases, vida, efectos, objetos, monedas y contadores. */
async function hero(campaignId: string) {
  login('lyra');
  const form = { ...createEmptyCharacterForm(), name: 'Lyra', level: 5, maxHp: 38, armorClass: 16, initiativeBonus: 2 };
  form.abilityScores = { ...form.abilityScores, dexterity: 16, wisdom: 14 };
  form.savingThrows = { ...form.savingThrows, wisdom: true };
  form.skills = form.skills.map((skill) => (skill.name === 'Stealth' ? { ...skill, proficient: true, expertise: true } : skill));
  form.build = normalizeBuild({ class: { key: 'srd-2024_cleric', name: 'Cleric' }, hitDie: 8, slots: [4, 3, 2], weapons: 'simple', spells: [{ key: 'srd-2024_bless', name: 'Bless', level: 1, prepared: true }] });
  const created = await api.createCharacter(campaignId, form);
  await api.applyCharacterHealth(created.id, { type: 'damage', amount: 9 });
  await api.applyCharacterHealth(created.id, { type: 'concentration', name: 'Bless' });
  await api.changeResource(created.id, { kind: 'add', pools: [{ id: 'slot1', name: 'Espacios nivel 1', current: 1, max: 4, recovery: 'long' }] });
  await inventory.createItem(created.id, { name: 'Maza', type: 'weapon', quantity: 1, value: 5, weaponData: { weaponType: 'simple', damageDice: '1d6', damageType: 'bludgeoning', properties: { versatile: '1d8' }, magicBonus: 1, isMagical: true, requiresAttunement: true } });
  const ring = await inventory.createItem(created.id, { name: 'Anillo', type: 'other', quantity: 1, value: 0, isMagical: true, requiresAttunement: true });
  await inventory.attuneItem(ring.id, true);
  await inventory.createItem(created.id, { name: 'Antorcha', type: 'other', quantity: 7, value: 0.01 });
  await inventory.updateCurrency(created.id, { gold: 42, copper: 3 });
  return (await api.exportCharacter(created.id)) as Extract<Backup, { kind: 'character' }>;
}
const plain = (copy: any) => ({ ...copy, items: [...copy.items].sort((a: any, b: any) => a.name.localeCompare(b.name)), playerName: '' });
const throughFile = <T extends Backup>(backup: T) => parseBackup(encodeBackup(backup)) as T;

describe('El archivo', () => {
  test('el nombre sirve en cualquier sistema', () => {
    expect(backupFileName('character', 'Ñandú «el Rápido»', new Date(2026, 2, 8))).toBe('personaje-nandu-el-rapido-2026-03-08.json');
    expect(backupFileName('campaign', '¿?', new Date(2026, 11, 1))).toBe('campania-2026-12-01.json');
  });

  test('rechaza lo que no es una copia y explica por qué', () => {
    for (const source of ['', 'hola', '[]', 'null', '{}', '{"app":"otra"}']) expect(() => parseBackup(source)).toThrow('no es una copia');
    expect(() => parseBackup(JSON.stringify({ app: 'grimorio-de-aventuras', version: 2 }))).toThrow('versión más nueva');
    expect(() => parseBackup(JSON.stringify({ app: 'grimorio-de-aventuras', version: 1, kind: 'character', character: {} }))).toThrow('le falta la ficha');
    expect(() => parseBackup(JSON.stringify({ app: 'grimorio-de-aventuras', version: 1, kind: 'campaign' }))).toThrow('incompleto');
  });

  test('un archivo editado a mano queda dentro de lo permitido', () => {
    const read = (character: object) => (parseBackup(JSON.stringify({ app: 'grimorio-de-aventuras', version: 1, kind: 'character', character })) as any).character;
    const odd = read({ userId: 5, form: { name: ' Rara ', level: 99, maxHp: -4, armorClass: 'x', abilityScores: { strength: 80 }, skills: 'no' },
      health: { currentHp: 5000, conditions: ['Prone', 'Volando'], rules: { exhaustion: 40, resistances: ['fire', 'nada'], hitDiceSpent: 90, effects: [{ id: 'mal id!', condition: 'Prone', source: '', rounds: 1, expires: 'end' }] } },
      items: [{ name: 'Espada', type: 'nave', quantity: 0, value: -3, attuned: true, characterId: 'otro' }], currency: { gold: -5, silver: 2.5 }, pools: [{ id: 'x' }] });
    expect(odd.form).toMatchObject({ name: 'Rara', level: 20, maxHp: 1, armorClass: 10, abilityScores: { strength: 30, wisdom: 10 } });
    expect(odd.health).toMatchObject({ currentHp: 0, conditions: ['Prone'], rules: { lifeState: 'dead', exhaustion: 6, resistances: ['fire'], hitDiceSpent: 20, effects: [] } });
    expect(odd.items).toEqual([{ name: 'Espada', type: 'other', description: '', quantity: 1, value: 0 }]);
    expect([odd.userId, odd.currency.gold, odd.currency.silver, odd.pools]).toEqual(['', 0, 0, []]);
    expect(() => read({ form: { name: 'Lyra' }, items: [{ name: 'Hacha', type: 'weapon', weaponData: { damageDice: '9d9', damageType: 'fire' } }] })).toThrow('No se puede cargar «Hacha»: el daño del arma no es válido.');
  });
});

describe('Un personaje', () => {
  test('vuelve entero después de borrarlo', async () => {
    const c = await campaign('Aventura', ['lyra']);
    const saved = await hero(c.id);
    expect(saved.character).toMatchObject({ form: { armorClass: 16, class: 'Cleric' }, health: { currentHp: 29, rules: { concentration: 'Bless' } }, currency: { gold: 42 } });
    expect(saved.character.items).toHaveLength(3);
    await api.deleteCharacter(`lyra_${c.id}`);
    await api.restoreCharacter(c.id, 'lyra', throughFile(saved).character);
    const again = (await api.exportCharacter(`lyra_${c.id}`)) as typeof saved;
    expect(plain(again.character)).toEqual(plain(throughFile(saved).character));
    // Los compañeros vuelven a verlo, y la ficha se puede seguir usando.
    expect(await api.getPublicCharacters(c.id)).toMatchObject([{ name: 'Lyra', currentHp: 29, armorClass: 16 }]);
    await api.changeResource(`lyra_${c.id}`, { kind: 'adjust', id: 'slot1', delta: 1 });
    await api.restCharacter(`lyra_${c.id}`, 'long');
  });

  test('reemplaza la ficha actual sin dejar restos', async () => {
    const c = await campaign('Aventura', ['lyra']);
    const saved = throughFile(await hero(c.id));
    const id = `lyra_${c.id}`;
    await api.updateCharacter(id, { ...createEmptyCharacterForm(), name: 'Otra', level: 1, maxHp: 9 });
    await inventory.createItem(id, { name: 'De más', type: 'other', quantity: 1, value: 0 });
    await inventory.updateCurrency(id, { gold: 0 });
    await api.restoreCharacter(c.id, 'lyra', saved.character);
    expect(plain(((await api.exportCharacter(id)) as typeof saved).character)).toEqual(plain(saved.character));
  });

  test('en combate no se puede reemplazar', async () => {
    const c = await campaign('Aventura', ['lyra']);
    const saved = throughFile(await hero(c.id));
    login('dm');
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    await api.addCombatant(encounter.id, { type: 'character', characterId: `lyra_${c.id}`, initiative: 10, maxHp: 10, armorClass: 10 });
    await expect(api.restoreCharacter(c.id, 'lyra', saved.character)).rejects.toThrow('está en combate');
    expect((await inventory.getInventory(`lyra_${c.id}`)).items).toHaveLength(3);
  });

  test('entra un inventario lleno', async () => {
    const c = await campaign('Aventura', ['lyra']);
    const saved = throughFile(await hero(c.id));
    const items = Array.from({ length: 500 }, (_, index) => ({ ...saved.character.items[0], name: `Objeto ${index}` }));
    await api.restoreCharacter(c.id, 'lyra', { ...saved.character, items });
    await api.restoreCharacter(c.id, 'lyra', { ...saved.character, items });
    expect((await inventory.getInventory(`lyra_${c.id}`)).items).toHaveLength(500);
  }, 60000);
});

describe('La campaña', () => {
  test('el DM la repone en otra campaña con los mismos jugadores', async () => {
    const first = await campaign('Aventura', ['lyra', 'bruna']);
    await hero(first.id);
    login('bruna');
    await api.createCharacter(first.id, { ...createEmptyCharacterForm(), name: 'Bruna' });
    await api.createNote(first.id, { title: 'Diario de Bruna', content: 'No confío en el DM', isShared: false, category: 'other', tags: [] });
    login('dm');
    await api.createNote(first.id, { title: 'La posadera miente', content: 'Es una súcubo', isShared: false, category: 'npc', tags: ['phandalin'] });
    await api.createNote(first.id, { title: 'Sesión 1', content: 'Llegaron', isShared: true, category: 'session', tags: [] });
    await api.saveEncounterTemplate(first.id, 'Emboscada', [{ name: 'Goblin', initiative: 12, maxHp: 7, armorClass: 15, hideStats: true, notes: 'Huye' }, { name: 'Jefe', initiative: 8, maxHp: 30, armorClass: 16, hideStats: false }]);
    const rope = { name: 'Rope', type: 'tool', quantity: 2, value: 1 };
    await inventory.createItem(fundId(first.id), rope);
    await inventory.createUnidentified(fundId(first.id), { ...rope, name: 'Rope of Climbing', quantity: 1 }, { name: 'Soga que brilla', description: '' });
    await inventory.updateCurrency(fundId(first.id), { gold: 300 });
    const backup = (await api.exportCampaign(first.id)) as Extract<Backup, { kind: 'campaign' }>;
    // El DM no puede leer las notas personales de un jugador, así que tampoco salen en su archivo.
    expect(encodeBackup(backup)).not.toContain('No confío');
    expect(backup.campaign.characters.map((copy) => copy.playerName).sort()).toEqual(['bruna', 'lyra']);
    await api.deleteCampaign(first.id);

    const second = await campaign('Aventura, otra vez', ['lyra']);
    const file = throughFile(backup);
    const everything = { characters: ['lyra', 'bruna'], fund: true, templates: true, notes: true };
    await inventory.createItem(fundId(second.id), { ...rope, name: 'Lo que había' });
    const report = await api.restoreCampaign(second.id, file.campaign, everything);
    expect(report).toMatchObject({ characters: ['Lyra'], fund: true, templates: 1, notes: 2 });
    // Bruna no está en la mesa: su ficha no se puede crear en su nombre.
    expect(report.failed.map((entry) => entry.name)).toEqual(['Bruna']);
    const again = (await api.exportCampaign(second.id)) as typeof backup;
    expect(plain(again.campaign.characters[0])).toEqual(plain(file.campaign.characters.find((copy) => copy.userId === 'lyra')));
    const byName = (rows: any[]) => [...rows].sort((a, b) => a.name.localeCompare(b.name));
    expect({ ...again.campaign.fund, items: byName(again.campaign.fund!.items) }).toEqual({ ...file.campaign.fund, items: byName(file.campaign.fund!.items) });
    expect(byName(again.campaign.fund!.items).map((item) => [item.name, item.secret?.name])).toEqual([['Rope', undefined], ['Soga que brilla', 'Rope of Climbing']]);
    expect(again.campaign.templates).toEqual(file.campaign.templates);
    const byTitle = (rows: any[]) => [...rows].sort((a, b) => a.title.localeCompare(b.title));
    expect(byTitle(again.campaign.notes)).toEqual(byTitle(file.campaign.notes));
    // Volver a cargarla no duplica nada.
    expect(await api.restoreCampaign(second.id, file.campaign, { ...everything, characters: ['lyra'] })).toMatchObject({ templates: 0, notes: 0, failed: [] });
    // La jugadora maneja su ficha como siempre.
    login('lyra');
    expect((await getDocs(query(collection(state.db, 'characters'), where('campaignId', '==', second.id), where('userId', '==', 'lyra')))).size).toBe(1);
    await api.applyCharacterHealth(`lyra_${second.id}`, { type: 'heal', amount: 3 });
  });

  test('solo el DM crea la ficha de otra persona, y solo si está en la mesa', async () => {
    const c = await campaign('Aventura', ['lyra', 'bruna']);
    await hero(c.id);
    const sheet: any = (await getDoc(doc(state.db, 'characters', `lyra_${c.id}`))).data();
    const forUser = (userId: string) => ({ ...sheet, id: `${userId}_${c.id}`, userId, updatedAt: Timestamp.now() });
    login('lyra');
    await assertFails(setDoc(doc(state.db, 'characters', `bruna_${c.id}`), forUser('bruna')));
    login('dm');
    await assertFails(setDoc(doc(state.db, 'characters', `ajeno_${c.id}`), forUser('ajeno')));
    await assertFails(setDoc(doc(state.db, 'characters', `bruna_${c.id}`), { ...forUser('bruna'), userId: 'lyra' }));
    await setDoc(doc(state.db, 'characters', `bruna_${c.id}`), forUser('bruna'));
    // Una jugadora no baja la campaña entera.
    login('lyra');
    await expect(api.exportCampaign(c.id)).rejects.toThrow();
  });
});
