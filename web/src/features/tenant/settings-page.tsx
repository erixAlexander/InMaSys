import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Phone, User } from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/surface';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { LoadingBlock } from '@/components/ui/feedback';
import {
  SelectContent,
  SelectItem,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/lib/toast';
import { errorMessage } from '@/lib/errors';
import { MODULE_LABEL, MODULES, PLAN_CATALOG, TENANT_STATUS_LABEL } from '@shared/tenant';
import { CURRENCIES, LOCALES, TIMEZONES, timezoneLabel } from '@shared/regional';
import { useMyTenant, useUpdateTenantSettings } from './tenant-api';

const schema = z.object({
  currency: z.string().length(3),
  timezone: z.string().min(3),
  locale: z.string().min(2),
  contactName: z.string().trim().max(120),
  contactEmail: z.union([z.string().trim().email('El correo no es válido'), z.literal('')]),
  contactPhone: z.string().trim().max(32),
});
type Values = z.infer<typeof schema>;

/**
 * Ajustes de la cuenta cliente.
 *
 * Solo se editan preferencias y contacto. Plan, límites, estado y módulos son
 * decisiones comerciales: se cambian desde la consola de plataforma y las
 * reglas de Firestore rechazan cualquier intento desde aquí.
 */
export default function SettingsPage() {
  const { data: tenant, isLoading } = useMyTenant();
  const updateSettings = useUpdateTenantSettings();

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      currency: 'MXN',
      timezone: 'America/Mexico_City',
      locale: 'es-MX',
      contactName: '',
      contactEmail: '',
      contactPhone: '',
    },
  });

  useEffect(() => {
    if (!tenant) return;
    reset({
      currency: tenant.settings?.currency ?? 'MXN',
      timezone: tenant.settings?.timezone ?? 'America/Mexico_City',
      locale: tenant.settings?.locale ?? 'es-MX',
      contactName: tenant.contact?.name ?? '',
      contactEmail: tenant.contact?.email ?? '',
      contactPhone: tenant.contact?.phone ?? '',
    });
  }, [tenant, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await updateSettings.mutateAsync({
        settings: {
          currency: values.currency,
          timezone: values.timezone,
          locale: values.locale,
        },
        contact: {
          name: values.contactName,
          email: values.contactEmail,
          phone: values.contactPhone,
        },
      });
      reset(values);
      toast.success('Configuración guardada');
    } catch (error) {
      toast.error('No se pudo guardar', { description: errorMessage(error) });
    }
  });

  if (isLoading) return <LoadingBlock />;

  return (
    <>
      <PageHeader title="Configuración" description="Preferencias y datos de contacto de tu cuenta." />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
          <Panel>
            <PanelHeader title="Preferencias regionales" description="Afectan a cómo se muestran importes y fechas." />
            <PanelBody className="grid gap-4 sm:grid-cols-2">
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

              <Field label="Formato regional">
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
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Contacto administrativo" />
            <PanelBody className="grid gap-4 sm:grid-cols-2">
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
            </PanelBody>
          </Panel>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={isSubmitting} disabled={!isDirty}>
              Guardar cambios
            </Button>
          </div>
        </form>

        <Panel className="h-fit">
          <PanelHeader title="Tu plan" description="Gestionado por el equipo de Inmasys." />
          <PanelBody className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] text-ink-muted">Plan</span>
              <Badge tone="brand">{tenant ? PLAN_CATALOG[tenant.planId]?.label : '—'}</Badge>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] text-ink-muted">Estado</span>
              <span className="text-[13px] font-medium text-ink">
                {tenant ? TENANT_STATUS_LABEL[tenant.status] : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] text-ink-muted">Usuarios</span>
              <span className="text-[13px] font-medium text-ink tabular-nums">
                {tenant?.counters?.members ?? 0} / {tenant?.limits?.members ?? '—'}
              </span>
            </div>
            <div className="border-t border-line pt-3.5">
              <p className="mb-2 text-[13px] text-ink-muted">Módulos</p>
              <div className="flex flex-wrap gap-1.5">
                {MODULES.map((moduleKey) => (
                  <Badge
                    key={moduleKey}
                    tone={tenant?.modules?.[moduleKey] ? 'positive' : 'neutral'}
                    dot
                  >
                    {MODULE_LABEL[moduleKey]}
                  </Badge>
                ))}
              </div>
            </div>
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}
