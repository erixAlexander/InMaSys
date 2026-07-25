import { useEffect } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Barcode, Hash, Package, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, Label } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Notice } from '@/components/ui/feedback';
import { SwitchRow } from '@/components/ui/switch';
import {
  SelectContent,
  SelectItem,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/lib/toast';
import { errorMessage } from '@/lib/errors';
import {
  TRACKING_DESCRIPTION,
  TRACKING_LABEL,
  TRACKING_MODES,
  UNITS,
  type TrackingMode,
} from '@shared/inventory';
import {
  useCategories,
  useSuppliers,
  useUpsertItem,
  type ItemDoc,
} from './inventory-api';
import { useSession } from '@/features/auth/use-session';

const NONE = '__none__';

const schema = z.object({
  sku: z.string().trim().min(1, 'El SKU es obligatorio').max(64),
  name: z.string().trim().min(2, 'Escribe el nombre').max(160),
  description: z.string().trim().max(2000),
  categoryId: z.string(),
  supplierId: z.string(),
  baseUnit: z.string().min(1),
  barcode: z.string().trim().max(64),
  tracking: z.enum(TRACKING_MODES),
  shelfLifeDays: z.number().int().min(0).max(36_500).nullable(),
  price: z.number().min(0, 'No puede ser negativo'),
  initialCost: z.number().min(0, 'No puede ser negativo'),
  minStock: z.number().min(0),
  reorderPoint: z.number().min(0),
  trackStock: z.boolean(),
  active: z.boolean(),
  notes: z.string().trim().max(2000),
  packs: z
    .array(
      z.object({
        code: z.string().trim().min(1, 'Código requerido').max(24),
        label: z.string().trim().min(1, 'Nombre requerido').max(48),
        factor: z.number().positive('Debe ser mayor que cero'),
        barcode: z.string().trim().max(64),
      }),
    )
    .max(8),
});
type Values = z.infer<typeof schema>;

const EMPTY: Values = {
  sku: '',
  name: '',
  description: '',
  categoryId: NONE,
  supplierId: NONE,
  baseUnit: 'pza',
  barcode: '',
  tracking: 'none',
  shelfLifeDays: null,
  price: 0,
  initialCost: 0,
  minStock: 0,
  reorderPoint: 0,
  trackStock: true,
  active: true,
  notes: '',
  packs: [],
};

export function ItemDialog({
  open,
  onOpenChange,
  item,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: ItemDoc | null;
}) {
  const { tenantId } = useSession();
  const editing = Boolean(item);
  const upsert = useUpsertItem();
  const { data: categories } = useCategories();
  const { data: suppliers } = useSuppliers();

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: EMPTY });

  const { fields, append, remove } = useFieldArray({ control, name: 'packs' });

  useEffect(() => {
    if (!open) return;
    reset(
      item
        ? {
            sku: item.sku,
            name: item.name,
            description: item.description ?? '',
            categoryId: item.categoryId ?? NONE,
            supplierId: item.supplierId ?? NONE,
            baseUnit: item.baseUnit,
            barcode: item.barcode ?? '',
            tracking: item.tracking,
            shelfLifeDays: item.shelfLifeDays,
            price: item.price ?? 0,
            initialCost: item.cost ?? 0,
            minStock: item.minStock ?? 0,
            reorderPoint: item.reorderPoint ?? 0,
            trackStock: item.trackStock ?? true,
            active: item.active ?? true,
            notes: item.notes ?? '',
            packs: (item.packs ?? []).map((pack) => ({
              code: pack.code,
              label: pack.label,
              factor: pack.factor,
              barcode: pack.barcode ?? '',
            })),
          }
        : EMPTY,
    );
  }, [open, item, reset]);

  const tracking: TrackingMode = watch('tracking');
  const trackStock: boolean = watch('trackStock');

  const onSubmit = handleSubmit(async (values) => {
    if (!tenantId) return;
    try {
      await upsert.mutateAsync({
        tenantId,
        itemId: item?.id,
        sku: values.sku,
        name: values.name,
        description: values.description,
        categoryId: values.categoryId === NONE ? null : values.categoryId,
        supplierId: values.supplierId === NONE ? null : values.supplierId,
        baseUnit: values.baseUnit,
        packs: values.packs.map((pack) => ({ ...pack, barcode: pack.barcode || null })),
        barcode: values.barcode || null,
        tracking: values.tracking,
        shelfLifeDays: values.tracking === 'lot' ? values.shelfLifeDays : null,
        price: values.price,
        initialCost: values.initialCost,
        trackStock: values.trackStock,
        minStock: values.minStock,
        reorderPoint: values.reorderPoint,
        maxStock: null,
        imagePath: null,
        active: values.active,
        notes: values.notes,
      });
      toast.success(editing ? 'Artículo actualizado' : 'Artículo creado', {
        description: values.name,
      });
      onOpenChange(false);
    } catch (error) {
      toast.error('No se pudo guardar', { description: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={editing ? 'Editar artículo' : 'Nuevo artículo'}
        description={
          editing
            ? 'El costo y la existencia se gobiernan desde los movimientos, no desde aquí.'
            : 'La existencia inicial se carga después con una entrada, para que quede en el kardex.'
        }
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button variant="primary" size="sm" loading={isSubmitting} onClick={() => void onSubmit()}>
              {editing ? 'Guardar cambios' : 'Crear artículo'}
            </Button>
          </>
        }
      >
        <form onSubmit={onSubmit} className="flex flex-col gap-7" noValidate>
          <Section title="Identificación">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="SKU" error={errors.sku?.message} hint="Único dentro de tu cuenta." required>
                {({ id, invalid }) => (
                  <Input
                    id={id}
                    placeholder="TOR-8X40"
                    prefix={<Hash />}
                    className="font-mono text-[13px] uppercase"
                    invalid={invalid}
                    {...register('sku')}
                  />
                )}
              </Field>

              <Field label="Código de barras" error={errors.barcode?.message}>
                {({ id, invalid }) => (
                  <Input
                    id={id}
                    placeholder="7501234567890"
                    prefix={<Barcode />}
                    className="font-mono text-[13px]"
                    invalid={invalid}
                    {...register('barcode')}
                  />
                )}
              </Field>

              <Field label="Nombre" error={errors.name?.message} className="sm:col-span-2" required>
                {({ id, invalid }) => (
                  <Input
                    id={id}
                    placeholder="Tornillo hexagonal 8x40 mm"
                    prefix={<Package />}
                    invalid={invalid}
                    {...register('name')}
                  />
                )}
              </Field>

              <Field label="Descripción" className="sm:col-span-2">
                {({ id }) => <Textarea id={id} rows={2} {...register('description')} />}
              </Field>
            </div>
          </Section>

          <Section title="Clasificación">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Categoría">
                {({ id }) => (
                  <Controller
                    control={control}
                    name="categoryId"
                    render={({ field }) => (
                      <SelectRoot value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id={id}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>Sin categoría</SelectItem>
                          {(categories ?? []).map((category) => (
                            <SelectItem key={category.id} value={category.id}>
                              {category.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </SelectRoot>
                    )}
                  />
                )}
              </Field>

              <Field label="Proveedor habitual">
                {({ id }) => (
                  <Controller
                    control={control}
                    name="supplierId"
                    render={({ field }) => (
                      <SelectRoot value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id={id}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>Sin proveedor</SelectItem>
                          {(suppliers ?? []).map((supplier) => (
                            <SelectItem key={supplier.id} value={supplier.id}>
                              {supplier.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </SelectRoot>
                    )}
                  />
                )}
              </Field>
            </div>
          </Section>

          <Section
            title="Unidad y presentaciones"
            hint="La existencia siempre se guarda en la unidad base. Las presentaciones solo facilitan la captura."
          >
            <Field label="Unidad base" className="max-w-60" required>
              {({ id }) => (
                <Controller
                  control={control}
                  name="baseUnit"
                  render={({ field }) => (
                    <SelectRoot value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id={id}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {UNITS.map((unit) => (
                          <SelectItem
                            key={unit.code}
                            value={unit.code}
                            description={
                              unit.precision === 0 ? 'Sin decimales' : `${unit.precision} decimales`
                            }
                          >
                            {unit.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </SelectRoot>
                  )}
                />
              )}
            </Field>

            <div className="flex flex-col gap-2">
              <Label>Presentaciones</Label>
              {fields.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  Sin presentaciones. Añade una si compras en caja y despachas en pieza.
                </p>
              ) : null}

              {fields.map((field, index) => (
                <div key={field.id} className="grid grid-cols-[1fr_1fr_90px_1fr_auto] gap-2">
                  <Input
                    placeholder="caja"
                    aria-label="Código"
                    className="font-mono text-[13px]"
                    invalid={Boolean(errors.packs?.[index]?.code)}
                    {...register(`packs.${index}.code`)}
                  />
                  <Input
                    placeholder="Caja de 12"
                    aria-label="Nombre"
                    invalid={Boolean(errors.packs?.[index]?.label)}
                    {...register(`packs.${index}.label`)}
                  />
                  <Input
                    type="number"
                    step="any"
                    placeholder="12"
                    aria-label="Equivale a"
                    invalid={Boolean(errors.packs?.[index]?.factor)}
                    {...register(`packs.${index}.factor`, { valueAsNumber: true })}
                  />
                  <Input
                    placeholder="Código de barras"
                    aria-label="Código de barras"
                    className="font-mono text-[13px]"
                    {...register(`packs.${index}.barcode`)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="iconSm"
                    aria-label="Quitar presentación"
                    onClick={() => remove(index)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}

              <div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={<Plus />}
                  disabled={fields.length >= 8}
                  onClick={() => append({ code: '', label: '', factor: 1, barcode: '' })}
                >
                  Añadir presentación
                </Button>
              </div>
            </div>
          </Section>

          <Section title="Trazabilidad">
            <Field label="Modo" hint={TRACKING_DESCRIPTION[tracking]} required>
              {({ id }) => (
                <Controller
                  control={control}
                  name="tracking"
                  render={({ field }) => (
                    <SelectRoot value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id={id}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TRACKING_MODES.map((mode) => (
                          <SelectItem
                            key={mode}
                            value={mode}
                            description={TRACKING_DESCRIPTION[mode]}
                          >
                            {TRACKING_LABEL[mode]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </SelectRoot>
                  )}
                />
              )}
            </Field>

            {tracking === 'lot' ? (
              <Field
                label="Vida útil en días"
                hint="Se usa para proponer la caducidad al recibir mercancía."
                className="max-w-50"
              >
                {({ id }) => (
                  <Input
                    id={id}
                    type="number"
                    min={0}
                    placeholder="365"
                    {...register('shelfLifeDays', {
                      setValueAs: (value) => (value === '' ? null : Number(value)),
                    })}
                  />
                )}
              </Field>
            ) : null}

            {editing && item && item.totalStock !== 0 && item.tracking !== tracking ? (
              <Notice tone="caution">
                Para cambiar la trazabilidad, la existencia debe estar en cero. Ahora hay{' '}
                <strong>{item.totalStock}</strong>.
              </Notice>
            ) : null}
          </Section>

          <Section title="Costos y niveles">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={editing ? 'Costo promedio actual' : 'Costo inicial'}
                error={errors.initialCost?.message}
                hint={
                  editing
                    ? 'Solo lectura: lo recalcula cada entrada de mercancía.'
                    : 'Se usará hasta la primera entrada real.'
                }
              >
                {({ id, invalid }) => (
                  <Input
                    id={id}
                    type="number"
                    step="any"
                    min={0}
                    disabled={editing}
                    invalid={invalid}
                    {...register('initialCost', { valueAsNumber: true })}
                  />
                )}
              </Field>

              <Field label="Precio de venta" error={errors.price?.message}>
                {({ id, invalid }) => (
                  <Input
                    id={id}
                    type="number"
                    step="any"
                    min={0}
                    invalid={invalid}
                    {...register('price', { valueAsNumber: true })}
                  />
                )}
              </Field>

              <Field
                label="Existencia mínima"
                hint="Por debajo de esto el artículo se marca en rojo."
              >
                {({ id }) => (
                  <Input
                    id={id}
                    type="number"
                    step="any"
                    min={0}
                    disabled={!trackStock}
                    {...register('minStock', { valueAsNumber: true })}
                  />
                )}
              </Field>

              <Field
                label="Punto de reorden"
                hint="Cantidad a la que conviene volver a pedir, antes de llegar al mínimo."
              >
                {({ id }) => (
                  <Input
                    id={id}
                    type="number"
                    step="any"
                    min={0}
                    disabled={!trackStock}
                    {...register('reorderPoint', { valueAsNumber: true })}
                  />
                )}
              </Field>
            </div>

            <Controller
              control={control}
              name="trackStock"
              render={({ field }) => (
                <SwitchRow
                  label="Llevar control de existencias"
                  description="Desactívalo en servicios o artículos que no se almacenan."
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              )}
            />

            <Controller
              control={control}
              name="active"
              render={({ field }) => (
                <SwitchRow
                  label="Artículo activo"
                  description="Los inactivos no aparecen al capturar movimientos."
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              )}
            />
          </Section>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="border-b border-line pb-2">
        <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
        {hint ? <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}
