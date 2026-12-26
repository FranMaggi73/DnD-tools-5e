import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, updateDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { sparkInventory as inventory } from '../frontend/src/lib/api/sparkInventory';
import { normalizeBuild } from '../frontend/src/lib/rules/characterBuilder';
import { resourcePools } from '../frontend/src/lib/rules/tablePlay';
import { createEmptyCharacterForm, type Character } from '../frontend/src/lib/types';

// Lo que cada uno hace durante la partida: atacar, lanzar hechizos y los pasos del combate.
let env: RulesTestEnvironment;
function login(uid: string) {
  state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
  state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dnd-play',
    firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
  const network = globalThis.fetch;
  vi.stubGlobal('fetch', async (path: any, init?: any) => typeof path === 'string' && path.startsWith('/catalog/')
    ? new Response(await readFile(resolve('frontend/static', `.${path}`), 'utf8')) : network(path, init));
});
beforeEach(async () => { await env.clearFirestore(); });
afterAll(async () => { vi.unstubAllGlobals(); await env?.cleanup(); });

const raw = async (path: string) => {
  let data: any;
  await env.withSecurityRulesDisabled(async context => { data = (await getDoc(doc(context.firestore() as any, path))).data(); });
  return data;
};
async function table(...players: [string, string][]) {
  login('dm');
  const c = await api.createCampaign({ name: 'Aventura' });
  const link = await api.invitationLinks.generate(c.id, { maxUses: 20, expiresIn: 1 });
  const heroes: Record<string, Character> = {};
  for (const [uid, name] of players.length ? players : [['lyra', 'Lyra'], ['bruna', 'Bruna']]) {
    login(uid); await api.invitationLinks.join(link.code);
    heroes[uid] = await api.createCharacter(c.id, { ...createEmptyCharacterForm(), name });
  }
  login('dm');
  return { c, heroes };
}
const join = (encounterId: string, hero: Character, initiative: number) =>
  api.addCombatant(encounterId, { type: 'character', characterId: hero.id, initiative, maxHp: 10, armorClass: 10 });
const activity = async (campaignId: string) => (await getDocs(query(collection(state.db, 'campaign_activity'), where('campaignId', '==', campaignId), where('visibility', '==', 'public')))).docs.map((entry) => entry.data().message);

