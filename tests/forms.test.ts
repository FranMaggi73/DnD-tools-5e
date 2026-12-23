import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { read } from '../frontend/src/lib/api/firestore';
import { encodeBuild, normalizeBuild } from '../frontend/src/lib/rules/characterBuilder';
import { armorOf, beyondLimits, castingNote, formHp, formOver, makeForm, readForm, scoresOf, speedOf, wildShapeLimits } from '../frontend/src/lib/rules/forms';
import { createEmptyCharacterForm, type Character, type Monster } from '../frontend/src/lib/types';
import { abilityTotal, initiativeTotal, passiveScore, saveTotal, skillTotal } from '../frontend/src/lib/utils/sheetLabels';

const bear = {
  slug: 'srd-2024_brown-bear', name: 'Brown Bear', size: 'Large', type: 'Beast', alignment: 'unaligned', armor_class: 11, hit_points: 22, hit_dice: '3d10 + 6', challenge_rating: '1', initiative_bonus: 1,
  speed: { walk: 40, climb: 30 }, skills: { perception: 3 }, strength: 17, strength_save: 3, dexterity: 12, dexterity_save: 1, constitution: 15, constitution_save: 2, intelligence: 2, intelligence_save: -4, wisdom: 13, wisdom_save: 1, charisma: 7, charisma_save: -2
} as Monster;
const eagle = { ...bear, slug: 'srd-2024_eagle', name: 'Eagle', challenge_rating: '0', speed: { walk: 10, fly: 60 } } as Monster;

const sheetOf = (level: number, subclass = '', edition: '2014' | '2024' = '2024') => ({
  ...createEmptyCharacterForm(), name: 'Lyra', class: 'Druid', level, maxHp: 38, armorClass: 14, initiative: 0,
  abilityScores: { strength: 8, dexterity: 10, constitution: 14, intelligence: 12, wisdom: 18, charisma: 10 },
  savingThrows: { strength: false, dexterity: false, constitution: false, intelligence: true, wisdom: true, charisma: false },
  build: normalizeBuild({ edition, class: { key: edition === '2024' ? 'srd-2024_druid' : 'srd_druid', name: 'Druid' }, subclass: { key: '', name: subclass }, hitDie: 8, castingAbility: 'wisdom' })
});
const character = (level: number, subclass = '', edition: '2014' | '2024' = '2024') => {
  const form = sheetOf(level, subclass, edition);
  const skills = form.skills.map((skill) => (skill.name === 'Perception' ? { ...skill, proficient: true } : skill));
  return { ...form, skills, id: 'x', currentHp: 38, temporaryHp: 0, conditions: [], rules: { exhaustion: 0, lifeState: 'alive' } } as unknown as Character;
};
const wearing = (who: Character, monster: Monster, kind: 'wild' | 'spell' = 'wild', temporaryHp = 9): Character => ({ ...who, temporaryHp, build: { ...who.build!, form: makeForm(who, monster, kind) } });

describe('Qué formas puede tomar', () => {
  test('the limits follow the druid level, the circle and the edition', () => {
    expect(wildShapeLimits(character(1))).toBeNull();
    expect(wildShapeLimits({ class: 'Wizard', level: 9, build: normalizeBuild({ class: { key: '', name: 'Wizard' } }) })).toBeNull();
    expect([2, 4, 8].map((level) => wildShapeLimits(character(level))).map((limits) => [limits!.challenge, limits!.fly, limits!.known])).toEqual([[0.25, false, 4], [0.5, false, 6], [1, true, 8]]);
    expect([3, 6, 9, 20].map((level) => wildShapeLimits(character(level, 'Circle of the Moon'))!.challenge)).toEqual([1, 2, 3, 6]);
    expect(wildShapeLimits(character(2, 'Circle of the Moon', '2014'))).toMatchObject({ challenge: 1, swim: false, known: 0 });
    // Con dos clases, cuenta solo el nivel de druida.
    const mixed = character(8);
    expect(wildShapeLimits({ ...mixed, build: { ...mixed.build!, extraClasses: [{ class: { key: '', name: 'Monk' }, subclass: { key: '', name: '' }, level: 5, hitDie: 8, castingAbility: 'none' }] } })!.level).toBe(3);
  });
  test('a beast beyond the limits is announced, not forbidden', () => {
    expect(beyondLimits(bear, wildShapeLimits(character(2))!)).toEqual(['es de desafío 1 y su máximo es 1/4']);
    expect(beyondLimits(eagle, wildShapeLimits(character(4))!)).toHaveLength(1);
    expect(beyondLimits(eagle, wildShapeLimits(character(8))!)).toEqual([]);
  });
});

