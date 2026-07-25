import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useSession } from '@/features/auth/use-session';
import { paths } from '@shared/paths';
import type { PlatformNote } from '@shared/platform';

export type NoteDoc = PlatformNote<Timestamp>;

const NOTES_KEY = ['platformNotes'] as const;

/**
 * Las notas se escriben directo a Firestore, sin Cloud Function.
 *
 * No cambian permisos ni estructura de cuentas, y las reglas ya limitan la
 * coleccion al super admin y validan el contenido. Meter una function en medio
 * solo anadiria latencia y una invocacion facturable por cada guardado.
 */
async function fetchNotes(): Promise<NoteDoc[]> {
  const snapshot = await getDocs(
    query(collection(db, paths.platformNotes()), orderBy('updatedAt', 'desc')),
  );
  const notes = snapshot.docs.map((document) => ({
    ...(document.data() as NoteDoc),
    id: document.id,
  }));
  // Las fijadas arriba, conservando el orden por fecha dentro de cada grupo.
  return notes.sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false));
}

export function useNotes() {
  const { isSuperAdmin } = useSession();
  return useQuery({ queryKey: NOTES_KEY, queryFn: fetchNotes, enabled: isSuperAdmin });
}

export function useCreateNote() {
  const client = useQueryClient();
  const { user } = useSession();

  return useMutation({
    mutationFn: async (input: { title: string; body: string; pinned: boolean }) => {
      const created = await addDoc(collection(db, paths.platformNotes()), {
        ...input,
        createdBy: user?.uid ?? '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return created.id;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: NOTES_KEY }),
  });
}

export function useUpdateNote() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (input: { id: string; title: string; body: string; pinned: boolean }) => {
      const { id, ...rest } = input;
      await updateDoc(doc(db, paths.platformNote(id)), {
        ...rest,
        updatedAt: serverTimestamp(),
      });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: NOTES_KEY }),
  });
}

export function useDeleteNote() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await deleteDoc(doc(db, paths.platformNote(id)));
    },
    onSuccess: () => client.invalidateQueries({ queryKey: NOTES_KEY }),
  });
}
