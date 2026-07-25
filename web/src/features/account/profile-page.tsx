import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { sendPasswordResetEmail } from 'firebase/auth';
import { KeyRound, User } from 'lucide-react';
import { PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/surface';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/lib/toast';
import { auth } from '@/lib/firebase';
import { errorMessage } from '@/lib/errors';
import { useSession } from '@/features/auth/use-session';
import { useUpdateProfile } from '@/features/tenant/tenant-api';
import { ROLE_LABEL } from '@shared/roles';

const schema = z.object({
  displayName: z.string().trim().min(2, 'Mínimo 2 caracteres').max(120),
});
type Values = z.infer<typeof schema>;

export default function ProfilePage() {
  const { user, profile, role, isSuperAdmin } = useSession();
  const updateProfile = useUpdateProfile();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { displayName: '' },
  });

  useEffect(() => {
    reset({ displayName: profile?.displayName || user?.displayName || '' });
  }, [profile, user, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await updateProfile.mutateAsync(values);
      reset(values);
      toast.success('Perfil actualizado');
    } catch (error) {
      toast.error('No se pudo guardar', { description: errorMessage(error) });
    }
  });

  const requestPasswordReset = async () => {
    if (!user?.email) return;
    try {
      await sendPasswordResetEmail(auth, user.email);
      toast.success('Correo enviado', { description: 'Revisa tu bandeja de entrada.' });
    } catch (error) {
      toast.error('No se pudo enviar', { description: errorMessage(error) });
    }
  };

  return (
    <>
      <PageHeader title="Mi perfil" description="Datos de tu cuenta de acceso." />

      <div className="grid max-w-3xl gap-5">
        <Panel>
          <PanelBody className="flex items-center gap-4">
            <Avatar name={profile?.displayName || user?.email} src={user?.photoURL} size="lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">
                {profile?.displayName || user?.displayName || 'Sin nombre'}
              </p>
              <p className="truncate text-[13px] text-ink-muted">{user?.email}</p>
            </div>
            <div className="ml-auto shrink-0">
              {isSuperAdmin ? (
                <Badge tone="brand">Super administrador</Badge>
              ) : role ? (
                <Badge>{ROLE_LABEL[role]}</Badge>
              ) : null}
            </div>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Datos personales" />
          <PanelBody>
            <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
              <Field label="Nombre completo" error={errors.displayName?.message} required>
                {({ id, invalid }) => (
                  <Input id={id} prefix={<User />} invalid={invalid} {...register('displayName')} />
                )}
              </Field>

              <Field
                label="Correo electrónico"
                hint="El correo identifica tu cuenta y no se puede cambiar."
              >
                {({ id }) => <Input id={id} value={user?.email ?? ''} disabled readOnly />}
              </Field>

              <div className="flex justify-end">
                <Button type="submit" variant="primary" loading={isSubmitting} disabled={!isDirty}>
                  Guardar
                </Button>
              </div>
            </form>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Seguridad"
            description="Te enviamos un enlace para elegir una contraseña nueva."
          />
          <PanelBody>
            <Button
              variant="secondary"
              size="sm"
              icon={<KeyRound />}
              onClick={() => void requestPasswordReset()}
            >
              Cambiar contraseña
            </Button>
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}
