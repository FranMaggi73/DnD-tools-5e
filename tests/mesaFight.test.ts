import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, updateDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { mapsApi, NO_TABLE } from '../frontend/src/lib/api/maps';
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { asPlayer, badgeOf, creatureSpeed, exposed, fighterOf, seenFighter } from '../frontend/src/lib/components/mesa/onMap';
import { freeSpot } from '../frontend/src/lib/components/mesa/placing';
import { makeWall, readToken, tokenFields } from '../frontend/src/lib/mesa/stored';
import type { Scene, Token } from '../frontend/src/lib/mesa/scene';
import type { Combatant } from '../frontend/src/lib/types';
import { createEmptyCharacterForm } from '../frontend/src/lib/types';

// El combate sobre el mapa: qué ficha es quién, qué se le nota y quién puede tocarla.

const token = (id: string, more: Partial<Token> = {}): Token => ({ id, name: id, x: 1.5, y: 1.5, size: 'medium', color: '#112233', darkvision: 0, ...more });
const fighter = (more: Partial<Combatant> = {}) => ({ id: 'lobo', encounterId: 'e', name: 'Lobo', type: 'creature', characterId: '', initiative: 5, maxHp: 11, currentHp: 5, temporaryHp: 0, armorClass: 13, conditions: ['Prone', 'Poisoned'],
  isNpc: true, createdAt: '', deathSaves: { successes: 0, failures: 0 }, rules: { lifeState: 'alive', exhaustion: 0, concentration: 'Bless', concentrationSaveDC: null, heroicInspiration: false, effects: [], resistances: [], vulnerabilities: [], immunities: [] }, ...more }) as unknown as Combatant;

describe('Lo que se nota en la ficha', () => {
  test('a character is linked by its sheet and a creature by its place in the combat', () => {
    const list = [{ id: 'e_lyra', characterId: 'lyra' }, { id: 'lobo', characterId: '' }];
    expect(fighterOf(token('a', { characterId: 'lyra' }), list)?.id).toBe('e_lyra');
    expect(fighterOf(token('b', { combatantId: 'lobo' }), list)?.id).toBe('lobo');
    expect(fighterOf(token('c'), list)).toBeUndefined();
  });
  test('the DM sees the numbers; with stats reserved, the player only what shows at a glance', () => {
    expect(badgeOf(seenFighter(fighter()), true)).toEqual({ life: 5 / 11, note: 'Derribado +1', concentration: true, turn: true });
    const [seen] = asPlayer([fighter({ hideStats: true })]);
    const badge = badgeOf(seenFighter(seen));
    expect(badge).toEqual({ steps: 1, note: 'Maltrecho +2' });
    // Un punto de vida más o menos no se nota.
    expect(badgeOf(seenFighter(asPlayer([fighter({ hideStats: true, currentHp: 4 })])[0]))).toEqual(badge);
    expect(asPlayer([fighter({ hidden: true })])).toEqual([]);
  });
  test('at 0 hit points and dead look different, and conditions no longer matter', () => {
    const down = badgeOf(seenFighter(fighter({ type: 'character', characterId: 'x', currentHp: 0, rules: { ...fighter().rules, lifeState: 'unconscious' } })));
    expect(down).toEqual({ life: 0, note: 'Inconsciente', fallen: 'down' });
    expect(badgeOf(seenFighter(fighter({ type: 'character', characterId: 'x', currentHp: 0, rules: { ...fighter().rules, lifeState: 'dead' } })))).toMatchObject({ fallen: 'dead', note: 'Muerto' });
  });
  test('a hidden fighter whose token was left in sight is found, and nobody else', () => {
    const tokens = [token('a', { combatantId: 'lobo' }), token('b', { combatantId: 'lobo', hidden: true }), token('c', { characterId: 'lyra' }), token('d')];
    expect(exposed(tokens, [{ id: 'lobo', characterId: '', hidden: true }, { id: 'e_lyra', characterId: 'lyra', hidden: false }]).map(({ id }) => id)).toEqual(['a']);
    expect(exposed(tokens, [{ id: 'lobo', characterId: '', hidden: false }])).toEqual([]);
  });
  test('a restrained creature does not move', () => {
    expect(creatureSpeed(40, fighter())).toBe(40);
    expect(creatureSpeed(40, fighter({ conditions: ['Restrained'] }))).toBe(0);
  });
  test('a new token goes to the nearest free place on the same side of the wall', () => {
    const scene: Scene = { width: 1000, height: 1000, grid: { size: 100, x: 0, y: 0, feet: 5 }, ambient: 'day', lights: [], walls: [makeWall({ x1: 200, y1: 0, x2: 200, y2: 1000 }, 'wall')],
      tokens: [token('a', { x: 1.5, y: 1.5 }), token('b', { x: 0.5, y: 0.5 }), token('c', { x: 1.5, y: 0.5 }), token('d', { x: 0.5, y: 1.5 })] };
    for (let i = 0; i < 6; i++) { const at = freeSpot(scene, { x: 1.5, y: 1.5 }, 'medium'); expect(at.x).toBeLessThan(2); scene.tokens.push(token(`${i}`, at)); }
  });
  test('what is stored of a token comes back the same', () => {
    const full = token('a', { combatantId: 'lobo', moved: { turn: 'e:1:lobo', feet: 25, x: 1.5, y: 2.5 }, base: { size: 'medium', darkvision: 60, form: 'srd_bear' } });
    expect(readToken('a', tokenFields(full))).toEqual(full);
    expect(readToken('a', tokenFields(token('a')))).toEqual(token('a'));
  });
});

