import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { LOCALES, setLocale, type Locale } from '../frontend/src/lib/i18n';
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { normalizeBuild } from '../frontend/src/lib/rules/characterBuilder';
import { activityText } from '../frontend/src/lib/rules/activity';
import { poolLabel, renamedPool, suggestedPools, toPool } from '../frontend/src/lib/rules/classResources';
import { encodeBackup, parseBackup, type Backup } from '../frontend/src/lib/rules/backup';
import { resourcePools, type ResourcePool } from '../frontend/src/lib/rules/tablePlay';
import { createEmptyCharacterForm, type Monster } from '../frontend/src/lib/types';

// Los contadores guardados, de punta a punta: con la clave y como los dejó la versión anterior, en cada idioma.
let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dnd-pools', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
});
beforeEach(async () => {
  await env.clearFirestore();
  state.db = env.authenticatedContext('dm', { email: 'dm@example.com', email_verified: true }).firestore() as unknown as Firestore;
  state.auth.currentUser = { uid: 'dm', email: 'dm@example.com', displayName: 'dm', photoURL: '' };
});
afterEach(async () => { await setLocale('es'); });
afterAll(async () => { await env?.cleanup(); });

const bear = { slug: 'srd-2024_brown-bear', name: 'Brown Bear', size: 'Large', type: 'Beast', alignment: 'unaligned', armor_class: 11, hit_points: 22, hit_dice: '3d10 + 6', challenge_rating: '1', speed: { walk: 40 },
  strength: 17, dexterity: 12, constitution: 15, intelligence: 2, wisdom: 13, charisma: 7 } as Monster;
const sheet = (druid: number, warlock: number) => ({
  ...createEmptyCharacterForm(), name: 'Lyra', class: 'Druid', level: druid + warlock, maxHp: 30,
  build: normalizeBuild({ class: { key: 'srd-2024_druid', name: 'Druid' }, castingAbility: 'wisdom', slots: druid >= 5 ? [4, 3, 2] : [4, 3], pactSlots: 2, pactLevel: Math.ceil(warlock / 2),
    extraClasses: [{ class: { key: 'srd-2024_warlock', name: 'Warlock' }, level: warlock, castingAbility: 'charisma' }] })
});
const old = ({ key, level, ...pool }: ResourcePool): ResourcePool => pool;

test.each((Object.keys(LOCALES) as Locale[]).flatMap((code) => [[code, 'nuevos'], [code, 'viejos']] as const))('en %s, con contadores %s', async (code, kind) => {
  await setLocale(code);
  const campaign = await api.createCampaign({ name: 'Aventura' });
  const { id } = await api.createCharacter(campaign.id, sheet(4, 2));
  const read = async () => resourcePools((await getDoc(doc(state.db, 'character_resources', id))).data()?.poolsJson);
  const left = async () => (await read()).map(({ current, max }) => `${current}/${max}`);

  const pools = suggestedPools(sheet(4, 2)).map((entry, index) => toPool(entry, `p${index}`));
  await api.changeResource(id, { kind: 'add', pools: kind === 'viejos' ? pools.map(old) : pools });
  expect((await read()).map(({ key }) => key)).toEqual(kind === 'viejos' ? Array(5).fill(undefined) : ['slot1', 'slot2', 'pact', 'druid:wildshape', 'warlock:cunning']);
  // Agregarlos otra vez, ahora con clave, no los repite.
  await api.changeResource(id, { kind: 'add', pools: pools.map((pool) => ({ ...pool, id: `otro${pool.id}` })) });
  expect(await left()).toEqual(['4/4', '3/3', '2/2', '2/2', '1/1']);

  await api.castSpell(id, { name: 'Moonbeam', level: 2, poolId: 'p1', concentration: false });
  await api.castSpell(id, { name: 'Hex', level: 1, poolId: 'p2', concentration: false });
  await expect(api.castSpell(id, { name: 'Moonbeam', level: 2, poolId: 'p2', concentration: false })).rejects.toThrow();
  await api.takeForm(id, bear, { kind: 'wild', temporaryHp: 4, spend: true });
  expect(await left()).toEqual(['4/4', '2/3', '1/2', '1/2', '1/1']);

  await api.updateCharacter(id, sheet(5, 3));
  expect(await left()).toEqual(['4/4', '2/3', '2/2', '1/2', '1/2', '1/1']);
  await api.castSpell(id, { name: 'Call Lightning', level: 3, poolId: (await read())[2].id, concentration: false });
  // El pacto ya es de nivel 2.
  await api.castSpell(id, { name: 'Misty Step', level: 2, poolId: 'p2', concentration: false });
  expect(await left()).toEqual(['4/4', '2/3', '1/2', '0/2', '1/2', '1/1']);
  await api.restCharacter(id, 'short');
  expect(await left()).toEqual(['4/4', '2/3', '1/2', '2/2', '2/2', '1/1']);
  await api.restCharacter(id, 'long');
  expect(await left()).toEqual(['4/4', '3/3', '2/2', '2/2', '2/2', '1/1']);

  // La bitácora se sigue guardando en español.
  const log = (await getDocs(query(collection(state.db, 'campaign_activity'), where('campaignId', '==', campaign.id)))).docs.map((entry) => entry.data().message);
  expect(log).toContain('Lyra lanzó Call Lightning con un espacio de nivel 3.');
});

