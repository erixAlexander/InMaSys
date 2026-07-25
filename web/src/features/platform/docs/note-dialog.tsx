import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { SwitchRow } from '@/components/ui/switch';
import { toast } from '@/lib/toast';
import { errorMessage } from '@/lib/errors';
import { NOTE_BODY_MAX, NOTE_TITLE_MAX } from '@shared/platform';
import { useCreateNote, useUpdateNote, type NoteDoc } from './notes-api';

const schema = z.object({
  title: z.string().trim().min(1, 'Escribe un título').max(NOTE_TITLE_MAX),
  body: z.string().max(NOTE_BODY_MAX, 'La nota es demasiado larga'),
  pinned: z.boolean(),
});
type Values = z.infer<typeof schema>;

const EMPTY: Values = { title: '', body: '', pinned: false };

export function NoteDialog({
  open,
  onOpenChange,
  note,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Sin nota = crear. Con nota = editar. */
  note?: NoteDoc | null;
  onSaved?: (id: string) => void;
}) {
  const createNote = useCreateNote();
  const updateNote = useUpdateNote();

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: EMPTY });

  useEffect(() => {
    if (!open) return;
    reset(
      note
        ? { title: note.title, body: note.body ?? '', pinned: note.pinned ?? false }
        : EMPTY,
    );
  }, [open, note, reset]);

  const pinned: boolean = watch('pinned');

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (note) {
        await updateNote.mutateAsync({ id: note.id, ...values });
        toast.success('Nota guardada');
        onSaved?.(note.id);
      } else {
        const id = await createNote.mutateAsync(values);
        toast.success('Nota creada');
        onSaved?.(id);
      }
      onOpenChange(false);
    } catch (error) {
      toast.error('No se pudo guardar', { description: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={note ? 'Editar nota' : 'Nueva nota'}
        description="Se admite markdown: encabezados, listas, tablas y bloques de código."
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button variant="primary" size="sm" loading={isSubmitting} onClick={() => void onSubmit()}>
              Guardar
            </Button>
          </>
        }
      >
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <Field label="Título" error={errors.title?.message} required>
            {({ id, invalid }) => (
              <Input
                id={id}
                autoFocus
                placeholder="Credenciales del emulador"
                invalid={invalid}
                {...register('title')}
              />
            )}
          </Field>

          <Field label="Contenido" error={errors.body?.message}>
            {({ id, invalid }) => (
              <Textarea
                id={id}
                rows={16}
                className="font-mono text-[12px]"
                placeholder={'## Sección\n\n- Un punto\n- Otro punto\n\n`comando --flag`'}
                invalid={invalid}
                {...register('body')}
              />
            )}
          </Field>

          <SwitchRow
            label="Fijar arriba"
            description="Las notas fijadas aparecen primero en el índice."
            checked={pinned}
            onCheckedChange={(value) => setValue('pinned', value, { shouldDirty: true })}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
