#!/usr/bin/env node
/**
 * Cierra emuladores que hayan quedado colgados.
 *
 * Un Ctrl+C normal los apaga solo. Esto es para cuando la terminal se cierra de
 * golpe, el equipo se suspende o se mata el proceso sin darle tiempo: en esos
 * casos el emulador de Firestore, que es un proceso Java aparte, puede
 * sobrevivir y dejar el puerto 8080 ocupado. El sintoma es:
 *
 *   Error: Could not start Firestore Emulator, port taken.
 *
 * Solo mata procesos cuya linea de comando menciona firebase o emulator: nunca
 * toca algo ajeno que este usando el mismo puerto.
 */

import { execFileSync } from 'node:child_process';

// Incluye el 5173 de Vite: un servidor de desarrollo colgado provoca el mismo
// tipo de confusion que un emulador colgado.
const PORTS = [4000, 4400, 4500, 5001, 5173, 8080, 9099, 9150, 9199];
const OURS = /firebase|emulator|vite/i;
const isWindows = process.platform === 'win32';

/**
 * PIDs escuchando en un puerto.
 *
 * En Windows se usa Get-NetTCPConnection y no `netstat -p TCP`: ese filtro solo
 * mira IPv4, y Vite escucha en `::1`. El resultado era un servidor colgado que
 * el script juraba que no existia.
 */
function listeners(port) {
  try {
    if (isWindows) {
      const out = execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          `(Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue).OwningProcess`,
        ],
        { encoding: 'utf8' },
      );
      return [...new Set(out.split(/\r?\n/).map((s) => s.trim()).filter((s) => s && s !== '0'))];
    }
    const out = execFileSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' });
    return [...new Set(out.split('\n').filter(Boolean))];
  } catch {
    return [];
  }
}

/** Linea de comando de un PID, para no matar nada que no sea nuestro. */
function commandLine(pid) {
  try {
    if (isWindows) {
      const out = execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`,
        ],
        { encoding: 'utf8' },
      );
      return out.trim();
    }
    return execFileSync('ps', ['-p', pid, '-o', 'command='], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

let killed = 0;
let skipped = 0;

for (const port of PORTS) {
  for (const pid of listeners(port)) {
    const cmd = commandLine(pid);
    if (!OURS.test(cmd)) {
      console.log(`puerto ${port}: ocupado por algo ajeno (PID ${pid}), no se toca`);
      skipped += 1;
      continue;
    }
    try {
      if (isWindows) execFileSync('taskkill', ['/PID', pid, '/T', '/F'], { stdio: 'ignore' });
      else process.kill(Number(pid), 'SIGKILL');
      console.log(`puerto ${port}: cerrado PID ${pid}`);
      killed += 1;
    } catch {
      console.log(`puerto ${port}: no se pudo cerrar PID ${pid}`);
    }
  }
}

if (killed === 0 && skipped === 0) console.log('No habia emuladores colgados.');
else console.log(`\n${killed} proceso(s) cerrado(s).`);
