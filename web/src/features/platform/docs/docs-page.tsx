import { useMemo, useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router-dom';
import {
  BookText,
  FileText,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Pin,
  Plus,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/surface';
import { Markdown } from '@/components/ui/markdown';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, LoadingBlock } from '@/components/ui/feedback';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import { toast } from '@/lib/toast';
import { errorMessage } from '@/lib/errors';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { SYSTEM_DOCS, findSystemDoc } from './system-docs';
import { NoteDialog } from './note-dialog';
import { useDeleteNote, useNotes, type NoteDoc } from './notes-api';

/** Las notas comparten el parametro de ruta con los articulos del sistema. */
const NOTE_PREFIX = 'nota-';
const noteSlug = (id: string) => `${NOTE_PREFIX}${id}`;
const noteIdFromSlug = (slug: string) => slug.slice(NOTE_PREFIX.length);

/**
 * Documentación de la consola de plataforma.
 *
 * Dos fuentes en un mismo índice: los artículos del sistema, que viven en el
 * repo y se versionan con el código, y las notas propias, guardadas en
 * Firestore y editables desde aquí. La distinción se mantiene visible porque
 * significan cosas distintas: unos describen cómo funciona el producto, las
 * otras son memoria de trabajo.
 */
export default function DocsPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const { data: notes, isLoading } = useNotes();
  const deleteNote = useDeleteNote();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<NoteDoc | null>(null);
  const [removing, setRemoving] = useState<NoteDoc | null>(null);

  const activeSlug = slug ?? SYSTEM_DOCS[0]?.slug ?? '';
  const isNote = activeSlug.startsWith(NOTE_PREFIX);

  const activeNote = useMemo(() => {
    if (!isNote) return null;
    const id = noteIdFromSlug(activeSlug);
    return notes?.find((note) => note.id === id) ?? null;
  }, [isNote, activeSlug, notes]);

  const activeDoc = isNote ? undefined : findSystemDoc(activeSlug);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!removing) return;
    try {
      await deleteNote.mutateAsync(removing.id);
      toast.success('Nota eliminada');
      if (activeSlug === noteSlug(removing.id)) navigate('/plataforma/documentacion');
      setRemoving(null);
    } catch (error) {
      toast.error('No se pudo eliminar', { description: errorMessage(error) });
    }
  };

  return (
    <>
      <PageHeader
        title="Documentación"
        description="Cómo funciona la plataforma, y lo que no conviene olvidar."
        actions={
          <Button variant="primary" icon={<Plus />} onClick={openNew}>
            Nueva nota
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[236px_minmax(0,1fr)] lg:items-start">
        {/* Índice */}
        <nav className="lg:sticky lg:top-6">
          <IndexGroup icon={<BookText />} title="Del sistema">
            {SYSTEM_DOCS.map((doc) => (
              <IndexLink key={doc.slug} to={doc.slug} active={activeSlug === doc.slug}>
                {doc.title}
              </IndexLink>
            ))}
          </IndexGroup>

          <IndexGroup icon={<NotebookPen />} title="Mis notas" className="mt-5">
            {isLoading ? (
              <p className="px-2.5 py-1.5 text-xs text-ink-faint">Cargando…</p>
            ) : !notes?.length ? (
              <p className="px-2.5 py-1.5 text-xs leading-relaxed text-ink-faint">
                Sin notas todavía.
              </p>
            ) : (
              notes.map((note) => (
                <IndexLink
                  key={note.id}
                  to={noteSlug(note.id)}
                  active={activeSlug === noteSlug(note.id)}
                  pinned={note.pinned}
                >
                  {note.title}
                </IndexLink>
              ))
            )}
          </IndexGroup>
        </nav>

        {/* Contenido */}
        <Panel className="min-h-[420px]">
          {activeDoc ? (
            <article className="px-6 py-6 sm:px-8 sm:py-7">
              <Markdown>{activeDoc.body}</Markdown>
            </article>
          ) : isNote && isLoading ? (
            <LoadingBlock />
          ) : activeNote ? (
            <article>
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-6 py-4 sm:px-8">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {activeNote.pinned ? (
                      <Pin className="size-3.5 shrink-0 text-brand" aria-label="Fijada" />
                    ) : null}
                    <h2 className="truncate text-[15px] font-semibold text-ink">
                      {activeNote.title}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    Actualizada {formatRelative(activeNote.updatedAt)}
                  </p>
                </div>

                <Dropdown>
                  <DropdownTrigger asChild>
                    <Button variant="ghost" size="iconSm" aria-label="Acciones de la nota">
                      <MoreHorizontal />
                    </Button>
                  </DropdownTrigger>
                  <DropdownContent>
                    <DropdownItem
                      onSelect={() => {
                        setEditing(activeNote);
                        setDialogOpen(true);
                      }}
                    >
                      <Pencil />
                      Editar
                    </DropdownItem>
                    <DropdownSeparator />
                    <DropdownItem danger onSelect={() => setRemoving(activeNote)}>
                      <Trash2 />
                      Eliminar
                    </DropdownItem>
                  </DropdownContent>
                </Dropdown>
              </header>

              <div className="px-6 py-6 sm:px-8">
                {activeNote.body?.trim() ? (
                  <Markdown>{activeNote.body}</Markdown>
                ) : (
                  <p className="text-[13px] text-ink-muted">Esta nota está vacía.</p>
                )}
              </div>
            </article>
          ) : (
            <EmptyState
              icon={<FileText />}
              title="Ese artículo no existe"
              description="Elige uno del índice o crea una nota nueva."
              action={
                <Button variant="secondary" size="sm" icon={<Plus />} onClick={openNew}>
                  Nueva nota
                </Button>
              }
            />
          )}
        </Panel>
      </div>

      <NoteDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        note={editing}
        onSaved={(id) => navigate(`/plataforma/documentacion/${noteSlug(id)}`)}
      />

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        tone="danger"
        title="Eliminar nota"
        description={
          <>
            Se borrará <span className="font-medium text-ink">{removing?.title}</span> de forma
            permanente.
          </>
        }
        confirmLabel="Eliminar"
        loading={deleteNote.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}

function IndexGroup({
  icon,
  title,
  className,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <p className="mb-1.5 flex items-center gap-1.5 px-2.5 text-[11px] font-medium tracking-wide text-ink-faint uppercase [&_svg]:size-3.5">
        {icon}
        {title}
      </p>
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </div>
  );
}

function IndexLink({
  to,
  active,
  pinned,
  children,
}: {
  to: string;
  active: boolean;
  pinned?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li>
      <NavLink
        to={`/plataforma/documentacion/${to}`}
        className={cn(
          'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
          active
            ? 'bg-brand-soft font-medium text-brand'
            : 'text-ink-soft hover:bg-subtle hover:text-ink',
        )}
      >
        {pinned ? <Pin className="size-3 shrink-0 text-ink-faint" aria-hidden /> : null}
        <span className="truncate">{children}</span>
      </NavLink>
    </li>
  );
}