test.each(['nuevos', 'viejos'])('un guerrero con contadores %s: la pantalla dice la etiqueta y la ficha guarda lo de siempre', async (kind) => {
  const fighter = (level: number) => ({ ...createEmptyCharacterForm(), name: 'Bruna', class: 'Fighter', level, maxHp: 30, build: normalizeBuild({ class: { key: 'srd-2024_fighter', name: 'Fighter' } }) });
  const campaign = await api.createCampaign({ name: 'Aventura' });
  const { id } = await api.createCharacter(campaign.id, fighter(3));
  const read = async () => resourcePools((await getDoc(doc(state.db, 'character_resources', id))).data()?.poolsJson);
  const pools = suggestedPools(fighter(3)).map((entry, index) => toPool(entry, `p${index}`));
  await api.changeResource(id, { kind: 'add', pools: kind === 'viejos' ? pools.map(old) : pools });
  const wind = async () => (await read()).find((pool) => pool.id === 'p0')!;
  expect((await wind()).name).toBe('Segundo aliento (Second Wind)');
  expect(poolLabel(await wind())).toBe('Tomar aliento (Second Wind)');

  await api.changeResource(id, { kind: 'adjust', id: 'p0', delta: -2 });
  await api.changeResource(id, { kind: 'save', pool: renamedPool(await wind(), 'Tomar aliento (Second Wind)') });
  await api.restCharacter(id, 'short');
  expect(await wind()).toMatchObject({ name: 'Segundo aliento (Second Wind)', current: 1, max: 2 });
  await api.updateCharacter(id, fighter(4));
  await api.restCharacter(id, 'long');
  expect(await wind()).toMatchObject({ name: 'Segundo aliento (Second Wind)', current: 3, max: 3 });
  expect((await read()).filter(({ name }) => name.includes('Second Wind'))).toHaveLength(1);

  const log = (await getDocs(query(collection(state.db, 'campaign_activity'), where('campaignId', '==', campaign.id)))).docs.map((entry) => entry.data() as { message: string });
  const spent = log.find(({ message }) => message.includes('2 → 0'))!;
  expect(spent.message).toBe('Bruna: Segundo aliento (Second Wind), 2 → 0.');
  expect(activityText(spent)).toBe('Bruna: Tomar aliento (Second Wind), 2 → 0.');

  // La copia lleva lo guardado tal cual, y vuelve igual. También el nombre que eligió la persona.
  for (const typed of [poolLabel(await wind()), 'Segundo aliento (Second Wind)']) {
    await api.changeResource(id, { kind: 'save', pool: renamedPool(await wind(), typed) });
    const copy = parseBackup(encodeBackup(await api.exportCharacter(id))) as Extract<Backup, { kind: 'character' }>;
    expect(copy.character.pools).toEqual(await read());
    await api.changeResource(id, { kind: 'remove', id: 'p0' });
    await api.restoreCharacter(campaign.id, 'dm', copy.character);
    expect(await read()).toEqual(copy.character.pools);
    expect(poolLabel(await wind())).toBe(typed);
  }
});
