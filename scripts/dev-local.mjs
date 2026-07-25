#!/usr/bin/env node
/**
 * Entorno de desarrollo completo con un solo comando.
 *
 *   npm run dev:local               datos en memoria, se borran al salir
 *   npm run dev:local -- --persist  datos guardados en ./emulator-data
 *   npm run dev:local -- --no-open  no abre el navegador
 *
 * Levanta emuladores (Auth, Firestore, Functions), siembra un super admin,
 * arranca Vite apuntando a los emuladores y abre el navegador. Ctrl+C cierra
 * todo de una vez.
 *
 * El script se reinvoca a si mismo: la primera pasada construye los argumentos
 * y delega en `firebase emulators:exec`, que es quien sabe apagar los
 * emuladores y exportar los datos incluso en Windows, donde matar un arbol de
 * procesos a mano no es fiable. La segunda pasada (INMASYS_INNER) es la que
 * siembra y levanta Vite.
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID ?? 'inmasys-1806d';
const DATA_DIR = resolve(root, 'emulator-data');
const flags = process.argv.slice(2).filter((arg) => arg.startsWith('--'));
const persist = flags.includes('--persist');
const openBrowser = !flags.includes('--no-open');

/** Ejecuta un comando heredando la consola y resuelve con su codigo de salida. */
function run(command, args, options = {}) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(command, args, {
      cwd: root,
      stdio: 'inherit',
      shell: true,
      ...options,
    });
    child.on('error', rejectRun);
    child.on('exit', (code) => resolveRun(code ?? 0));
  });
}

// ---------------------------------------------------------------- pasada 1
if (!process.env.INMASYS_INNER) {
  const args = [
    'emulators:exec',
    '--only',
    'auth,firestore,functions',
    '--project',
    PROJECT_ID,
    '--ui',
  ];

  if (persist) {
    // --import falla si la carpeta no tiene metadatos: solo se pasa si ya hubo
    // una sesion anterior.
    if (existsSync(resolve(DATA_DIR, 'firebase-export-metadata.json'))) {
      args.push('--import', DATA_DIR);
    } else {
      console.log('\n[dev:local] Primera sesion persistente: se empieza con datos vacios.');
    }
    args.push('--export-on-exit', DATA_DIR);
  }

  // Va entre comillas porque se lanza con shell: sin ellas, el shell partiria
  // el comando y `firebase` interpretaria las banderas como suyas.
  args.push(`"${['node scripts/dev-local.mjs', ...flags].join(' ')}"`);

  const code = await run('firebase', args, {
    env: { ...process.env, INMASYS_INNER: '1' },
  });
  process.exit(code);
}

// ---------------------------------------------------------------- pasada 2
// Aqui ya hay emuladores escuchando: `emulators:exec` inyecta las variables
// FIRESTORE_EMULATOR_HOST y FIREBASE_AUTH_EMULATOR_HOST en este proceso.

console.log('\n[dev:local] Sembrando super admin...');
const seedCode = await run('node', ['scripts/seed-emulator.mjs']);
if (seedCode !== 0) {
  console.error('[dev:local] Fallo la siembra. Se aborta.');
  process.exit(seedCode);
}

console.log('[dev:local] Arrancando Vite contra los emuladores...\n');
console.log('  App          http://localhost:5173');
console.log('  Emuladores   http://localhost:4000');
console.log('  Acceso       admin@inmasys.test / Emulador123!');
console.log(persist ? '  Datos        se guardan en ./emulator-data\n' : '  Datos        en memoria, se borran al salir\n');

const viteArgs = ['run', 'dev'];
if (openBrowser) viteArgs.push('--', '--open');

const vite = spawn('npm', viteArgs, {
  cwd: resolve(root, 'web'),
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, VITE_USE_EMULATORS: 'true' },
});

// Ctrl+C: se cierra Vite y se deja que emulators:exec haga su apagado ordenado
// (incluido el export de datos si se pidio --persist).
const stop = () => vite.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

vite.on('exit', (code) => {
  console.log('\n[dev:local] Vite cerrado. Apagando emuladores...');
  process.exit(code ?? 0);
});
