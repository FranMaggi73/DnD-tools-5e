import { afterAll, beforeAll, expect, test } from 'vitest';
import { fileURLToPath } from 'node:url';

// Compila el componente con la configuración real del frontend.
const frontend = fileURLToPath(new URL('../frontend', import.meta.url));
const frontendModule = (path: string) => import(/* @vite-ignore */ new URL(`../frontend/node_modules/${path}`, import.meta.url).href);
let server: any;
let render: (props: Record<string, unknown>) => string;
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
