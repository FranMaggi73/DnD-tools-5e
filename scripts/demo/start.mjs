// Prueba local: abre la aplicación con emuladores y datos de ejemplo. Uso: node scripts/demo/start.mjs [--no-open]
// Nunca habla con el proyecto real: reemplaza `$lib/firebase` por uno que solo conoce los emuladores de esta máquina.
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { createServer as probe } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HOST = '127.0.0.1';
const PORTS = { app: 5190, auth: 9390, firestore: 8390, hub: 4490, logging: 4590, websocket: 9490 };
const PROJECT = 'demo-grimorio'; // El prefijo «demo-» hace que las herramientas de Firebase no usen ningún proyecto real.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const frontend = join(root, 'frontend');
const url = `http://${HOST}:${PORTS.app}`;

const work = mkdtempSync(join(tmpdir(), 'grimorio-prueba-'));
let emulators, server, closing = false;
async function stop(code = 0) {
  if (closing) return;
  closing = true;
  console.log('\nCerrando…');
  await server?.close().catch(() => {});
  if (emulators && emulators.exitCode === null) {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(emulators.pid), '/T', '/F'], { stdio: 'ignore' });
    else { emulators.kill('SIGINT'); await new Promise((done) => { emulators.once('exit', done); setTimeout(done, 8000); }); }
  }
  try { rmSync(work, { recursive: true, force: true }); } catch {}
  process.exit(code);
}
const fail = (text) => { console.error(`\n${text}`); return stop(1); };
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(signal, () => stop());

const isFree = (port) => new Promise((done) => {
  const test = probe().once('error', () => done(false)).once('listening', () => test.close(() => done(true)));
  test.listen(port, HOST);
});
/** Java y el emulador pueden estar en `.tools` de esta carpeta o de la copia principal del repositorio. */
function toolFolders() {
  const folders = [join(root, '.tools')];
  try { folders.push(join(dirname(resolve(root, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim())), '.tools')); } catch {}
  return folders;
}
function environment() {
  const env = { ...process.env, FIREBASE_CLI_DISABLE_UPDATE_CHECK: '1' };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') || 'PATH';
  const exe = process.platform === 'win32' ? 'java.exe' : 'java';
  const homes = [env.JAVA_HOME, ...toolFolders().flatMap((folder) => {
    const java = join(folder, 'java');
    return existsSync(java) ? readdirSync(java).map((name) => join(java, name)) : [];
  })].filter((home) => home && existsSync(join(home, 'bin', exe)));
  if (homes.length) env[pathKey] = `${join(homes[0], 'bin')}${delimiter}${env[pathKey]}`;
  if (spawnSync(exe, ['-version'], { env, stdio: 'ignore' }).status !== 0) throw new Error('Falta Java 21: instalalo o poné su carpeta en JAVA_HOME.');
  const jars = toolFolders().map((folder) => join(folder, 'emulators')).find((folder) => existsSync(folder));
  if (jars && !env.FIREBASE_EMULATORS_PATH) env.FIREBASE_EMULATORS_PATH = jars;
  return env;
}

/** Lo que ve la aplicación en lugar de `$lib/firebase`. Cada pestaña guarda su propia sesión: así entran dos personas a la vez. */
const firebaseModule = `
import { initializeApp } from 'firebase/app';
import { browserPopupRedirectResolver, browserSessionPersistence, connectAuthEmulator, getAuth, GoogleAuthProvider, initializeAuth, signInWithCredential } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
export const app = initializeApp({ apiKey: 'demo', projectId: '${PROJECT}', authDomain: 'localhost', appId: 'demo' });
const inBrowser = typeof window !== 'undefined';
export const auth = inBrowser ? initializeAuth(app, { persistence: browserSessionPersistence, popupRedirectResolver: browserPopupRedirectResolver }) : getAuth(app);
export const db = getFirestore(app);
connectAuthEmulator(auth, 'http://${HOST}:${PORTS.auth}', { disableWarnings: true });
connectFirestoreEmulator(db, '${HOST}', ${PORTS.firestore});
export const googleProvider = new GoogleAuthProvider();
export const enterAs = (sub, name) => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub, email: sub + '@example.com', email_verified: true, name })));
if (inBrowser) {
  const people = { dm: 'Marina', lyra: 'Tomás', bruna: 'Ana' };
  const enter = async (who) => { await enterAs(who, people[who]); location.assign('/dashboard'); };
  const bar = Object.assign(document.createElement('div'), { id: 'prueba-local' });
  bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;justify-content:center;padding:4px 8px;background:#14532d;color:#fff;font:14px/1.4 sans-serif';
  bar.append('Prueba local, datos de ejemplo. Entrar como:');
  for (const [who, text] of [['dm', 'Marina (DM)'], ['lyra', 'Tomás (Lyra)'], ['bruna', 'Ana (Bruna)']]) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
    button.style.cssText = 'padding:2px 8px;border:1px solid #fff;border-radius:6px;background:transparent;color:#fff';
    button.onclick = () => enter(who);
    bar.append(button);
  }
  document.body.prepend(bar);
}
`;

