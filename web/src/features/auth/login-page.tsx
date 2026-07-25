import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { ArrowLeft, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { auth, googleProvider } from '@/lib/firebase';
import { errorMessage } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/feedback';
import { GoogleMark, Logo } from '@/components/brand';
import { toast } from '@/lib/toast';

const signInSchema = z.object({
  email: z.string().trim().min(1, 'Escribe tu correo').email('El correo no es válido'),
  password: z.string().min(1, 'Escribe tu contraseña'),
});

const resetSchema = z.object({
  email: z.string().trim().min(1, 'Escribe tu correo').email('El correo no es válido'),
});

type SignInValues = z.infer<typeof signInSchema>;
type ResetValues = z.infer<typeof resetSchema>;

export default function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'reset'>('signin');

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
      <BrandPanel />
      <main className="flex items-center justify-center bg-canvas px-5 py-12">
        <div className="w-full max-w-[368px]">
          <Logo className="mb-8 size-9 lg:hidden" />
          {mode === 'signin' ? (
            <SignInForm onForgot={() => setMode('reset')} />
          ) : (
            <ResetForm onBack={() => setMode('signin')} />
          )}
        </div>
      </main>
    </div>
  );
}

/** Columna de marca. Color plano, sin imagen ni degradado: carga instantánea. */
function BrandPanel() {
  return (
    <aside className="relative hidden flex-col justify-between bg-ink p-12 lg:flex dark:bg-surface dark:border-r dark:border-line">
      <div className="flex items-center gap-2.5">
        <Logo className="size-7" />
        <span className="text-[15px] font-semibold tracking-tight text-white">Inmasys</span>
      </div>

      <div className="max-w-sm">
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight text-white text-balance">
          Tu inventario, bajo control y siempre al día.
        </h1>
        <p className="mt-3.5 text-sm leading-relaxed text-white/60">
          Existencias, movimientos y almacenes en un solo lugar. Sin hojas de cálculo sueltas y
          sin sorpresas al cierre de mes.
        </p>
      </div>

      <p className="text-xs text-white/40">
        © {new Date().getFullYear()} Inmasys. Todos los derechos reservados.
      </p>
    </aside>
  );
}

function SignInForm({ onForgot }: { onForgot: () => void }) {
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await signInWithEmailAndPassword(auth, values.email.trim(), values.password);
    } catch (error) {
      setFormError(errorMessage(error, 'No se pudo iniciar sesión.'));
    }
  });

  const onGoogle = async () => {
    setFormError(null);
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = (error as { code?: string }).code;
      // Cerrar la ventana no es un fallo: no merece un mensaje de error.
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setFormError(errorMessage(error, 'No se pudo entrar con Google.'));
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <>
      <header className="mb-7">
        <h2 className="text-xl font-semibold tracking-tight text-ink">Iniciar sesión</h2>
        <p className="mt-1.5 text-[13px] text-ink-muted">
          Entra con la cuenta que te dio tu administrador.
        </p>
      </header>

      {formError ? (
        <div className="mb-5">
          <Notice tone="critical">{formError}</Notice>
        </div>
      ) : null}

      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <Field label="Correo electrónico" error={errors.email?.message} required>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="tu@empresa.com"
              prefix={<Mail />}
              invalid={invalid}
              aria-describedby={describedBy}
              {...register('email')}
            />
          )}
        </Field>

        <Field label="Contraseña" error={errors.password?.message} required>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              prefix={<Lock />}
              invalid={invalid}
              aria-describedby={describedBy}
              suffix={
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="rounded-sm text-ink-faint transition-colors hover:text-ink"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              }
              {...register('password')}
            />
          )}
        </Field>

        <div className="-mt-1 flex justify-end">
          <button
            type="button"
            onClick={onForgot}
            className="rounded-sm text-[13px] font-medium text-brand transition-colors hover:text-brand-hover"
          >
            ¿Olvidaste tu contraseña?
          </button>
        </div>

        <Button type="submit" variant="primary" size="lg" loading={isSubmitting} className="mt-1 w-full">
          Entrar
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-line" />
        <span className="text-xs text-ink-faint">o</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <Button
        type="button"
        variant="secondary"
        size="lg"
        className="w-full"
        loading={googleLoading}
        icon={<GoogleMark />}
        onClick={onGoogle}
      >
        Continuar con Google
      </Button>

      <p className="mt-8 text-center text-xs leading-relaxed text-ink-muted">
        ¿No tienes acceso? Las cuentas las crea el administrador de tu empresa.
      </p>
    </>
  );
}

function ResetForm({ onBack }: { onBack: () => void }) {
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await sendPasswordResetEmail(auth, values.email.trim());
      setSent(true);
      toast.success('Correo enviado', { description: 'Revisa tu bandeja de entrada.' });
    } catch (error) {
      const code = (error as { code?: string }).code;
      // No confirmamos si el correo existe: eso permitiría enumerar usuarios.
      if (code === 'auth/user-not-found') {
        setSent(true);
        return;
      }
      setFormError(errorMessage(error, 'No se pudo enviar el correo.'));
    }
  });

  return (
    <>
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex items-center gap-1.5 rounded-sm text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Volver
      </button>

      <header className="mb-7">
        <h2 className="text-xl font-semibold tracking-tight text-ink">Recuperar acceso</h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">
          Te enviamos un enlace para crear una contraseña nueva.
        </p>
      </header>

      {sent ? (
        <Notice tone="positive" title="Revisa tu correo">
          Si ese correo tiene una cuenta activa, en unos segundos recibirás el enlace. Recuerda
          mirar también la carpeta de spam.
        </Notice>
      ) : (
        <>
          {formError ? (
            <div className="mb-5">
              <Notice tone="critical">{formError}</Notice>
            </div>
          ) : null}

          <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
            <Field label="Correo electrónico" error={errors.email?.message} required>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type="email"
                  autoComplete="email"
                  autoFocus
                  placeholder="tu@empresa.com"
                  prefix={<Mail />}
                  invalid={invalid}
                  aria-describedby={describedBy}
                  {...register('email')}
                />
              )}
            </Field>

            <Button type="submit" variant="primary" size="lg" loading={isSubmitting} className="w-full">
              Enviar enlace
            </Button>
          </form>
        </>
      )}
    </>
  );
}
