import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  SelectContent,
  SelectItem,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/lib/toast';
import { errorMessage } from '@/lib/errors';
import { ROLE_DESCRIPTION, ROLE_LABEL, type Role } from '@shared/roles';
import { useCreateMember } from '@/features/members/members-api';

const ASSIGNABLE = ['admin', 'manager', 'viewer'] as const satisfies readonly Role[];
type AssignableRole = (typeof ASSIGNABLE)[number];

const schema = z.object({
  email: z.string().trim().min(1, 'Escribe el correo').email('El correo no es válido'),
  displayName: z.string().trim().max(120),
  role: z.enum(ASSIGNABLE),
});
type Values = z.infer<typeof schema>;

export function AddMemberDialog({
  open,
  onOpenChange,
  tenantId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantId: string;
  onCreated: (value: { email: string; link: string }) => void;
}) {
  const createMember = useCreateMember();

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', displayName: '', role: 'manager' },
  });

  useEffect(() => {
    if (open) reset({ email: '', displayName: '', role: 'manager' });
  }, [open, reset]);

  const role: AssignableRole = watch('role');

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await createMember.mutateAsync({ tenantId, ...values });
      toast.success('Usuario agregado', { description: values.email });
      if (result.passwordSetupLink) {
        onCreated({ email: values.email, link: result.passwordSetupLink });
      }
      onOpenChange(false);
    } catch (error) {
      toast.error('No se pudo agregar', { description: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Agregar usuario"
        description="Se crea su acceso al instante. Después le entregas el enlace de contraseña."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button variant="primary" size="sm" loading={isSubmitting} onClick={() => void onSubmit()}>
              Agregar
            </Button>
          </>
        }
      >
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <Field label="Correo electrónico" error={errors.email?.message} required>
            {({ id, invalid }) => (
              <Input
                id={id}
                type="email"
                autoFocus
                placeholder="persona@empresa.com"
                prefix={<Mail />}
                invalid={invalid}
                {...register('email')}
              />
            )}
          </Field>

          <Field label="Nombre" error={errors.displayName?.message}>
            {({ id, invalid }) => (
              <Input
                id={id}
                placeholder="María López"
                prefix={<User />}
                invalid={invalid}
                {...register('displayName')}
              />
            )}
          </Field>

          <Field label="Rol" hint={ROLE_DESCRIPTION[role]} required>
            {({ id }) => (
              <SelectRoot
                value={role}
                onValueChange={(value) => setValue('role', value as AssignableRole)}
              >
                <SelectTrigger id={id}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ASSIGNABLE.map((option) => (
                    <SelectItem key={option} value={option} description={ROLE_DESCRIPTION[option]}>
                      {ROLE_LABEL[option]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </SelectRoot>
            )}
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}
