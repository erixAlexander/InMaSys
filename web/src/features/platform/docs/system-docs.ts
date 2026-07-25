/**
 * Documentación del sistema.
 *
 * Vive en archivos markdown dentro del repo, no en Firestore: así queda
 * versionada junto al código que describe, no cuesta lecturas y no se puede
 * desincronizar de la versión desplegada.
 *
 * Para añadir un artículo: crea el .md en `web/src/content/docs/` y súmalo a
 * la lista de abajo.
 */

import superAdmin from '@/content/docs/super-admin.md?raw';
import clientes from '@/content/docs/clientes.md?raw';
import roles from '@/content/docs/roles.md?raw';
import entornoLocal from '@/content/docs/entorno-local.md?raw';
import despliegue from '@/content/docs/despliegue.md?raw';
import roadmap from '@/content/docs/roadmap.md?raw';

export interface SystemDoc {
  slug: string;
  title: string;
  summary: string;
  body: string;
}

export const SYSTEM_DOCS: SystemDoc[] = [
  {
    slug: 'roadmap',
    title: 'Plan del producto',
    summary: 'Decisiones cerradas, fases y límites conocidos.',
    body: roadmap,
  },
  {
    slug: 'super-admin',
    title: 'Super administrador',
    summary: 'Qué lo define, cómo se crea uno nuevo y cómo mantenerlo cerrado.',
    body: superAdmin,
  },
  {
    slug: 'clientes',
    title: 'Clientes y cuentas',
    summary: 'Alta, suspensión, borrado y enlaces de contraseña.',
    body: clientes,
  },
  {
    slug: 'roles',
    title: 'Roles y permisos',
    summary: 'Los cuatro roles, dónde viven y qué candados aplica el servidor.',
    body: roles,
  },
  {
    slug: 'entorno-local',
    title: 'Entorno local',
    summary: 'Emuladores, comandos y cómo no confundir local con producción.',
    body: entornoLocal,
  },
  {
    slug: 'despliegue',
    title: 'Despliegue y costes',
    summary: 'Cómo publicar, qué abarata la factura y qué queda pendiente.',
    body: despliegue,
  },
];

export function findSystemDoc(slug: string | undefined): SystemDoc | undefined {
  return SYSTEM_DOCS.find((doc) => doc.slug === slug);
}
