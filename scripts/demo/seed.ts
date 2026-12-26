import { signOut } from 'firebase/auth';
// @ts-expect-error `enterAs` existe solo en la prueba local: la agrega start.mjs.
import { auth, enterAs } from '$lib/firebase';
import { setLocale } from '$lib/i18n';
import { ensureProfile, sparkApi as api } from '$lib/api/spark';
import { catalogApi } from '$lib/api/catalog';
import { inventoryApi, open5eInventoryApi } from '$lib/api/inventory';
import { fundId } from '$lib/api/holders';
import { normalizeBuild } from '$lib/rules/characterBuilder';
import { suggestedPools, toPool } from '$lib/rules/classResources';
import { createEmptyCharacterForm } from '$lib/types';
import { mapsApi, NO_TABLE } from '$lib/api/maps';
import { exampleScene } from '../../frontend/demo/mapa/example';

/** Datos de ejemplo, cargados con las mismas funciones y las mismas reglas que usa la aplicación. */
async function as<T>(id: string, name: string, work: () => Promise<T>): Promise<T> {
  await enterAs(id, name);
  await ensureProfile();
  try { return await work(); } finally { await signOut(auth); }
}
async function item(holder: string, key: string, quantity = 1) {
  const record = await catalogApi.getItem(key);
  const converted = open5eInventoryApi.convertToInventoryItem(record);
  await inventoryApi.createItem(holder, { ...converted, description: open5eInventoryApi.cleanDescription(converted.description || record.desc || '', 500), name: record.name, open5eSlug: key, quantity } as any);
}
async function spells(...keys: string[]) {
  return Promise.all(keys.map(async (key) => { const { name, level } = await catalogApi.getSpell(key); return { key, name, level, prepared: true }; }));
}

/** El mapa de la página de prueba, con sus paredes y sus luces. La imagen es la que dibuja `drawExample`. */
async function maps(campaignId: string, heroes: { lyra: string; bruna: string }) {
  // Fuera del navegador, `fetch` no abre archivos: start.mjs deja acá la imagen.
  const data = (globalThis as any).exampleMap as Uint8Array;
  const { width, height, grid, ambient, walls, lights, tokens } = exampleScene();
  const picture = { data, type: 'image/webp' as const, width, height };
  const id = await mapsApi.createMap(campaignId, [], { name: 'Ruinas de Valdehondo', picture, grid, ambient, walls, lights, notes: 'La sombra de la cripta ataca cuando alguien toca el sarcófago. La cámara secreta se abre desde el taller.',
    tokens: tokens.map(({ id: who, ...token }) => ({ ...token, ...(who === 'lyra' || who === 'bruna' ? { userId: who === 'lyra' ? heroes.lyra.split('_')[0] : heroes.bruna.split('_')[0], characterId: heroes[who] } : {}),
      ...(who === 'lobo' ? { creature: 'srd-2024_wolf' } : who === 'ogro' ? { creature: 'srd-2024_ogre' } : {}) })) });
  await mapsApi.createMap(campaignId, [{ id, order: 0 }], { name: 'Ruinas, vistas de día', picture, grid, fog: false });
  await mapsApi.setTable(campaignId, { ...NO_TABLE, mapId: id });
}

