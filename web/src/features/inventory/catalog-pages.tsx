import { useEffect, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Mail, MapPin, Pencil, Phone, Plus, Tags, Trash2, Truck, Warehouse } from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/surface';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { SwitchRow } from '@/components/ui/switch';
import {
  SelectContent,
  SelectItem,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableWrap, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { EmptyState, LoadingBlock, Notice } from '@/components/ui/feedback';
import { toast } from '@/lib/toast';
import { errorMessage } from '@/lib/errors';
import { LOCATION_TYPES, LOCATION_TYPE_LABEL, type LocationType } from '@shared/inventory';
import {
  useCategories,
  useCategoryMutations,
  useLocationMutations,
  useLocations,
  useSupplierMutations,
  useSuppliers,
  type CategoryDoc,
  type LocationDoc,
  type SupplierDoc,
} from './inventory-api';

// ============================================================== categorias

interface CategoryValues {
  name: string;
}

export function CategoriesPage() {
  const { data: categories, isLoading } = useCategories();
  const { save, remove } = useCategoryMutations();
  const [editing, setEditing] = useState<CategoryDoc | null>(null);
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState<CategoryDoc | null>(null);

  const form = useForm<CategoryValues>({ defaultValues: { name: '' } });

  useEffect(() => {
    if (open) form.reset({ name: editing?.name ?? '' });
  }, [open, editing, form]);

  const submit = form.handleSubmit(async (values) => {
    if (!values.name.trim()) return;
    try {
      await save.mutateAsync({
        id: editing?.id,
        data: { name: values.name.trim(), parentId: null, color: null, itemCount: 0 },
      });
      toast.success(editing ? 'Categoría actualizada' : 'Categoría creada');
      setOpen(false);
    } catch (error) {
      toast.error('No se pudo guardar', { description: errorMessage(error) });
    }
  });

  return (
    <>
      <PageHeader
        title="Categorías"
        description="Cómo se organiza tu catálogo."
        actions={
          <Button
            variant="primary"
            icon={<Plus />}
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            Nueva categoría
          </Button>
        }
      />

      <Panel>
        {isLoading ? (
          <LoadingBlock />
        ) : !categories?.length ? (
          <EmptyState
            icon={<Tags />}
            title="Sin categorías"
            description="Al importar desde CSV se crean solas a partir de la columna de categoría."
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Nombre</TH>
                  <TH className="w-24" />
                </tr>
              </THead>
              <TBody>
                {categories.map((category) => (
                  <TR key={category.id}>
                    <TD className="text-[13px] font-medium text-ink">{category.name}</TD>
                    <TD>
                      <RowActions
                        onEdit={() => {
                          setEditing(category);
                          setOpen(true);
                        }}
                        onRemove={() => setRemoving(category)}
                      />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={editing ? 'Editar categoría' : 'Nueva categoría'}
          size="sm"
          footer={
            <>
              <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={form.formState.isSubmitting}
                onClick={() => void submit()}
              >
                Guardar
              </Button>
            </>
          }
        >
          <Field label="Nombre" required>
            {({ id }) => (
              <Input id={id} autoFocus placeholder="Ferretería" {...form.register('name')} />
            )}
          </Field>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(next) => {
          if (!next) setRemoving(null);
        }}
        tone="danger"
        title="Eliminar categoría"
        description={
          <>
            Los artículos de <span className="font-medium text-ink">{removing?.name}</span> no se
            borran: quedan sin categoría.
          </>
        }
        confirmLabel="Eliminar"
        loading={remove.isPending}
        onConfirm={async () => {
          if (!removing) return;
          try {
            await remove.mutateAsync(removing.id);
            toast.success('Categoría eliminada');
            setRemoving(null);
          } catch (error) {
            toast.error('No se pudo eliminar', { description: errorMessage(error) });
          }
        }}
      />
    </>
  );
}

// ============================================================== almacenes

interface LocationValues {
  name: string;
  code: string;
  address: string;
  type: LocationType;
  isDefault: boolean;
  active: boolean;
}

const EMPTY_LOCATION: LocationValues = {
  name: '',
  code: '',
  address: '',
  type: 'warehouse',
  isDefault: false,
  active: true,
};

export function LocationsPage() {
  const { data: locations, isLoading } = useLocations();
  const { save, remove } = useLocationMutations();
  const [editing, setEditing] = useState<LocationDoc | null>(null);
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState<LocationDoc | null>(null);

  const form = useForm<LocationValues>({ defaultValues: EMPTY_LOCATION });

  useEffect(() => {
    if (!open) return;
    form.reset(
      editing
        ? {
            name: editing.name,
            code: editing.code,
            address: editing.address ?? '',
            type: editing.type ?? 'warehouse',
            isDefault: editing.isDefault ?? false,
            active: editing.active ?? true,
          }
        : EMPTY_LOCATION,
    );
  }, [open, editing, form]);

  const submit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({
        id: editing?.id,
        data: {
          name: values.name.trim(),
          code: values.code.trim().toUpperCase(),
          address: values.address.trim(),
          type: values.type,
          isDefault: values.isDefault,
          active: values.active,
        },
      });
      toast.success(editing ? 'Almacén actualizado' : 'Almacén creado');
      setOpen(false);
    } catch (error) {
      toast.error('No se pudo guardar', { description: errorMessage(error) });
    }
  });

  return (
    <>
      <PageHeader
        title="Almacenes"
        description="Dónde guardas la mercancía. Cada existencia pertenece a uno."
        actions={
          <Button
            variant="primary"
            icon={<Plus />}
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            Nuevo almacén
          </Button>
        }
      />

      <Panel>
        {isLoading ? (
          <LoadingBlock />
        ) : !locations?.length ? (
          <EmptyState icon={<Warehouse />} title="Sin almacenes" />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Nombre</TH>
                  <TH>Código</TH>
                  <TH>Tipo</TH>
                  <TH>Estado</TH>
                  <TH className="w-24" />
                </tr>
              </THead>
              <TBody>
                {locations.map((location) => (
                  <TR key={location.id}>
                    <TD>
                      <span className="flex items-center gap-2">
                        <span className="text-[13px] font-medium text-ink">{location.name}</span>
                        {location.isDefault ? <Badge tone="brand">Por defecto</Badge> : null}
                      </span>
                      {location.address ? (
                        <span className="mt-0.5 block text-[11px] text-ink-muted">
                          {location.address}
                        </span>
                      ) : null}
                    </TD>
                    <TD className="font-mono text-[12px] text-ink-soft">{location.code}</TD>
                    <TD className="text-[13px] text-ink-soft">
                      {LOCATION_TYPE_LABEL[location.type ?? 'warehouse']}
                    </TD>
                    <TD>
                      <Badge tone={location.active ? 'positive' : 'neutral'} dot>
                        {location.active ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </TD>
                    <TD>
                      <RowActions
                        onEdit={() => {
                          setEditing(location);
                          setOpen(true);
                        }}
                        onRemove={location.active ? undefined : () => setRemoving(location)}
                        removeHint="Desactívalo antes de eliminarlo"
                      />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={editing ? 'Editar almacén' : 'Nuevo almacén'}
          footer={
            <>
              <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={form.formState.isSubmitting}
                onClick={() => void submit()}
              >
                Guardar
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre" required>
                {({ id }) => (
                  <Input id={id} autoFocus placeholder="Bodega centro" {...form.register('name')} />
                )}
              </Field>
              <Field label="Código" hint="Se usa al importar existencias." required>
                {({ id }) => (
                  <Input
                    id={id}
                    placeholder="CENTRO"
                    className="font-mono text-[13px] uppercase"
                    {...form.register('code')}
                  />
                )}
              </Field>
            </div>

            <Field label="Tipo">
              {({ id }) => (
                <SelectRoot
                  value={form.watch('type')}
                  onValueChange={(value) => form.setValue('type', value as LocationType)}
                >
                  <SelectTrigger id={id}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LOCATION_TYPES.map((type) => (
                      <SelectItem
                        key={type}
                        value={type}
                        description={
                          type === 'transit'
                            ? 'Ubicación virtual para mercancía en traslado'
                            : undefined
                        }
                      >
                        {LOCATION_TYPE_LABEL[type]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </SelectRoot>
              )}
            </Field>

            <Field label="Dirección">
              {({ id }) => (
                <Input id={id} prefix={<MapPin />} {...form.register('address')} />
              )}
            </Field>

            <SwitchRow
              label="Almacén por defecto"
              description="Se propone al capturar movimientos y al importar existencias."
              checked={form.watch('isDefault')}
              onCheckedChange={(value) => form.setValue('isDefault', value)}
            />
            <SwitchRow
              label="Activo"
              description="Los inactivos no aparecen al capturar movimientos."
              checked={form.watch('active')}
              onCheckedChange={(value) => form.setValue('active', value)}
            />
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(next) => {
          if (!next) setRemoving(null);
        }}
        tone="danger"
        title="Eliminar almacén"
        description={
          <>
            Se eliminará <span className="font-medium text-ink">{removing?.name}</span>. Si tenía
            existencias registradas, esos movimientos seguirán en el kardex.
          </>
        }
        confirmLabel="Eliminar"
        loading={remove.isPending}
        onConfirm={async () => {
          if (!removing) return;
          try {
            await remove.mutateAsync(removing.id);
            toast.success('Almacén eliminado');
            setRemoving(null);
          } catch (error) {
            toast.error('No se pudo eliminar', { description: errorMessage(error) });
          }
        }}
      />
    </>
  );
}

// ============================================================== proveedores

interface SupplierValues {
  name: string;
  contactName: string;
  email: string;
  phone: string;
  taxId: string;
  address: string;
  notes: string;
  active: boolean;
}

const EMPTY_SUPPLIER: SupplierValues = {
  name: '',
  contactName: '',
  email: '',
  phone: '',
  taxId: '',
  address: '',
  notes: '',
  active: true,
};

export function SuppliersPage() {
  const { data: suppliers, isLoading } = useSuppliers();
  const { save, remove } = useSupplierMutations();
  const [editing, setEditing] = useState<SupplierDoc | null>(null);
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState<SupplierDoc | null>(null);

  const form = useForm<SupplierValues>({ defaultValues: EMPTY_SUPPLIER });

  useEffect(() => {
    if (!open) return;
    form.reset(
      editing
        ? {
            name: editing.name,
            contactName: editing.contactName ?? '',
            email: editing.email ?? '',
            phone: editing.phone ?? '',
            taxId: editing.taxId ?? '',
            address: editing.address ?? '',
            notes: editing.notes ?? '',
            active: editing.active ?? true,
          }
        : EMPTY_SUPPLIER,
    );
  }, [open, editing, form]);

  const submit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ id: editing?.id, data: { ...values, name: values.name.trim() } });
      toast.success(editing ? 'Proveedor actualizado' : 'Proveedor creado');
      setOpen(false);
    } catch (error) {
      toast.error('No se pudo guardar', { description: errorMessage(error) });
    }
  });

  return (
    <>
      <PageHeader
        title="Proveedores"
        description="A quién le compras cada artículo."
        actions={
          <Button
            variant="primary"
            icon={<Plus />}
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            Nuevo proveedor
          </Button>
        }
      />

      <Panel>
        {isLoading ? (
          <LoadingBlock />
        ) : !suppliers?.length ? (
          <EmptyState icon={<Truck />} title="Sin proveedores" />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Proveedor</TH>
                  <TH>Contacto</TH>
                  <TH>Identificación fiscal</TH>
                  <TH>Estado</TH>
                  <TH className="w-24" />
                </tr>
              </THead>
              <TBody>
                {suppliers.map((supplier) => (
                  <TR key={supplier.id}>
                    <TD className="text-[13px] font-medium text-ink">{supplier.name}</TD>
                    <TD className="text-[13px] text-ink-soft">
                      {supplier.contactName || '—'}
                      {supplier.email ? (
                        <span className="block text-[11px] text-ink-muted">{supplier.email}</span>
                      ) : null}
                    </TD>
                    <TD className="font-mono text-[12px] text-ink-soft">{supplier.taxId || '—'}</TD>
                    <TD>
                      <Badge tone={supplier.active ? 'positive' : 'neutral'} dot>
                        {supplier.active ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </TD>
                    <TD>
                      <RowActions
                        onEdit={() => {
                          setEditing(supplier);
                          setOpen(true);
                        }}
                        onRemove={() => setRemoving(supplier)}
                      />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={editing ? 'Editar proveedor' : 'Nuevo proveedor'}
          size="lg"
          footer={
            <>
              <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={form.formState.isSubmitting}
                onClick={() => void submit()}
              >
                Guardar
              </Button>
            </>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre o razón social" className="sm:col-span-2" required>
              {({ id }) => <Input id={id} autoFocus {...form.register('name')} />}
            </Field>
            <Field label="Persona de contacto">
              {({ id }) => <Input id={id} {...form.register('contactName')} />}
            </Field>
            <Field label="Identificación fiscal">
              {({ id }) => (
                <Input id={id} className="font-mono text-[13px]" {...form.register('taxId')} />
              )}
            </Field>
            <Field label="Correo">
              {({ id }) => (
                <Input id={id} type="email" prefix={<Mail />} {...form.register('email')} />
              )}
            </Field>
            <Field label="Teléfono">
              {({ id }) => <Input id={id} prefix={<Phone />} {...form.register('phone')} />}
            </Field>
            <Field label="Dirección" className="sm:col-span-2">
              {({ id }) => <Input id={id} prefix={<MapPin />} {...form.register('address')} />}
            </Field>
            <Field label="Notas" className="sm:col-span-2">
              {({ id }) => <Textarea id={id} rows={2} {...form.register('notes')} />}
            </Field>
            <div className="sm:col-span-2">
              <SwitchRow
                label="Activo"
                checked={form.watch('active')}
                onCheckedChange={(value) => form.setValue('active', value)}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(next) => {
          if (!next) setRemoving(null);
        }}
        tone="danger"
        title="Eliminar proveedor"
        description={
          <>
            Se eliminará <span className="font-medium text-ink">{removing?.name}</span>. Los
            artículos que lo tenían asignado quedan sin proveedor.
          </>
        }
        confirmLabel="Eliminar"
        loading={remove.isPending}
        onConfirm={async () => {
          if (!removing) return;
          try {
            await remove.mutateAsync(removing.id);
            toast.success('Proveedor eliminado');
            setRemoving(null);
          } catch (error) {
            toast.error('No se pudo eliminar', { description: errorMessage(error) });
          }
        }}
      />
    </>
  );
}

// ============================================================== compartido

function RowActions({
  onEdit,
  onRemove,
  removeHint,
}: {
  onEdit: () => void;
  onRemove?: () => void;
  removeHint?: string;
}) {
  return (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" size="iconSm" aria-label="Editar" onClick={onEdit}>
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="iconSm"
        aria-label="Eliminar"
        title={onRemove ? undefined : removeHint}
        disabled={!onRemove}
        onClick={onRemove}
        className={onRemove ? 'text-critical hover:bg-critical-soft' : undefined}
      >
        <Trash2 />
      </Button>
    </div>
  );
}

/** Marcador para los submódulos de fases posteriores. */
export function ComingSoonPage({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon: ReactNode;
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Notice tone="brand" title="En construcción">
        El modelo de datos, las reglas de seguridad y el motor de movimientos de esta pantalla ya
        están desplegados. Lo que falta es la interfaz, y llega en la siguiente fase.
      </Notice>
      <div className="mt-6">
        <Panel>
          <EmptyState icon={icon} title={title} description={description} />
        </Panel>
      </div>
    </>
  );
}