describe('La ficha con la forma puesta', () => {
  test('2024: own life plus the druid level as temporary, and the best of both sheets', () => {
    const druid = character(6);
    expect(formHp(bear, 'wild', wildShapeLimits(druid))).toEqual({ amount: 6, bound: false });
    const shaped = wearing(druid, bear);
    expect(scoresOf(shaped)).toMatchObject({ strength: 17, constitution: 15, wisdom: 18, intelligence: 12 });
    expect([armorOf(shaped), speedOf(shaped), abilityTotal(shaped, 'strength')]).toEqual([11, 40, 3]);
    // Percepción: la propia, con competencia, es mejor que la del oso. La salvación de Fuerza sale del oso.
    expect(skillTotal(shaped, shaped.skills.find((skill) => skill.name === 'Perception')!)).toBe(7);
    expect(passiveScore(shaped, 'Perception')).toBe(17);
    expect([saveTotal(shaped, 'strength'), saveTotal(shaped, 'wisdom'), initiativeTotal(shaped)]).toEqual([3, 7, 1]);
    const tired = { ...shaped, rules: { ...shaped.rules, exhaustion: 1 } };
    expect(saveTotal(tired, 'strength')).toBe(1);
    expect(shaped.armorClass).toBe(14);
  });
  test('Circle of the Moon: three times the level and its own armor', () => {
    const moon = character(6, 'Circle of the Moon');
    expect(formHp(bear, 'wild', wildShapeLimits(moon)).amount).toBe(18);
    expect(armorOf(wearing(moon, bear))).toBe(17);
    expect(armorOf(wearing(moon, bear, 'spell'))).toBe(11);
  });
  test('a spell, and the 2014 rules, give the life of the beast and end with it', () => {
    expect(formHp(bear, 'spell', null)).toEqual({ amount: 22, bound: true });
    expect(formHp(bear, 'wild', wildShapeLimits(character(6, '', '2014')))).toEqual({ amount: 22, bound: true });
    const shaped = wearing(character(6), bear, 'spell', 22);
    expect([scoresOf(shaped).wisdom, saveTotal(shaped, 'wisdom'), saveTotal(shaped, 'intelligence')]).toEqual([13, 1, -4]);
    expect(skillTotal(shaped, shaped.skills.find((skill) => skill.name === 'Perception')!)).toBe(3);
    expect(formOver(shaped)).toBe('');
    expect(formOver({ ...shaped, temporaryHp: 0 })).toContain('vida temporal');
    expect(formOver({ ...wearing(character(6), bear), temporaryHp: 0 })).toBe('');
    expect(formOver({ ...wearing(character(6), bear), conditions: ['Stunned'] })).toContain('incapacitado');
  });
  test('what can be cast depends on the circle and the level', () => {
    expect(castingNote(wearing(character(6), bear))).toContain('No puede lanzar');
    expect(castingNote(wearing(character(6, 'Circle of the Moon'), bear))).toContain('su círculo');
    expect(castingNote(wearing(character(6, 'Circle of the Moon', '2014'), bear))).toContain('No puede lanzar');
    expect(castingNote(wearing(character(18), bear))).toContain('con precio');
    expect(castingNote(wearing(character(18), bear, 'spell'))).toContain('No puede lanzar');
  });
  test('what is saved is checked when read', () => {
    const form = makeForm(character(6), bear, 'wild');
    expect(normalizeBuild(encodeBuild({ ...character(6).build!, form })).form).toEqual(form);
    expect(readForm({ slug: 'x' })).toBeNull();
    expect(readForm({ ...form, armorClass: 'mucha', speed: { walk: -4, volar: 9 }, skills: { perception: 3, 'x y': 2 } })).toMatchObject({ armorClass: 10, speed: {}, skills: { perception: 3 } });
    expect('form' in normalizeBuild({})).toBe(false);
  });
});

