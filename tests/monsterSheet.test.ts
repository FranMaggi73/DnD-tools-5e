import { afterAll, beforeAll, expect, test } from 'vitest';
import { fileURLToPath } from 'node:url';

// Compila el componente con la configuración real del frontend.
const frontend = fileURLToPath(new URL('../frontend', import.meta.url));
const frontendModule = (path: string) => import(/* @vite-ignore */ new URL(`../frontend/node_modules/${path}`, import.meta.url).href);
let server: any;
let render: (props: Record<string, unknown>) => string;
let tray: typeof import('../frontend/src/lib/stores/dice.svelte');
beforeAll(async () => {
  const { createServer } = await frontendModule('vite/dist/node/index.js');
  const { svelte, vitePreprocess } = await frontendModule('@sveltejs/vite-plugin-svelte/src/index.js');
  server = await createServer({
    root: frontend, configFile: false, appType: 'custom', logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { disabled: true },
    resolve: { alias: { $lib: `${frontend}/src/lib` } },
    plugins: [svelte({ configFile: false, prebundleSvelteLibraries: false, preprocess: vitePreprocess() })]
  });
  const sheet = (await server.ssrLoadModule('/src/lib/components/MonsterSheet.svelte')).default;
  const svelte5 = await server.ssrLoadModule('svelte/server');
  tray = await server.ssrLoadModule('/src/lib/stores/dice.svelte.ts');
  render = props => svelte5.render(sheet, { props }).body;
});
afterAll(async () => { await server?.close(); });

const monster = { name: 'Goblin', size: 'Small', type: 'humanoid', alignment: 'neutral evil', armor_class: 15, hit_points: 7, hit_dice: '2d6',
  strength: 8, dexterity: 14, constitution: 10, intelligence: 10, wisdom: 8, charisma: 8, speed: { walk: 30 },
  special_abilities: [], actions: [], bonus_actions: [], reactions: [], legendary_actions: [] };

test('the library opens a monster without a combatant and shows its base statistics', () => {
  const html = render({ monster });
  expect(html).toContain('>15<');
  expect(html).toContain('>7<');
  expect(html).toContain('2d6');
  expect(html).not.toContain('CA actual');
  // Svelte 5 recorta los espacios al borde de cada etiqueta.
  expect(html.replace(/<[^>]*>/g, '')).toContain('Salvaciones: ');
});
test('in combat the sheet shows the current values of the combatant', () => {
  const html = render({ monster, combatant: { armorClass: 17, currentHp: 3, maxHp: 9, initiative: 21 } });
  expect(html).toContain('CA actual');
  expect(html).toContain('3/9');
  expect(html).toContain('>21<');
});
test('checks and attacks can be rolled only inside a campaign', () => {
  const armed = { ...monster, dexterity_save: 4, skills: { sleight_of_hand: 6 }, actions: [{ name: 'Scimitar', desc: 'Melee Weapon Attack: +4 to hit. Hit: 5 (1d6 + 2) slashing damage.' }] };
  expect(render({ monster: armed })).not.toContain('Tirar');
  tray.setupDice('mesa', true, async () => {});
  const html = render({ monster: armed });
  for (const label of ['Tirar Fuerza (-1)', 'Tirar Salvación de Destreza (+4)', 'Tirar Juego de Manos (+6)', 'Tirar ataque de Scimitar: 1d20+4', 'Tirar dados de Scimitar: 1d6+2']) expect(html).toContain(label);
});
test('the DM keeps rolls private by default and a hidden creature never reaches the table', async () => {
  const shared: string[] = [];
  const publish = async (campaignId: string, roll: { label: string }, _author: string, visibility: string) => { shared.push(`${campaignId}:${roll.label}${visibility === 'dm' ? ' (dm)' : ''}`); };
  tray.setupDice('mesa', true, publish);
  tray.rollCheck('Sigilo', 2);
  expect(shared).toEqual([]);
  tray.setAudience('table');
  tray.rollCheck('Percepción', 2, { author: 'Goblin' });
  tray.rollCheck('Emboscada', 2, { author: 'Goblin oculto', secret: true });
  expect(shared).toEqual(['mesa:Percepción']);
  tray.setupDice('otra', false, publish);
  tray.dice.mode = 'advantage';
  expect(tray.roll('1d20', 'Suerte')?.detail).toContain('ventaja');
  expect(tray.dice.mode).toBe('normal');
  expect(shared).toEqual(['mesa:Percepción', 'otra:Suerte']);
  tray.setAudience('dm');
  tray.rollCheck('Engaño', 1);
  tray.setAudience('none');
  tray.rollCheck('Historia', 1);
  expect(shared).toEqual(['mesa:Percepción', 'otra:Suerte', 'otra:Engaño (dm)']);
  expect(tray.roll('nada')).toBeNull();
  expect(tray.dice.error).toContain('2d6+3');
});
