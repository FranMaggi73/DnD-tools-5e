// Página de prueba del mapa. Uso: node scripts/demo/mapa.mjs [--no-open] [--port=5195]
// Vive en frontend/demo, fuera de las rutas: la compilación que se publica no la incluye. No usa Firebase ni emuladores.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HOST = '127.0.0.1';
const port = Number(process.argv.find((argument) => argument.startsWith('--port='))?.slice(7)) || 5195;
const frontend = join(resolve(dirname(fileURLToPath(import.meta.url)), '../..'), 'frontend');
if (!existsSync(join(frontend, 'node_modules'))) {
  console.error('Faltan las dependencias: corré «pnpm install --frozen-lockfile» en la raíz.');
  process.exit(1);
}
process.chdir(frontend); // Tailwind busca su configuración en la carpeta actual.
const load = (name) => import(pathToFileURL(join(frontend, 'node_modules', name)).href);
const { createServer } = await load('vite/dist/node/index.js');
const { svelte, vitePreprocess } = await load('@sveltejs/vite-plugin-svelte/src/index.js');
const url = `http://${HOST}:${port}/`;
try {
  const server = await createServer({
    root: join(frontend, 'demo/mapa'), configFile: false, logLevel: 'error', cacheDir: join(frontend, 'node_modules/.vite-mapa'),
    resolve: { alias: { $lib: join(frontend, 'src/lib') } },
    server: { host: HOST, port, strictPort: true, hmr: false, watch: null, fs: { allow: [frontend] } },
    css: { postcss: frontend },
    plugins: [svelte({ configFile: false, preprocess: vitePreprocess() })]
  });
  await server.listen();
} catch (cause) {
  console.error(/already in use/.test(String(cause)) ? `El puerto ${port} está ocupado. Probá con otro: --port=5196` : cause);
  process.exit(1);
}
console.log(`Lista: ${url}\nPara cerrar: Ctrl+C.`);
if (!process.argv.includes('--no-open')) {
  const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