describe('Transformarse en la mesa', () => {
  let env: RulesTestEnvironment;
  function login(uid: string) {
    state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
    state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
  }
  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-dnd-forms', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
  });
  beforeEach(async () => { await env.clearFirestore(); });
  afterAll(async () => { await env?.cleanup(); });

  async function table() {
    login('dm');
    const c = await api.createCampaign({ name: 'Aventura' });
    const link = await api.invitationLinks.generate(c.id, { maxUses: 5, expiresIn: 1 });
    login('bruna');
    await api.invitationLinks.join(link.code);
    await api.createCharacter(c.id, { ...createEmptyCharacterForm(), name: 'Bruna' });
    login('lyra');
    await api.invitationLinks.join(link.code);
    const lyra = await api.createCharacter(c.id, sheetOf(6));
    return { c, id: lyra.id };
  }
  const sheet = (id: string) => read<Character>('characters', id);

  test('it spends a use, remembers the form and comes back untouched', async () => {
    const { id } = await table();
    await expect(api.takeForm(id, bear, { kind: 'wild', temporaryHp: 6, spend: true })).rejects.toThrow('contador');
    await api.changeResource(id, { kind: 'add', pools: [{ id: 'ws', name: 'Forma salvaje (Wild Shape)', max: 3, current: 1, recovery: 'long', short: 1 }] });
    await api.takeForm(id, bear, { kind: 'wild', temporaryHp: 6, spend: true, remember: true });
    const shaped = await sheet(id);
    expect(shaped).toMatchObject({ temporaryHp: 6, armorClass: 14, maxHp: 38, build: { form: { name: 'Brown Bear' }, knownForms: [{ key: bear.slug }] } });
    expect(JSON.parse((await getDoc(doc(state.db, 'character_resources', id))).data()!.poolsJson)[0].current).toBe(0);
    await expect(api.takeForm(id, eagle, { kind: 'wild', temporaryHp: 6, spend: true })).rejects.toThrow('usos');
    // Editar la ficha no saca la forma ni las que conoce.
    await api.updateCharacter(id, { ...sheetOf(6), name: 'Lyra la gris' });
    expect((await sheet(id)).build).toMatchObject({ form: { name: 'Brown Bear' }, knownForms: [{ key: bear.slug }] });
    await api.leaveForm(id);
    const back = await sheet(id);
    expect(back.build!.form).toBeUndefined();
    expect([back.armorClass, back.temporaryHp]).toEqual([14, 6]);
    await api.forgetForm(id, bear.slug);
    expect((await sheet(id)).build!.knownForms).toEqual([]);
  });

  test('in combat the player changes only the armor and temporary life of the own fighter', async () => {
    const { c, id } = await table();
    login('dm');
    const encounter = await api.createEncounter(c.id, 'Bosque');
    for (const user of ['lyra', 'bruna']) await api.addCombatant(encounter.id, { type: 'character', characterId: `${user}_${c.id}`, initiative: 10, maxHp: 1, armorClass: 1 });
    const fighter = `${encounter.id}_${id}`;
    // Un conjuro le había subido la CA en este combate.
    await api.setCombatVisibility(fighter, { hidden: false, hideStats: false, notes: '', armorClass: 16 });
    login('lyra');
    await assertSucceeds(api.takeForm(id, bear, { kind: 'spell', temporaryHp: 22 }));
    login('dm');
    const inside = async () => (await api.getCombatants(encounter.id)).find((entry) => entry.id === fighter)!;
    expect(await inside()).toMatchObject({ armorClass: 11, temporaryHp: 22, currentHp: 38 });
    expect((await getDoc(doc(state.db, 'combat_public', fighter))).data()).toMatchObject({ armorClass: 11 });
    // El daño le saca primero la vida de la bestia.
    await api.applyCombatantHealth(fighter, { type: 'damage', amount: 25 });
    expect(await inside()).toMatchObject({ temporaryHp: 0, currentHp: 35 });
    login('lyra');
    expect(formOver(await sheet(id))).toContain('vida temporal');
    await assertSucceeds(api.leaveForm(id));
    login('dm');
    expect(await inside()).toMatchObject({ armorClass: 16, temporaryHp: 0, currentHp: 35 });
    // Sin una forma de por medio, o en el combatiente de otra persona, no puede tocar nada.
    login('lyra');
    await assertFails(updateDoc(doc(state.db, 'combatants', fighter), { armorClass: 30 }));
    const cheat = writeBatch(state.db);
    cheat.update(doc(state.db, 'combatants', fighter), { armorClass: 11, temporaryHp: 90 });
    cheat.update(doc(state.db, 'characters', id), { buildJson: '{}' });
    await assertFails(cheat.commit());
    await assertFails(updateDoc(doc(state.db, 'combatants', `${encounter.id}_bruna_${c.id}`), { temporaryHp: 5 }));
    await assertFails(api.takeForm(`bruna_${c.id}`, bear, { kind: 'spell', temporaryHp: 22 }));
  });

  test('the DM can do it for the player', async () => {
    const { id } = await table();
    login('dm');
    await api.takeForm(id, bear, { kind: 'spell', temporaryHp: 22 });
    expect((await sheet(id)).build!.form).toMatchObject({ kind: 'spell', bound: true });
    await api.leaveForm(id);
    expect((await sheet(id)).temporaryHp).toBe(0);
    login('bruna');
    await assertFails(api.takeForm(id, bear, { kind: 'spell', temporaryHp: 22 }));
  });

  test('entering the combat already transformed uses the armor of the form', async () => {
    const { c, id } = await table();
    await api.takeForm(id, bear, { kind: 'wild', temporaryHp: 6 });
    login('dm');
    const encounter = await api.createEncounter(c.id, 'Bosque');
    await api.addCombatant(encounter.id, { type: 'character', characterId: id, initiative: 10, maxHp: 1, armorClass: 1 });
    expect((await api.getCombatants(encounter.id))[0].armorClass).toBe(11);
    login('lyra');
    await api.leaveForm(id);
    login('dm');
    expect((await api.getCombatants(encounter.id))[0].armorClass).toBe(14);
  });
});