describe('Lanzar hechizos', () => {
  const slots = [
    { id: 'uno', name: 'Espacios nivel 1', current: 1, max: 2, recovery: 'long' as const },
    { id: 'tres', name: 'Espacios nivel 3', current: 2, max: 2, recovery: 'long' as const },
    { id: 'furia', name: 'Furias', current: 2, max: 2, recovery: 'long' as const }
  ];
  const left = async (id: string) => Object.fromEntries(resourcePools((await raw(`character_resources/${id}`)).poolsJson).map((pool) => [pool.id, pool.current]));
  test('casting spends one slot, starts the concentration and tells the table', async () => {
    const { c, heroes } = await table(); const lyra = heroes.lyra.id;
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const fighter = await join(encounter.id, heroes.lyra, 15);
    login('lyra'); await api.changeResource(lyra, { kind: 'add', pools: slots });
    expect((await api.castSpell(lyra, { name: 'Bless', level: 1, poolId: 'uno', concentration: true })).rules.concentration).toBe('Bless');
    expect(await left(lyra)).toEqual({ uno: 0, tres: 2, furia: 2 });
    expect((await raw(`combatants/${fighter.id}`)).rules.concentration).toBe('Bless');
    // Otro hechizo con concentración reemplaza al anterior, y con un espacio más alto también se puede.
    await api.castSpell(lyra, { name: 'Hex', level: 1, poolId: 'tres', concentration: true });
    expect((await raw(`combatants/${fighter.id}`)).rules.concentration).toBe('Hex');
    expect(await left(lyra)).toMatchObject({ tres: 1 });
    await api.castSpell(lyra, { name: 'Shield', level: 1, poolId: 'tres', concentration: false });
    await api.castSpell(lyra, { name: 'Light', level: 0, poolId: '', concentration: false });
    await api.castSpell(lyra, { name: 'Detect Magic', level: 1, poolId: '', free: 'ritual', concentration: false });
    expect(await left(lyra)).toEqual({ uno: 0, tres: 0, furia: 2 });
    expect((await raw(`characters/${lyra}`)).rules.concentration).toBe('Hex');
    await api.endConcentration(lyra);
    expect((await raw(`combatants/${fighter.id}`)).rules.concentration).toBe('');
    login('bruna'); const seen = await activity(c.id);
    expect(seen).toContain('Lyra lanzó Bless con un espacio de nivel 1.');
    expect(seen).toContain('Lyra lanzó Hex con un espacio de nivel 3. Dejó de concentrarse en Bless.');
    expect(seen).toContain('Lyra lanzó Light.'); expect(seen).toContain('Lyra lanzó Detect Magic como ritual.');
    expect(seen).toContain('Lyra dejó de concentrarse en Hex.');
  });
  test('what cannot be cast spends nothing', async () => {
    const { c, heroes } = await table(); const lyra = heroes.lyra.id;
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const fighter = await join(encounter.id, heroes.lyra, 15);
    login('lyra'); await api.changeResource(lyra, { kind: 'add', pools: slots });
    const cast = (patch: object) => api.castSpell(lyra, { name: 'Fireball', level: 3, poolId: 'tres', concentration: false, ...patch });
    await expect(cast({ poolId: 'uno' })).rejects.toThrow('más bajo');
    await expect(cast({ poolId: 'furia' })).rejects.toThrow('ya no existe');
    await expect(cast({ poolId: '' })).rejects.toThrow('Elegí');
    await cast({ level: 1, poolId: 'uno' }); await expect(cast({ level: 1, poolId: 'uno' })).rejects.toThrow('No quedan');
    await cast({ name: 'Haste', concentration: true });
    login('dm'); await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 2 });
    login('lyra'); await expect(cast({ name: 'Fly', concentration: true })).rejects.toThrow('salvación');
    await expect(api.endConcentration(lyra)).rejects.toThrow('salvación');
    login('dm'); await api.applyCombatantHealth(fighter.id, { type: 'concentrationResult', success: true }); await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 8 });
    login('lyra'); await expect(cast({})).rejects.toThrow('incapacitado');
    expect(await left(lyra)).toEqual({ uno: 0, tres: 1, furia: 2 });
    login('bruna'); await expect(api.castSpell(lyra, { name: 'Light', level: 0, poolId: '', concentration: false })).rejects.toThrow();
  });
  test('outside a combat it works the same, for the player and for the DM', async () => {
    const { heroes } = await table(); const lyra = heroes.lyra.id;
    login('lyra'); await api.changeResource(lyra, { kind: 'add', pools: slots });
    await api.castSpell(lyra, { name: 'Bless', level: 1, poolId: 'uno', concentration: true });
    login('dm'); expect((await api.castSpell(lyra, { name: 'Fly', level: 3, poolId: 'tres', concentration: true })).rules.concentration).toBe('Fly');
    expect(await left(lyra)).toEqual({ uno: 0, tres: 1, furia: 2 });
  });
  test('the permission to concentrate cannot dodge a pending save nor touch anything else', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const fighter = await join(encounter.id, heroes.lyra, 15); const other = await join(encounter.id, heroes.bruna, 5);
    login('lyra'); const mine = doc(state.db, 'combatants', fighter.id);
    const focus = (name: string, dc: number | null = null) => ({ 'rules.concentration': name, 'rules.concentrationSaveDC': dc });
    await assertFails(updateDoc(mine, focus('x'.repeat(151))));
    await assertFails(updateDoc(mine, { ...focus('Bless'), currentHp: 9 }));
    await assertFails(updateDoc(mine, { ...focus('Bless'), 'rules.immunities': ['fire'] }));
    await assertFails(updateDoc(doc(state.db, 'combatants', other.id), focus('Bless')));
    await assertSucceeds(updateDoc(mine, focus('Bless')));
    login('dm'); await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 2 });
    login('lyra'); await assertFails(updateDoc(doc(state.db, 'combatants', fighter.id), focus('Hex')));
    login('dm'); await api.applyCombatantHealth(fighter.id, { type: 'concentrationResult', success: true }); await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 8 });
    login('lyra'); await assertFails(updateDoc(doc(state.db, 'combatants', fighter.id), focus('Hex')));
  });
});

