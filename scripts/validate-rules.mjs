#!/usr/bin/env node
/**
 * Compila firestore.rules y storage.rules contra los emuladores.
 *
 * Arrancar el emulador NO valida las reglas: se puede levantar con un archivo
 * roto y no enterarse hasta el despliegue. Estos endpoints si las compilan y
 * devuelven los errores con linea y columna.
 *
 * Uso:
 *   firebase emulators:exec --only firestore,storage "node scripts/validate-rules.mjs"
 */

import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const projectId = process.env.GCLOUD_PROJECT ?? process.env.FIREBASE_PROJECT_ID ?? 'inmasys-1806d';

const targets = [
  {
    label: 'firestore.rules',
    file: resolve(root, 'firestore.rules'),
    url: `http://127.0.0.1:8080/emulator/v1/projects/${projectId}:securityRules`,
    name: '/firestore.rules',
  },
  {
    label: 'storage.rules',
    file: resolve(root, 'storage.rules'),
    url: `http://127.0.0.1:9199/internal/setRules`,
    name: '/storage.rules',
  },
];

let failed = false;

for (const target of targets) {
  const content = await readFile(target.file, 'utf8');

  let response;
  try {
    response = await fetch(target.url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rules: { files: [{ name: target.name, content }] } }),
    });
  } catch (error) {
    console.error(`[${target.label}] no se pudo contactar al emulador: ${error.message}`);
    failed = true;
    continue;
  }

  const body = await response.text();

  // El emulador responde 200 con una lista de `issues` que mezcla errores de
  // sintaxis con avisos (una funcion sin usar, por ejemplo). Solo los de
  // severidad ERROR impiden desplegar: tratar los avisos como fallo convertiria
  // este comando en ruido que se acaba ignorando.
  let issues = [];
  try {
    const parsed = JSON.parse(body);
    issues = parsed?.error?.issues ?? parsed?.issues ?? [];
  } catch {
    issues = [];
  }

  const errors = issues.filter((issue) => issue.severity !== 'WARNING');
  const warnings = issues.filter((issue) => issue.severity === 'WARNING');

  const describe = (issue) =>
    `  L${issue.sourcePosition?.line ?? '?'}:${issue.sourcePosition?.column ?? '?'} ${issue.description}`;

  if (!response.ok && errors.length === 0 && issues.length === 0) {
    console.error(`[${target.label}] NO COMPILA (HTTP ${response.status})`);
    console.error(body.slice(0, 2000));
    failed = true;
    continue;
  }

  if (errors.length > 0) {
    console.error(`[${target.label}] NO COMPILA`);
    errors.forEach((issue) => console.error(describe(issue)));
    failed = true;
  } else {
    console.log(`[${target.label}] compila correctamente`);
  }

  warnings.forEach((issue) => console.warn(`[${target.label}] aviso:${describe(issue).slice(1)}`));
}

process.exit(failed ? 1 : 0);
