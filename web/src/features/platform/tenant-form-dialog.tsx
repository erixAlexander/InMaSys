import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Mail, Phone, User } from 'lucide-react';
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
import { slugify } from '@/lib/utils';
import { MODULE_LABEL, PLANS, PLAN_CATALOG } from '@shared/tenant';
import { CURRENCIES, LOCALES, TIMEZONES, timezoneLabel } from '@shared/regional';
import { slugSchema } from '@shared/callables';
import { useCreateTenant, useUpdateTenant, type TenantDoc } from './tenants-api';

const MODULE_DESCRIPTION = {
  inventory: 'Artículos, existencias por almacén, movimientos y kardex.',
} as const;

/**
 * Esquema del formulario.
 *
 * Es deliberadamente distinto al de la callable: aquí todos los campos son
 * obligatorios y planos, para que react-hook-form tipe sin ambigüedad. El
 * mapeo al contrato del servidor se hace al enviar.
 */
const formSchema = z.object({
  name: z.string().trim().min(2, 'Escribe el nombre de la empresa').max(120),
  slug: slugSchema,
  planId: z.enum(PLANS),
  status: z.enum(['trial', 'active']),
  trialDays: z.number().int().min(0, 'Mínimo 0 días').max(365, 'Máximo 365 días'),
  moduleInventory: z.boolean(),
  ownerEmail: z.string().trim().min(1, 'Escribe el correo').email('El correo no es válido'),
  ownerName: z.string().trim().max(120),
  contactName: z.string().trim().max(120),
  contactEmail: z.union([z.string().trim().email('El correo no es válido'), z.literal('')]),
  contactPhone: z.string().trim().max(32),
  currency: z.string().length(3),
  timezone: z.string().min(3),
  locale: z.string().min(2),
  notes: z.string().trim().max(2000),
});

type FormValues = z.infer<typeof formSchema>;

const EMPTY: FormValues = {
  name: '',
  slug: '',
  planId: 'starter',
  status: 'trial',
  trialDays: 14,
  moduleInventory: true,
  ownerEmail: '',
  ownerName: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  currency: 'MXN',
  timezone: 'America/Mexico_City',
  locale: 'es-MX',
  notes: '',
};

interface TenantFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Sin tenant = alta. Con tenant = edición. */
  tenant?: TenantDoc | null;
  onCreated?: (result: { tenantId: string; ownerEmail: string; link: string | null }) => void;
}