describe('Las acciones rápidas', () => {
  const quick = [{ kind: 'attack' as const, id: 'unarmed', name: 'Ataque sin armas' }, { kind: 'spell' as const, id: 'srd-2024_fire-bolt', name: 'Fire Bolt' }];
  const saved = async (id: string) => normalizeBuild((await raw(`characters/${id}`)).buildJson).quick;
  test('las guarda quien juega, también en combate, y no se pierden al editar la ficha ni al transformarse', async () => {
    const { c, heroes } = await table(); const lyra = heroes.lyra.id;
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    await join(encounter.id, heroes.lyra, 15);
    login('lyra');
    expect(await saved(lyra)).toBeUndefined();
    await api.setQuickActions(lyra, quick);
    expect(await saved(lyra)).toEqual(quick);
    const { catalogApi } = await import('../frontend/src/lib/api/catalog');
    await api.takeForm(lyra, await catalogApi.getMonster('srd-2024_wolf'), { kind: 'spell', temporaryHp: 0 });
    await api.leaveForm(lyra);
    expect(await saved(lyra)).toEqual(quick);
    login('dm'); await api.endEncounter(encounter.id);
    // El formulario pudo abrirse antes de elegirlas.
    login('lyra'); await api.updateCharacter(lyra, { ...createEmptyCharacterForm(), name: 'Lyra', build: normalizeBuild() });
    expect(await saved(lyra)).toEqual(quick);
    const copy = await api.exportCharacter(lyra) as any;
    expect(copy.character.form.build.quick).toEqual(quick);
    await api.setQuickActions(lyra, null);
    expect(await saved(lyra)).toBeUndefined();
    await api.restoreCharacter(c.id, 'lyra', copy.character);
    expect(await saved(lyra)).toEqual(quick);
  });
  test('nadie más las cambia', async () => {
    const { heroes } = await table();
    login('bruna');
    await expect(api.setQuickActions(heroes.lyra.id, quick)).rejects.toThrow();
  });
});

describe('Cómo se usa cada objeto', () => {
  test('a weapon can change how it attacks, and only a weapon with valid values', async () => {
    const { heroes } = await table(); login('lyra');
    const sword = await inventory.createItem(heroes.lyra.id, { name: 'Espada', type: 'weapon', quantity: 1, value: 0, weaponData: { weaponType: 'Martial', damageDice: '1d8', damageType: 'slashing', properties: {}, magicBonus: 0 } as any });
    await inventory.updateItem(sword.id, { attack: { ability: 'charisma', trained: true } });
    expect((await raw(`inventory_items/${sword.id}`)).attack).toEqual({ ability: 'charisma', trained: true });
    await inventory.updateItem(sword.id, { attack: {} });
    const ref = doc(state.db, 'inventory_items', sword.id);
    await assertFails(updateDoc(ref, { attack: { ability: 'suerte' } })); await assertFails(updateDoc(ref, { attack: { bonus: 9 } })); await assertFails(updateDoc(ref, { equipped: true }));
    login('bruna'); await assertFails(updateDoc(doc(state.db, 'inventory_items', sword.id), { attack: {} }));
  });
});

