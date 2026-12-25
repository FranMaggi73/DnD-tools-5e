import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { getCreature } from '../frontend/src/lib/api/creatures';
import { encodeBackup, parseBackup, type Backup } from '../frontend/src/lib/rules/backup';
import { attackText, creatureSheet, encodeCreature, ownId, readCreature } from '../frontend/src/lib/rules/creatures';
import { diceInText } from '../frontend/src/lib/rules/dice';
import { monsterDefenses, monsterInitiative, monsterLegendary, monsterSave } from '../frontend/src/lib/rules/monsters';

const wolf = {
  name: 'Lobo de ceniza', size: 'Large', type: 'Beast', armor_class: 14, hit_points: 45, challenge_rating: '3', strength: 16, dexterity: 14, constitution: 15, wisdom: 12,
  constitution_save: 5, speed: { walk: 50, fly: null }, skills: { perception: 5 }, damage_immunities: 'fuego', damage_vulnerabilities: 'frío',
  actions: [{ name: 'Mordisco', desc: 'Ataque cuerpo a cuerpo: +6 para impactar, alcance 5 pies. Impacto: 2d6+4 de daño perforante.' }]
};
const rolls = (text: string) => diceInText(text).flatMap((part) => (part.formula ? [`${part.kind} ${part.formula}`] : []));

describe('La ficha de una criatura propia', () => {
  test('keeps only what a sheet can hold and reads like one of the catalogue', () => {
    const { name, creatureJson } = encodeCreature({ ...wolf, userId: 'otro', speed: { walk: 50, fly: null, truco: 9 }, skills: { perception: 5, inventada: 3 } });
    const read = readCreature('abc', creatureJson);
    expect(name).toBe('Lobo de ceniza');
    expect(read).toMatchObject({ slug: 'own_abc', hit_points: 45, speed: { walk: 50 }, skills: { perception: 5 }, intelligence: 10 });
    expect(creatureJson).not.toMatch(/truco|inventada|otro/);
    expect(monsterSave(read, 'constitution')).toBe(5);
    // Sin bono propio, la salvación acompaña a la característica.
    expect(monsterSave(read, 'strength')).toBe(3);
    expect(monsterInitiative(read)).toBe(2);
    expect(monsterInitiative(creatureSheet({ ...wolf, initiative_bonus: 7 }))).toBe(7);
    expect(monsterLegendary(read)).toBe(0);
    expect(() => creatureSheet({ ...wolf, name: '  ' })).toThrow('nombre');
    expect(() => encodeCreature({ ...wolf, actions: Array.from({ length: 40 }, () => ({ name: 'Larga', desc: 'x'.repeat(5000) })) })).toThrow('larga');
  });
  test('damage types written in Spanish apply like the ones of the catalogue', () => {
    expect(monsterDefenses(creatureSheet(wolf))).toEqual({ resistances: [], vulnerabilities: ['cold'], immunities: ['fire'] });
    expect(monsterDefenses({ damage_resistances: 'Ácido, relámpago y necrótico; contundente, perforante y cortante de armas no mágicas' }).resistances).toEqual(['acid', 'lightning', 'necrotic']);
    expect(monsterDefenses({ damage_resistances: 'fuego mientras esté en la oscuridad' }).resistances).toEqual([]);
    expect(monsterDefenses({ damage_immunities: 'daño psíquico, trueno' }).immunities).toEqual(['psychic', 'thunder']);
  });
  test('attacks written in Spanish can be rolled', () => {
    expect(rolls(wolf.actions[0].desc)).toEqual(['attack 1d20+6', 'dice 2d6+4']);
    expect(rolls(attackText({ ranged: true, bonus: -1, reach: '', damage: '1d8 + 3', type: 'cold' }))).toEqual(['attack 1d20-1', 'dice 1d8+3']);
    expect(attackText({ ranged: false, bonus: 5, reach: '10', damage: '1d10+3', type: 'slashing' })).toBe('Ataque cuerpo a cuerpo: +5 para impactar, alcance 10 pies. Impacto: 1d10+3 de daño cortante.');
    expect(rolls('Ataque: +4. Suma +2 a la CA. Aliento: 6d6 de fuego.')).toEqual(['attack 1d20+4', 'dice 6d6']);
  });
});

