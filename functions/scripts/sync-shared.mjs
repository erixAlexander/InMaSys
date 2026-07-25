/**
 * Copia /shared dentro de functions/src/shared antes de compilar.
 *
 * Motivo: `firebase deploy` sube unicamente la carpeta functions/, asi que un
 * import relativo hacia ../../shared se rompe en produccion. Sincronizar la
 * fuente evita monorepos, workspaces y sorpresas en el despliegue.
 * La copia esta en .gitignore: la fuente de verdad siempre es /shared.
 */
import { cp, rm, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, '../../shared');
const target = resolve(here, '../src/shared');

if (!existsSync(source)) {
  console.error(`[sync-shared] No se encontro el modelo compartido en ${source}`);
  process.exit(1);
}

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true });

const files = await readdir(target);
console.log(`[sync-shared] ${files.length} archivos copiados a functions/src/shared`);