export async function seed() {
  await setLocale('es');
  const { campaign, code } = await as('dm', 'Marina', async () => {
    const campaign = await api.createCampaign({ name: 'Las ruinas de Valdehondo' });
    const { code } = await api.invitationLinks.generate(campaign.id, { maxUses: -1, expiresIn: 7 });
    await api.createNote(campaign.id, { title: 'Dónde quedamos', content: 'El grupo encontró la entrada a las ruinas. La puerta tiene tres cerraduras.', isShared: true, category: 'session', tags: [] } as any);
    return { campaign, code };
  });

  const lyra = await as('lyra', 'Tomás', async () => {
    await api.invitationLinks.join(code);
    const form = { ...createEmptyCharacterForm(), name: 'Lyra', class: 'Wizard', level: 5, maxHp: 28, armorClass: 13 };
    form.abilityScores = { ...form.abilityScores, intelligence: 17, dexterity: 14, constitution: 13 };
    form.build = normalizeBuild({ class: { key: 'srd-2024_wizard', name: 'Wizard' }, species: { key: 'srd-2024_elf', name: 'Elf' }, background: { key: 'srd-2024_sage', name: 'Sage' }, castingAbility: 'intelligence', hitDie: 6, slots: [4, 3, 2],
      spells: await spells('srd-2024_fire-bolt', 'srd-2024_shield', 'srd-2024_misty-step', 'srd-2024_fireball', 'spells-that-dont-suck_alter-weather', 'a5e-ag_teleport') });
    const { id } = await api.createCharacter(campaign.id, form);
    await api.changeResource(id, { kind: 'add', pools: suggestedPools(form).map((entry, index) => toPool(entry, `p${index}`)) });
    await item(id, 'srd-2024_quarterstaff');
    await item(id, 'srd-2024_bag-of-holding');
    await item(id, 'vom_book-of-ebon-tides');
    await inventoryApi.updateCurrency(id, { gold: 42, silver: 7 });
    return id;
  });
  const bruna = await as('bruna', 'Ana', async () => {
    await api.invitationLinks.join(code);
    const form = { ...createEmptyCharacterForm(), name: 'Bruna', class: 'Fighter', level: 5, maxHp: 44, armorClass: 16 };
    form.abilityScores = { ...form.abilityScores, strength: 17, constitution: 15 };
    form.build = normalizeBuild({ class: { key: 'srd-2024_fighter', name: 'Fighter' }, species: { key: 'srd-2024_human', name: 'Human' }, background: { key: 'srd-2024_soldier', name: 'Soldier' }, hitDie: 10, weapons: 'martial' });
    const { id } = await api.createCharacter(campaign.id, form);
    await api.changeResource(id, { kind: 'add', pools: suggestedPools(form).map((entry, index) => toPool(entry, `p${index}`)) });
    await api.changeResource(id, { kind: 'adjust', id: 'p0', delta: -1 });
    await item(id, 'srd-2024_longsword');
    await item(id, 'srd-2024_chain-mail');
    await item(id, 'srd-2024_rope');
    return id;
  });

  await as('dm', 'Marina', async () => {
    await api.createCalendar(campaign.id);
    await api.changeDate(campaign.id, { year: 1042, month: 'm10', day: 12 });
    const event = (title: string, month: string, day: number, more: object = {}) => api.saveCalendarEvent(campaign.id, { title, text: '', year: 1042, month, day, length: 1, yearly: false, secret: false, ...more });
    await event('Feria de las Hojas', 'm10', 11, { length: 4, yearly: true, text: 'Puestos, música y carreras de carros en la plaza de Valdehondo.' });
    await event('El culto abre la segunda cerradura', 'm10', 15, { secret: true, text: 'Si nadie vigila la puerta, la encuentran abierta.' });
    await event('Reunión con la condesa', 'm10', 18);
    await event('Se cierra el paso de montaña', 'm12', 1, { length: 60, yearly: true, text: 'Con la nieve no pasan carros.' });
    await event('Baile de la condesa', 'f2', 1, { length: 2, yearly: true, text: 'Las puertas de la casa quedan abiertas las dos noches.' });
    await event('Vuelve el dragón', 'm1', 6, { year: 1043, secret: true });
    await api.setWeather(campaign.id, { kind: 'fog', text: '' });
  });

  await as('dm', 'Marina', async () => {
    const fund = fundId(campaign.id);
    await item(fund, 'srd-2024_torch', 10);
    await inventoryApi.updateCurrency(fund, { gold: 120 });
    const encounter = await api.createEncounter(campaign.id, 'Emboscada en el puente', true);
    await api.addCombatant(encounter.id, { type: 'character', characterId: lyra, initiative: 17, maxHp: 28, armorClass: 13 });
    await api.addCombatant(encounter.id, { type: 'character', characterId: bruna, initiative: 11, maxHp: 44, armorClass: 16 });
    const add = async (key: string, count: number, initiative: number) => {
      const monster = await catalogApi.getMonster(key);
      await api.addCreatureGroup(encounter.id, { name: monster.name, count, initiative, initiativeBonus: 0, rollInitiative: false, maxHp: monster.hit_points, armorClass: monster.armor_class, monsterSlug: key, creatureSource: 'open5e', hidden: false, hideStats: false, notes: '', cr: monster.challenge_rating });
    };
    await add('srd-2024_wolf', 2, 14);
    await add('a5e-mm_lich', 1, 9);
    await add('tob-2023_nihileth', 1, 6); // De Kobold Press: queda en inglés.
    const wolf = (await api.getCombatants(encounter.id)).find(({ monsterSlug }) => monsterSlug === 'srd-2024_wolf')!;
    await api.applyCombatantHealth(wolf.id, { type: 'damage', amount: 6 });
    await api.addCondition(wolf.id, 'Prone', 'Bruna', 1, 'start');
    await api.nextTurn(encounter.id);
  });

  await as('dm', 'Marina', () => maps(campaign.id, { lyra, bruna }));
}
