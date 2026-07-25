/**
 * Notas internas del equipo de plataforma.
 *
 * Colección aparte de /platform a proposito: /platform guarda catalogos que
 * cualquier usuario autenticado puede leer, y estas notas son solo para el
 * super admin. Mezclarlas obligaria a reglas mas fragiles.
 */

export interface PlatformNote<TDate = unknown> {
  id: string;
  title: string;
  /** Cuerpo en markdown. */
  body: string;
  /** Las fijadas aparecen primero en el indice. */
  pinned: boolean;
  createdAt: TDate;
  updatedAt: TDate;
  createdBy: string;
}

export const NOTE_TITLE_MAX = 160;
export const NOTE_BODY_MAX = 20_000;