describe('Los pasos del DM', () => {
  const undo = async (encounterId: string) => {
    const { undoJson } = await api.getEncounterTurn(encounterId); const last = JSON.parse(undoJson || '[]').at(-1);
    return { label: last?.label as string | undefined, run: () => api.undoCombat(encounterId, last.id) };
  };
  const goblins = (encounterId: string, count: number) => api.addCreatureGroup(encounterId, { name: 'Goblin', count, initiative: 5, maxHp: 10, armorClass: 13 });
  test('a big party and a crowd take the same fireball, and one click takes it back', async () => {
    const players = Array.from({ length: 9 }, (_, i) => [`j${i}`, `Héroe ${i}`] as [string, string]);
    const { c, heroes } = await table(...players);
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    for (const [index, [uid]] of players.entries()) await join(encounter.id, heroes[uid], 20 - index);
    await goblins(encounter.id, 12);
    const all = await api.getCombatants(encounter.id);
    await api.applyGroupHealth(encounter.id, { type: 'damage', amount: 9, damageType: 'fire' }, all.map((fighter, index) => ({ id: fighter.id, half: index % 2 === 1 })));
    const after = await api.getCombatants(encounter.id);
    expect(after.map((fighter) => fighter.maxHp - fighter.currentHp)).toEqual(all.map((_, index) => (index % 2 ? 4 : 9)));
    for (const [uid] of players) {
      const fighter = after.find((entry) => entry.characterId === heroes[uid].id)!;
      expect((await raw(`characters/${heroes[uid].id}`)).currentHp).toBe(fighter.currentHp); expect((await raw(`character_public/${heroes[uid].id}`)).currentHp).toBe(fighter.currentHp);
      expect((await raw(`combat_public/${fighter.id}`)).currentHp).toBe(fighter.currentHp);
    }
    const step = await undo(encounter.id); expect(step.label).toBe('9 de daño (fuego) a 21 combatientes');
    expect(await step.run()).toEqual([]);
    expect((await api.getCombatants(encounter.id)).every((fighter) => fighter.currentHp === fighter.maxHp)).toBe(true);
    for (const [uid] of players) expect((await raw(`characters/${heroes[uid].id}`)).currentHp).toBe(10);
    // Lo que queda por deshacer es lo anterior: haber sumado a los goblins.
    expect((await undo(encounter.id)).label).toBe('sumar 12 × Goblin');
  }, 30000);
  test('group damage respects each one’s defenses and waits for a pending save', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada'); const lyra = await join(encounter.id, heroes.lyra, 15);
    await api.addCreatureGroup(encounter.id, { name: 'Adult Red Dragon', initiative: 5, maxHp: 256, armorClass: 19, monsterSlug: 'srd-2024_adult-red-dragon' });
    const dragon = (await api.getCombatants(encounter.id)).find((fighter) => fighter.type === 'creature')!;
    expect(dragon).toMatchObject({ cr: '17', legendaryMax: 3 });
    const both = [{ id: lyra.id }, { id: dragon.id }];
    await api.applyGroupHealth(encounter.id, { type: 'damage', amount: 5, damageType: 'fire' }, both);
    const hp = async () => (await api.getCombatants(encounter.id)).map((fighter) => fighter.currentHp);
    expect(await hp()).toEqual([5, 256]);
    await api.applyGroupHealth(encounter.id, { type: 'heal', amount: 3 }, both); expect(await hp()).toEqual([8, 256]);
    await api.applyCombatantHealth(lyra.id, { type: 'concentration', name: 'Bless' }); await api.applyCombatantHealth(lyra.id, { type: 'damage', amount: 1 });
    await expect(api.applyGroupHealth(encounter.id, { type: 'damage', amount: 5 }, both)).rejects.toThrow('concentración de Lyra');
    expect(await hp()).toEqual([7, 256]);
    await expect(api.applyGroupHealth(encounter.id, { type: 'damage', amount: 5 }, [])).rejects.toThrow('Marcá');
    login('lyra'); await expect(api.applyGroupHealth(encounter.id, { type: 'damage', amount: 5 }, both)).rejects.toThrow();
  });
  test('undoing a turn brings back the effects that ended with it', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const lyra = await join(encounter.id, heroes.lyra, 15); const bruna = await join(encounter.id, heroes.bruna, 5);
    await api.addCondition(lyra.id, 'Poisoned', 'Daga', 1, 'end'); await api.addCondition(bruna.id, 'Prone', '', 1, 'start');
    await api.spendAction(bruna.id, { reactionUsed: true });
    await api.nextTurn(encounter.id);
    expect(await raw(`combatants/${lyra.id}`)).toMatchObject({ conditions: [] }); expect(await raw(`combatants/${bruna.id}`)).toMatchObject({ conditions: [], reactionUsed: false });
    const step = await undo(encounter.id); expect(step.label).toBe('el paso de turno de Lyra'); expect(await step.run()).toEqual([]);
    expect(await raw(`combatants/${lyra.id}`)).toMatchObject({ conditions: ['Poisoned'] }); expect(await raw(`combatants/${bruna.id}`)).toMatchObject({ conditions: ['Prone'], reactionUsed: true });
    expect(await raw(`characters/${heroes.lyra.id}`)).toMatchObject({ conditions: ['Poisoned'] });
    expect(await api.getEncounterTurn(encounter.id)).toMatchObject({ activeCombatantId: lyra.id, round: 1, started: false });
    expect(await raw(`encounters/${encounter.id}`)).toMatchObject({ activeCombatantId: lyra.id, round: 1 });
    // Y desde ahí se sigue como siempre, también al cambiar de ronda.
    await api.nextTurn(encounter.id); await api.nextTurn(encounter.id); expect(await raw(`encounters/${encounter.id}`)).toMatchObject({ activeCombatantId: lyra.id, round: 2 });
    await (await undo(encounter.id)).run(); expect(await raw(`encounters/${encounter.id}`)).toMatchObject({ activeCombatantId: bruna.id, round: 1 });
  });
  test('it never overwrites what a player did afterwards', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada'); const lyra = await join(encounter.id, heroes.lyra, 15); await goblins(encounter.id, 1);
    const goblin = (await api.getCombatants(encounter.id)).find((fighter) => fighter.type === 'creature')!;
    await api.applyCombatantHealth(lyra.id, { type: 'damage', amount: 10 });
    await api.applyGroupHealth(encounter.id, { type: 'heal', amount: 3 }, [{ id: goblin.id }, { id: lyra.id }]);
    await api.applyCombatantHealth(lyra.id, { type: 'damage', amount: 3 });
    login('lyra'); await api.resolveOwnSave(heroes.lyra.id, { type: 'deathSave', roll: 20 });
    login('dm'); const step = await undo(encounter.id); expect(step.label).toBe('3 de daño a Lyra');
    expect(await step.run()).toEqual(['Lyra']); expect((await raw(`combatants/${lyra.id}`)).currentHp).toBe(1);
    // Un paso que ya no es el último no se deshace a ciegas.
    await expect(step.run()).rejects.toThrow('otro cambio');
  });
  test('reactions, legendary actions and armor class belong to the DM and to this combat', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada'); const lyra = await join(encounter.id, heroes.lyra, 15);
    await api.addCreatureGroup(encounter.id, { name: 'Jefe', initiative: 5, maxHp: 90, armorClass: 17, cr: '9', legendaryMax: 2 });
    const boss = (await api.getCombatants(encounter.id)).find((fighter) => fighter.type === 'creature')!;
    await api.spendAction(boss.id, { legendaryUsed: 1 }); await api.spendAction(boss.id, { legendaryUsed: 2 }); await api.spendAction(boss.id, { reactionUsed: true });
    await expect(api.spendAction(boss.id, { legendaryUsed: 3 })).rejects.toThrow('No le quedan');
    const step = await undo(encounter.id); expect(step.label).toBe('la reacción de Jefe'); await step.run();
    expect(await raw(`combatants/${boss.id}`)).toMatchObject({ reactionUsed: false, legendaryUsed: 2 });
    await api.nextTurn(encounter.id); expect(await raw(`combatants/${boss.id}`)).toMatchObject({ legendaryUsed: 0, legendaryMax: 2, cr: '9' });
    await api.setCombatVisibility(lyra.id, { hidden: false, hideStats: false, notes: '', armorClass: 15 });
    expect((await raw(`combat_public/${lyra.id}`)).armorClass).toBe(15); expect((await raw(`characters/${heroes.lyra.id}`)).armorClass).toBe(10);
    await api.applyCombatantHealth(lyra.id, { type: 'damage', amount: 1 }); await (await undo(encounter.id)).run();
    expect((await raw(`combat_public/${lyra.id}`)).armorClass).toBe(15);
    expect(await raw(`combat_public/${boss.id}`)).not.toHaveProperty('legendaryMax');
    await assertFails(updateDoc(doc(state.db, 'combatants', boss.id), { legendaryUsed: 5 })); await assertFails(updateDoc(doc(state.db, 'combatants', boss.id), { armorClass: 0 }));
    await api.saveEncounterTemplate(c.id, 'El jefe', [await raw(`combatants/${boss.id}`)].map((entry) => ({ ...entry, initiativeBonus: 0 })));
    login('lyra'); await assertFails(getDoc(doc(state.db, 'encounter_turns', encounter.id)));
    await assertFails(updateDoc(doc(state.db, 'combatants', lyra.id), { reactionUsed: true })); await assertFails(updateDoc(doc(state.db, 'combatants', lyra.id), { armorClass: 30 }));
    await expect(api.undoCombat(encounter.id, 'x')).rejects.toThrow();
  });
});