async function start() {
  for (const [name, port] of Object.entries(PORTS)) if (!(await isFree(port))) return fail(`El puerto ${port} (${name}) está ocupado. ¿Quedó otra prueba abierta? Cerrala y volvé a intentar.`);
  if (!existsSync(join(root, 'node_modules')) || !existsSync(join(frontend, 'node_modules'))) return fail('Faltan las dependencias: corré «pnpm install --frozen-lockfile» en la raíz.');

  console.log('Abriendo los emuladores…');
  copyFileSync(join(root, 'firestore.rules'), join(work, 'firestore.rules'));
  writeFileSync(join(work, 'firebase.json'), JSON.stringify({ firestore: { rules: 'firestore.rules' }, emulators: {
    auth: { host: HOST, port: PORTS.auth }, firestore: { host: HOST, port: PORTS.firestore, websocketPort: PORTS.websocket },
    hub: { host: HOST, port: PORTS.hub }, logging: { host: HOST, port: PORTS.logging }, ui: { enabled: false }, singleProjectMode: true } }));
  let log = '';
  emulators = spawn(process.execPath, [join(root, 'node_modules/firebase-tools/lib/bin/firebase.js'), 'emulators:start', '--project', PROJECT, '--only', 'auth,firestore', '--config', join(work, 'firebase.json')],
    { cwd: work, env: environment(), stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((done, reject) => {
    const timer = setTimeout(() => reject(new Error(`Los emuladores no arrancaron en 90 segundos.\n${log}`)), 90_000);
    const read = (text) => { log = (log + text).slice(-6000); if (/All emulators ready/.test(log)) { clearTimeout(timer); done(); } };
    emulators.stdout.on('data', read);
    emulators.stderr.on('data', read);
    emulators.once('exit', () => { clearTimeout(timer); if (!closing) reject(new Error(`Los emuladores se cerraron.\n${log}`)); });
  });
  emulators.once('exit', () => { if (!closing) fail('Los emuladores se cerraron.'); });

  console.log('Preparando la aplicación…');
  process.chdir(frontend); // SvelteKit busca su configuración en la carpeta actual.
  const load = (name) => import(pathToFileURL(join(frontend, 'node_modules', name)).href);
  const { createServer } = await load('vite/dist/node/index.js');
  const { sveltekit } = await load('@sveltejs/kit/src/exports/vite/index.js');
  const isFirebase = (id) => /\/src\/lib\/firebase\.ts$/.test(id.split('?')[0].replaceAll('\\', '/'));
  server = await createServer({
    root: frontend, configFile: false, logLevel: 'error', cacheDir: 'node_modules/.vite-demo',
    server: { host: HOST, port: PORTS.app, strictPort: true, watch: null, hmr: false },
    plugins: [{ name: 'prueba-local', enforce: 'pre', load: (id) => (isFirebase(id) ? firebaseModule : undefined) }, await sveltekit()]
  });

  console.log('Cargando los datos de ejemplo…');
  // Fuera del navegador no hay sitio al que pedirle el catálogo: se lee de la carpeta.
  const online = globalThis.fetch;
  globalThis.fetch = async (path, options) => (typeof path === 'string' && path.startsWith('/catalog/') ? new Response(readFileSync(join(frontend, 'static', path))) : online(path, options));
  const { seed } = await server.ssrLoadModule(join(root, 'scripts/demo/seed.ts'));
  globalThis.exampleMap = new Uint8Array(readFileSync(join(root, 'scripts/demo/mapa-ejemplo.webp')));
  await seed();
  globalThis.fetch = online;

  await server.listen();
  console.log(`\nLista: ${url}\nArriba de la página, en la barra verde, elegí con quién entrar. Para cerrar: Ctrl+C. Al cerrar se borra todo lo cargado.`);
  if (!process.argv.includes('--no-open')) {
    const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
    spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  }
}
start().catch((cause) => fail(cause?.stack || String(cause)));