describe('Guardarlas y usarlas', () => {
  let env: RulesTestEnvironment;
  function login(uid: string) {
    state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
    state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
  }
  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-dnd-creatures', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
  });
  beforeEach(async () => { await env.clearFirestore(); });
  afterAll(async () => { await env?.cleanup(); });

  test('only its author reads, changes or deletes a creature', async () => {
    login('dm');
    const slug = await api.saveCreature(wolf);
    const ref = () => doc(state.db, 'dm_creatures', ownId(slug));
    login('lyra');
    await assertFails(getDoc(ref()));
    await assertFails(getDocs(query(collection(state.db, 'dm_creatures'), where('userId', '==', 'dm'))));
    await assertFails(api.saveCreature({ ...wolf, name: 'Mío' }, slug));
    await assertFails(deleteDoc(ref()));
    await assertFails(setDoc(doc(state.db, 'dm_creatures', 'x'), { id: 'x', userId: 'dm', ...encodeCreature(wolf), updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(state.db, 'dm_creatures', 'y'), { id: 'y', userId: 'lyra', ...encodeCreature(wolf), extra: 1, updatedAt: serverTimestamp() }));
    login('dm');
    await assertSucceeds(api.saveCreature({ ...wolf, hit_points: 60 }, slug));
    expect(await getCreature(slug)).toMatchObject({ name: 'Lobo de ceniza', hit_points: 60 });
    await assertSucceeds(api.deleteCreature(slug));
    await expect(getCreature(slug)).rejects.toThrow();
  });

  test('it fights with its own defenses, and players see only its name', async () => {
    login('dm');
    const c = await api.createCampaign({ name: 'Aventura' });
    const slug = await api.saveCreature(wolf);
    const encounter = await api.createEncounter(c.id, 'Cenizas');
    await api.addCreatureGroup(encounter.id, { name: 'Lobo de ceniza', count: 1, maxHp: 45, armorClass: 14, initiative: 12, initiativeBonus: 2, hideStats: true, monsterSlug: slug, creatureSource: 'own' } as any);
    const [fighter] = await api.getCombatants(encounter.id);
    expect(fighter).toMatchObject({ monsterSlug: slug, cr: '3', rules: { immunities: ['fire'], vulnerabilities: ['cold'] } });
    const seen = (await getDoc(doc(state.db, 'combat_public', fighter.id))).data();
    expect(JSON.stringify(seen)).not.toMatch(/own_|fire|45/);
  });

  test('a creature retired from the catalog still fights with its saved numbers and warns only the DM', async () => {
    login('dm');
    vi.stubGlobal('fetch', vi.fn(async (path: string) => new Response(JSON.stringify(path.endsWith('manifest.json')
      ? { schemaVersion: 1, monsters: { index: '/catalog/x/monsters-index.json' }, sourceLabels: {} } : { rows: [], packs: [], aliases: {} }), { status: 200 })));
    try {
      const c = await api.createCampaign({ name: 'Aventura' });
      const key = 'tob-2023_akyishigal';
      await api.saveEncounterTemplate(c.id, 'Nido', [{ name: 'Akyishigal', initiative: 12, maxHp: 200, armorClass: 18, monsterSlug: key, notes: 'Huye a la mitad.', cr: '12' }] as any);
      const saved = await getDocs(query(collection(state.db, 'encounter_templates'), where('campaignId', '==', c.id)));
      const encounter = await api.startEncounterTemplate(saved.docs[0].id);
      const [fighter] = await api.getCombatants(encounter.id);
      expect(fighter).toMatchObject({ name: 'Akyishigal', maxHp: 200, currentHp: 200, armorClass: 18, monsterSlug: key, cr: '12' });
      expect(fighter.notes).toMatch(/^Huye a la mitad\.\nSu ficha ya no está en el catálogo/);
      const seen = (await getDoc(doc(state.db, 'combat_public', fighter.id))).data();
      expect(JSON.stringify(seen)).not.toMatch(/catálogo|tob-2023/);
    } finally { vi.unstubAllGlobals(); }
  });

  test('the campaign backup brings them back and its templates find them', async () => {
    login('dm');
    const first = await api.createCampaign({ name: 'Primera' });
    const slug = await api.saveCreature(wolf);
    await api.saveEncounterTemplate(first.id, 'Emboscada', [{ name: 'Lobo de ceniza', initiative: 12, maxHp: 45, armorClass: 14, monsterSlug: slug, creatureSource: 'own' }] as any);
    const file = parseBackup(encodeBackup(await api.exportCampaign(first.id))) as Extract<Backup, { kind: 'campaign' }>;
    expect(file.campaign.creatures.map((creature) => creature.name)).toEqual(['Lobo de ceniza']);
    const choice = { characters: [], creatures: true, templates: true, notes: false };
    // Mientras siga estando, se usa la que hay.
    const second = await api.createCampaign({ name: 'Segunda' });
    expect(await api.restoreCampaign(second.id, file.campaign, choice)).toMatchObject({ creatures: 0, templates: 1 });
    // Otra persona la recibe como propia, con las plantillas apuntando a la suya.
    login('otroDM');
    const third = await api.createCampaign({ name: 'Tercera' });
    expect(await api.restoreCampaign(third.id, file.campaign, choice)).toMatchObject({ creatures: 1, templates: 1 });
    expect(await api.restoreCampaign(third.id, file.campaign, choice)).toMatchObject({ creatures: 0, templates: 0 });
    const again = (await api.exportCampaign(third.id)) as typeof file;
    const placed = again.campaign.templates[0].creatures[0].monsterSlug;
    expect(placed).not.toBe(slug);
    expect(await getCreature(placed)).toMatchObject({ name: 'Lobo de ceniza', damage_immunities: 'fuego' });
    // Sin pedirlas, la plantilla queda con sus números pero sin ficha.
    login('tercero');
    const fourth = await api.createCampaign({ name: 'Cuarta' });
    await api.restoreCampaign(fourth.id, file.campaign, { ...choice, creatures: false });
    expect(((await api.exportCampaign(fourth.id)) as typeof file).campaign.templates[0].creatures[0].monsterSlug).toBe('');
  });
});