export function TenantFormDialog({
  open,
  onOpenChange,
  tenant = null,
  onCreated,
}: TenantFormDialogProps) {
  const editing = Boolean(tenant);
  const createTenant = useCreateTenant();
  const updateTenant = useUpdateTenant();

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: EMPTY,
  });

  // Recarga los valores cada vez que se abre: sin esto, editar un cliente
  // después de otro mostraría los datos del anterior.
  useEffect(() => {
    if (!open) return;
    reset(
      tenant
        ? {
            name: tenant.name,
            slug: tenant.slug,
            planId: tenant.planId,
            status: tenant.status === 'active' ? 'active' : 'trial',
            trialDays: 14,
            moduleInventory: tenant.modules?.inventory ?? true,
            ownerEmail: tenant.ownerEmail ?? '',
            ownerName: '',
            contactName: tenant.contact?.name ?? '',
            contactEmail: tenant.contact?.email ?? '',
            contactPhone: tenant.contact?.phone ?? '',
            currency: tenant.settings?.currency ?? 'MXN',
            timezone: tenant.settings?.timezone ?? 'America/Mexico_City',
            locale: tenant.settings?.locale ?? 'es-MX',
            notes: tenant.notes ?? '',
          }
        : EMPTY,
    );
  }, [open, tenant, reset]);

  const name: string = watch('name');
  const status: FormValues['status'] = watch('status');
  const planId: FormValues['planId'] = watch('planId');

  // El identificador se deriva del nombre hasta que alguien lo edita a mano.
  useEffect(() => {
    if (editing || dirtyFields.slug) return;
    setValue('slug', slugify(name ?? ''), { shouldValidate: false });
  }, [name, editing, dirtyFields.slug, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    const modules = { inventory: values.moduleInventory };
    const contact = {
      name: values.contactName,
      email: values.contactEmail,
      phone: values.contactPhone,
    };
    const settings = {
      currency: values.currency,
      timezone: values.timezone,
      locale: values.locale,
    };

    try {
      if (tenant) {
        await updateTenant.mutateAsync({
          tenantId: tenant.id,
          name: values.name,
          planId: values.planId,
          modules,
          contact,
          settings,
          notes: values.notes,
        });
        toast.success('Cliente actualizado');
      } else {
        const result = await createTenant.mutateAsync({
          name: values.name,
          slug: values.slug,
          planId: values.planId,
          status: values.status,
          modules,
          contact,
          settings,
          notes: values.notes,
          ownerEmail: values.ownerEmail,
          ownerName: values.ownerName,
          trialDays: values.trialDays,
        });
        toast.success('Cliente creado', { description: values.name });
        onCreated?.({
          tenantId: result.tenantId,
          ownerEmail: values.ownerEmail,
          link: result.passwordSetupLink,
        });
      }
      onOpenChange(false);
    } catch (error) {
      toast.error('No se pudo guardar', { description: errorMessage(error) });
    }
  });

  const limits = PLAN_CATALOG[planId]?.limits;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={editing ? 'Editar cliente' : 'Nuevo cliente'}
        description={
          editing
            ? 'Los cambios de plan ajustan los límites de la cuenta de inmediato.'
            : 'Se crea la cuenta y el acceso de su propietario en un solo paso.'
        }
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={isSubmitting}
              onClick={() => void onSubmit()}
            >
              {editing ? 'Guardar cambios' : 'Crear cliente'}
            </Button>
          </>
        }
      >
        <form onSubmit={onSubmit} className="flex flex-col gap-7" noValidate>
          <Section title="Empresa">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre" error={errors.name?.message} required>
                {({ id, invalid }) => (
                  <Input
                    id={id}
                    placeholder="Ferretería del Norte"
                    prefix={<Building2 />}
                    invalid={invalid}
                    {...register('name')}
                  />
                )}
              </Field>

              <Field
                label="Identificador"
                error={errors.slug?.message}
                hint={editing ? 'No se puede cambiar después del alta.' : 'Se genera del nombre.'}
                required
              >
                {({ id, invalid }) => (
                  <Input
                    id={id}
                    placeholder="ferreteria-del-norte"
                    className="font-mono text-[13px]"
                    invalid={invalid}
                    disabled={editing}
                    {...register('slug')}
                  />
                )}
              </Field>
            </div>

            <Field label="Notas internas" hint="Solo visible para el equipo de plataforma.">
              {({ id }) => (
                <Textarea id={id} rows={2} placeholder="Contexto, acuerdos, historial…" {...register('notes')} />
              )}
            </Field>
          </Section>

          <Section title="Plan y módulos">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Plan" required>
                {({ id }) => (
                  <Controller
                    control={control}
                    name="planId"
                    render={({ field }) => (
                      <SelectRoot value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id={id}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PLANS.map((plan) => (
                            <SelectItem
                              key={plan}
                              value={plan}
                              description={`${PLAN_CATALOG[plan].limits.members} usuarios · ${PLAN_CATALOG[plan].limits.items.toLocaleString('es-MX')} artículos`}
                            >
                              {PLAN_CATALOG[plan].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </SelectRoot>
                    )}
                  />
                )}
              </Field>

              {!editing ? (
                <Field label="Estado inicial" required>
                  {({ id }) => (
                    <Controller
                      control={control}
                      name="status"
                      render={({ field }) => (
                        <SelectRoot value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger id={id}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="trial" description="Acceso completo por tiempo limitado.">
                              Prueba
                            </SelectItem>
                            <SelectItem value="active" description="Cuenta de pago, sin vencimiento.">
                              Activo
                            </SelectItem>
                          </SelectContent>
                        </SelectRoot>
                      )}
                    />
                  )}
                </Field>
              ) : null}
            </div>

            {!editing && status === 'trial' ? (
              <Field
                label="Días de prueba"
                error={errors.trialDays?.message}
                hint="Al vencer, la cuenta se suspende automáticamente."
                className="max-w-50"
                required
              >
                {({ id, invalid }) => (
                  <Input
                    id={id}
                    type="number"
                    min={0}
                    max={365}
                    invalid={invalid}
                    {...register('trialDays', { valueAsNumber: true })}
                  />
                )}
              </Field>
            ) : null}

            {limits ? (
              <Notice tone="brand">
                Este plan permite <strong>{limits.members} usuarios</strong>,{' '}
                <strong>{limits.items.toLocaleString('es-MX')} artículos</strong> y{' '}
                <strong>{limits.locations} almacenes</strong>.
              </Notice>
            ) : null}

            {/* Un interruptor por módulo. Al añadir el siguiente se agrega aquí
                junto a su campo en el esquema del formulario. */}
            <div className="flex flex-col gap-2">
              <Label>Módulos habilitados</Label>
              <Controller
                control={control}
                name="moduleInventory"
                render={({ field }) => (
                  <SwitchRow
                    label={MODULE_LABEL.inventory}
                    description={MODULE_DESCRIPTION.inventory}
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>
          </Section>

          {!editing ? (
            <Section
              title="Propietario de la cuenta"
              hint="Recibirá el rol de propietario y podrá invitar al resto del equipo."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Correo" error={errors.ownerEmail?.message} required>
                  {({ id, invalid }) => (
                    <Input
                      id={id}
                      type="email"
                      placeholder="dueno@empresa.com"
                      prefix={<Mail />}
                      invalid={invalid}
                      {...register('ownerEmail')}
                    />
                  )}
                </Field>

                <Field label="Nombre" error={errors.ownerName?.message}>
                  {({ id, invalid }) => (
                    <Input
                      id={id}
                      placeholder="María López"
                      prefix={<User />}
                      invalid={invalid}
                      {...register('ownerName')}
                    />
                  )}
                </Field>
              </div>
            </Section>
          ) : null}

          <Section title="Contacto" hint="Datos administrativos. No se usan para el acceso.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Persona de contacto">
                {({ id }) => <Input id={id} prefix={<User />} {...register('contactName')} />}
              </Field>
              <Field label="Teléfono">
                {({ id }) => <Input id={id} prefix={<Phone />} {...register('contactPhone')} />}
              </Field>
              <Field label="Correo" error={errors.contactEmail?.message} className="sm:col-span-2">
                {({ id, invalid }) => (
                  <Input id={id} type="email" prefix={<Mail />} invalid={invalid} {...register('contactEmail')} />
                )}
              </Field>
            </div>
          </Section>

          <Section title="Preferencias regionales">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Moneda">
                {({ id }) => (
                  <Controller
                    control={control}
                    name="currency"
                    render={({ field }) => (
                      <SelectRoot value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id={id}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CURRENCIES.map((currency) => (
                            <SelectItem
                              key={currency.code}
                              value={currency.code}
                              description={currency.label}
                            >
                              {currency.code}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </SelectRoot>
                    )}
                  />
                )}
              </Field>

              <Field label="Zona horaria" className="sm:col-span-2">
                {({ id }) => (
                  <Controller
                    control={control}
                    name="timezone"
                    render={({ field }) => (
                      <SelectRoot value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id={id}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TIMEZONES.map((timezone) => (
                            <SelectItem key={timezone} value={timezone}>
                              {timezoneLabel(timezone)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </SelectRoot>
                    )}
                  />
                )}
              </Field>

              <Field label="Formato regional" className="sm:col-span-3">
                {({ id }) => (
                  <Controller
                    control={control}
                    name="locale"
                    render={({ field }) => (
                      <SelectRoot value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id={id}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {LOCALES.map((locale) => (
                            <SelectItem key={locale.code} value={locale.code}>
                              {locale.label}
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
        {hint ? <p className="mt-0.5 text-xs text-ink-muted">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}