describe('La ficha y el combate, juntos', () => {
  let env: RulesTestEnvironment;
  function login(uid: string) {
    state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
    state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
  }
  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-dnd-mesa-fight', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
  });
  beforeEach(async () => { await env.clearFirestore(); });
  afterAll(async () => { await env?.cleanup(); });
  const at = (path: string) => doc(state.db, path);
  const data = async (path: string) => (await getDoc(at(path))).data()!;

  async function table() {
    login('dm');
    const { id: c } = await api.createCampaign({ name: 'Aventura' });
    const link = await api.invitationLinks.generate(c, { maxUses: 5, expiresIn: 1 });
    for (const user of ['lyra', 'bruna']) { login(user); await api.invitationLinks.join(link.code); await api.createCharacter(c, { ...createEmptyCharacterForm(), name: user === 'lyra' ? 'Lyra' : 'Bruna' }); }
    login('dm');
    const picture = { data: new Uint8Array([82, 73, 70, 70]), type: 'image/webp' as const, width: 1000, height: 800 };
    const map = await mapsApi.createMap(c, [], { name: 'Cripta', picture, tokens: [
      token('', { name: 'Lyra', userId: 'lyra', characterId: `lyra_${c}` }), token('', { name: 'Lobo', x: 5.5 }), token('', { name: 'Lobo flaco', x: 6.5 }), token('', { name: 'Sombra', x: 7.5, hidden: true })] });
    await mapsApi.setTable(c, { ...NO_TABLE, mapId: map });
    const tokens = Object.fromEntries((await getDocs(query(collection(state.db, 'map_tokens'), where('campaignId', '==', c)))).docs.map((entry) => [entry.data().name, entry.id])) as Record<string, string>;
    const encounter = (await api.createEncounter(c, 'Cripta')).id;
    await api.addCombatant(encounter, { type: 'character', characterId: `lyra_${c}`, initiative: 12, maxHp: 1, armorClass: 1 });
    return { c, map, tokens, encounter };
  }
  const input = (name: string, hidden = false) => ({ name, initiative: 0, maxHp: 11, armorClass: 13, hidden, hideStats: true, notes: '' });

  test('tokens join where they are, equal ones share the roll, and one undo takes them all out', async () => {
    const { encounter, tokens } = await table();
    await api.addFromMap(encounter, [{ tokenId: tokens.Lobo, input: input('Lobo') }, { tokenId: tokens['Lobo flaco'], input: input('Lobo') }, { tokenId: tokens.Sombra, input: input('Sombra', true) }]);
    const all = await api.getCombatants(encounter);
    expect(all.map(({ name }) => name).sort()).toEqual(['Lobo', 'Lobo 2', 'Lyra', 'Sombra']);
    const [one, two] = ['Lobo', 'Lobo 2'].map((name) => all.find((entry) => entry.name === name)!);
    expect(one.initiative).toBe(two.initiative);
    expect(await data(`map_tokens/${tokens.Lobo}`)).toMatchObject({ combatantId: one.id, x: 5.5, hidden: false });
    expect((await api.getPublicCombatants(encounter)).map(({ name }) => name)).not.toContain('Sombra');
    const steps = JSON.parse((await api.getEncounterTurn(encounter)).undoJson!);
    await api.undoCombat(encounter, steps.at(-1).id);
    expect((await api.getCombatants(encounter)).map(({ name }) => name)).toEqual(['Lyra']);
    // Al irse del combate, la ficha queda en el mapa.
    expect((await data(`map_tokens/${tokens.Lobo}`)).name).toBe('Lobo');
  });
  test('hiding a fighter hides its token in the same step, and showing it brings it back', async () => {
    const { c, encounter, tokens } = await table();
    await api.addFromMap(encounter, [{ tokenId: tokens.Lobo, input: input('Lobo') }]);
    const wolf = (await api.getCombatants(encounter)).find(({ name }) => name === 'Lobo')!;
    for (const [hidden, id, key] of [[true, wolf.id, tokens.Lobo], [false, wolf.id, tokens.Lobo], [true, `${encounter}_lyra_${c}`, tokens.Lyra]] as const) {
      await api.setCombatVisibility(id, { hidden, hideStats: true, notes: '' });
      expect((await data(`map_tokens/${key}`)).hidden).toBe(hidden);
      expect((await getDoc(at(`combat_public/${id}`))).exists()).toBe(!hidden);
    }
    expect((await data(`map_tokens/${tokens['Lobo flaco']}`)).hidden).toBe(false);
  });
  test('a player saves how much they moved together with the place, and nothing else', async () => {
    const { tokens } = await table();
    login('lyra');
    await mapsApi.moveToken(tokens.Lyra, { x: 3.5, y: 1.5, moved: { turn: 'e:1:lyra', feet: 10, x: 1.5, y: 1.5 } });
    expect(await data(`map_tokens/${tokens.Lyra}`)).toMatchObject({ x: 3.5, moved: { turn: 'e:1:lyra', feet: 10, x: 1.5, y: 1.5 } });
    const mine = at(`map_tokens/${tokens.Lyra}`);
    for (const patch of [{ moved: { turn: 'e', feet: -5, x: 1, y: 1 } }, { moved: { turn: 'e', feet: 5, x: 1, y: 1, extra: 1 } }, { moved: 'mucho' }, { moved: { turn: 'x'.repeat(300), feet: 5, x: 1, y: 1 } }, { combatantId: 'otro' }, { base: { size: 'huge', darkvision: 0, form: '' } }, { size: 'huge' }]) await assertFails(updateDoc(mine, patch));
    await assertFails(mapsApi.moveToken(tokens.Lobo, { x: 3.5, y: 1.5, moved: { turn: 'e', feet: 0, x: 1, y: 1 } }));
  });
  test('the campaign copy does not carry the combat, and keeps the shape before the transformation', async () => {
    const { c, tokens } = await table();
    await updateDoc(at(`map_tokens/${tokens.Lyra}`), { size: 'large', darkvision: 0, base: { size: 'medium', darkvision: 60, form: 'srd_bear' }, moved: { turn: 'e', feet: 5, x: 1, y: 1 }, combatantId: 'x' });
    const lyra = (await mapsApi.exportMaps(c))[0].tokens.find(({ name }) => name === 'Lyra')!;
    expect(lyra).toMatchObject({ size: 'medium', darkvision: 60 });
    for (const key of ['base', 'moved', 'combatantId']) expect(lyra).not.toHaveProperty(key);
  });
});
