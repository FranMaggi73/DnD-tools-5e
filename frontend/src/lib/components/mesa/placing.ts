import { catalogApi } from '$lib/api/catalog';
import { creatureName, fighterName } from '$lib/api/catalogText';
import { getCreature } from '$lib/api/creatures';
import { mapsApi } from '$lib/api/maps';
import { blocked, bulk, Sight } from '$lib/mesa/vision';
import { SIZES, snap, toMap, type Point, type Scene, type Size, type Token } from '$lib/mesa/scene';
import { creatureDarkvision, speciesDarkvision } from '$lib/rules/darkvision';
import type { Character, Combatant } from '$lib/types';
import type { LiveMap } from './live.svelte';

const HEROES = ['#1f6f8b', '#9a5b13', '#5b3f8c', '#2f6b2f', '#8c2f5f', '#3f5f8c'];
const CREATURE = '#6b2320';
type Fresh = Omit<Token, 'id' | 'x' | 'y'>;

/** El casillero libre más cercano a un punto, en casilleros. Si se puede, del mismo lado de las paredes. */
export function freeSpot(scene: Scene, near: Point, size: Size): Point {
  const middle = snap(near, size);
  const taken = (at: Point) => scene.tokens.some((token) => Math.max(Math.abs(token.x - at.x), Math.abs(token.y - at.y)) < (SIZES[token.size] + SIZES[size]) / 2);
  const inside = (at: Point) => { const x = scene.grid.x + at.x * scene.grid.size, y = scene.grid.y + at.y * scene.grid.size; return x > 0 && y > 0 && x < scene.width && y < scene.height; };
  const sight = new Sight(), from = toMap(scene.grid, middle);
  sight.update(scene.walls);
  let beyond: Point | null = null;
  for (let ring = 0; ring < 12; ring++) for (let dy = -ring; dy <= ring; dy++) for (let dx = -ring; dx <= ring; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
    const at = { x: middle.x + dx, y: middle.y + dy };
    if (!inside(at) || taken(at)) continue;
    if (!blocked(sight.walls, from, toMap(scene.grid, at), bulk(size) * scene.grid.size)) return at;
    beyond ??= at;
  }
  return beyond ?? middle;
}

/** `checked`: lo que dice la ficha de su visión en la oscuridad; null si no se pudo saber, y hay que revisarla. */
export async function heroToken(character: Character, index: number): Promise<{ token: Fresh; checked: number | null }> {
  const { species, variant, lineage = '' } = character.build ?? {};
  // Si el catálogo no carga, la ficha entra igual y se avisa que hay que revisarla.
  const checked = species?.key ? await Promise.all([species, variant].map((option) => (option?.key ? catalogApi.getOption(option.key) : null))).then((options) => speciesDarkvision(options, lineage), () => null) : null;
  return { token: { name: character.name, size: 'medium', color: HEROES[Math.max(0, index) % HEROES.length], darkvision: checked ?? 0, userId: character.userId, characterId: character.id }, checked };
}
export async function bodyOf(slug: string): Promise<{ size: Size; darkvision: number; name: string }> {
  const creature = await getCreature(slug), size = creature.size.toLowerCase() as Size;
  return { size: Object.hasOwn(SIZES, size) ? size : 'medium', darkvision: creatureDarkvision(creature.senses), name: creatureName(creature.name, slug) };
}
export const creatureToken = async (slug: string): Promise<Fresh> => ({ ...(await bodyOf(slug)), color: CREATURE });

/** Pone en el mapa las fichas de quienes están peleando: las invocaciones, al lado de quien las trajo. */
export async function placeFighters(live: LiveMap, fighters: Combatant[], characters: Character[], center: Point) {
  const slugs: Record<string, string> = {};
  const fresh = await Promise.all(fighters.map(async (fighter): Promise<{ near?: string; token: Fresh; slug: string }> => {
    const hero = characters.find(({ id }) => id === fighter.characterId);
    if (hero) return { token: { ...(await heroToken(hero, characters.indexOf(hero))).token, hidden: fighter.hidden }, slug: '' };
    const slug = fighter.monsterSlug || '', master = characters.find(({ id }) => id === fighter.allyId);
    // Una criatura sin ficha en el catálogo entra igual, mediana.
    const body = slug ? await bodyOf(slug).catch(() => null) : null;
    return { near: fighter.allyId, slug, token: { size: body?.size ?? 'medium', darkvision: body?.darkvision ?? 0, color: master ? '#4d6b20' : CREATURE, name: fighterName(fighter).slice(0, 40), hidden: fighter.hidden, combatantId: fighter.id, ...(master ? { userId: master.userId } : {}) } };
  }));
  const { scene } = live;
  if (!scene) return;
  let next = scene;
  for (const { token, slug, near } of fresh) {
    const id = mapsApi.newTokenId(), master = near && next.tokens.find(({ characterId }) => characterId === near);
    next = { ...next, tokens: [...next.tokens, { ...token, id, ...freeSpot(next, master || center, token.size) }] };
    if (slug) slugs[id] = slug;
  }
  live.change(next);
  if (Object.keys(slugs).length) live.setSecret({ creatures: { ...live.secret.creatures, ...slugs } });
}

/** La ficha de quien se transformó toma el tamaño y la visión de la bestia, y después vuelve a los suyos. */
export async function reshape(live: LiveMap, characters: Character[]) {
  const patches = new Map<string, Partial<Token>>();
  for (const token of live.tokens) {
    const character = characters.find(({ id }) => id === token.characterId);
    if (!character) continue;
    const slug = character.build?.form?.slug ?? '';
    if (slug === (token.base?.form ?? '')) continue;
    if (!slug) { patches.set(token.id, { size: token.base!.size, darkvision: token.base!.darkvision, base: undefined }); continue; }
    const body = await bodyOf(slug).catch(() => null);
    if (body) patches.set(token.id, { size: body.size, darkvision: body.darkvision, base: { size: token.base?.size ?? token.size, darkvision: token.base?.darkvision ?? token.darkvision, form: slug } });
  }
  const { scene } = live;
  if (!scene || !patches.size) return;
  // No es algo que hizo quien dirige: no se deshace desde el mapa, se deshace volviendo a la forma propia.
  live.change({ ...scene, tokens: scene.tokens.map((token) => { const patch = patches.get(token.id); return patch ? { ...token, ...patch, ...snap(token, patch.size!) } : token; }) }, false);
}