describe('Lo que lleva puesto', () => {
  const plate = { name: 'Plate Armor', type: 'armor', quantity: 1, value: 1500, armorData: { armorType: 'Heavy Armor', baseAC: 18, magicBonus: 0, isMagical: false, requiresAttunement: false } };
  const leather = { ...plate, name: 'Leather Armor', value: 10, armorData: { ...plate.armorData, armorType: 'Light Armor', baseAC: 11 } };
  const shield = { ...plate, name: 'Shield', type: 'shield', value: 10, armorData: { ...plate.armorData, armorType: 'Shield', baseAC: 2 } };
  const ac = async (id: string) => [(await raw(`characters/${id}`)).armorClass, (await raw(`character_public/${id}`)).armorClass];
  test('the sheet follows the armor, one of each kind', async () => {
    const { c, heroes } = await table(); const lyra = heroes.lyra.id; login('lyra');
    const [p, l, s, rope] = [await inventory.createItem(lyra, plate), await inventory.createItem(lyra, leather), await inventory.createItem(lyra, shield), await inventory.createItem(lyra, { name: 'Soga', type: 'other', quantity: 1, value: 1 })];
    await inventory.equipItem(l.id, true); expect(await ac(lyra)).toEqual([11, 11]);
    await inventory.equipItem(s.id, true); expect(await ac(lyra)).toEqual([13, 13]);
    await inventory.equipItem(p.id, true); expect(await ac(lyra)).toEqual([20, 20]);
    expect((await inventory.getInventory(lyra)).items.filter((item) => item.equipped).map((item) => item.name).sort()).toEqual(['Plate Armor', 'Shield']);
    await expect(inventory.equipItem(rope.id, true)).rejects.toThrow('armaduras');
    login('bruna'); await expect(inventory.equipItem(p.id, false)).rejects.toThrow(); expect((await activity(c.id)).join()).toContain('Lyra: se puso Plate Armor. CA 13 → 20.');
    login('dm'); await inventory.equipItem(s.id, false); expect(await ac(lyra)).toEqual([18, 18]);
  });
  test('a value written by hand stays, and in combat the DM is the one who changes it', async () => {
    const { c, heroes } = await table(); const lyra = heroes.lyra.id; login('lyra');
    const p = await inventory.createItem(lyra, plate);
    await api.setArmorClass(lyra, 14, 0); expect(await inventory.equipItem(p.id, true)).toEqual({ pending: false }); expect(await ac(lyra)).toEqual([14, 14]);
    // Otros bonos quedan guardados aparte y sobreviven a editar la ficha.
    await api.setArmorClass(lyra, 19, 1); const extra = async () => JSON.parse((await raw(`characters/${lyra}`)).buildJson).armorExtra; expect(await extra()).toBe(1);
    await api.updateCharacter(lyra, { ...createEmptyCharacterForm(), name: 'Lyra', armorClass: 19, build: normalizeBuild() }); expect(await extra()).toBe(1);
    login('dm'); const encounter = await api.createEncounter(c.id, 'Emboscada'); const fighter = await join(encounter.id, heroes.lyra, 15);
    login('lyra'); expect(await inventory.equipItem(p.id, false)).toEqual({ pending: true }); expect(await ac(lyra)).toEqual([19, 19]);
    await expect(api.setArmorClass(lyra, 30, 0)).rejects.toThrow('combate'); await expect(api.setArmorClass(lyra, 0, 0)).rejects.toThrow('de 1 a 99');
    await assertFails(updateDoc(doc(state.db, 'combatants', fighter.id), { armorClass: 30 }));
  });
});
