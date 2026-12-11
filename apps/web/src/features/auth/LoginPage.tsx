import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Eye, EyeOff, Loader2, LogIn } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api-client';
import { useAuth } from './auth-context';

const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid.'),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [showPassword, setShowPassword] = React.useState(false);
  const [isRedirecting, setIsRedirecting] = React.useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onChange',
    defaultValues: { email: '', password: '' },
  });

  const emailValue = watch('email');
  const passwordValue = watch('password');
  const isCredentialsValid = loginSchema.safeParse({
    email: emailValue,
    password: passwordValue,
  }).success;

  if (user) {
    return <Navigate to={user.role === 'HR_ADMIN' ? '/hr/monitoring' : '/attendance'} replace />;
  }

  const isBusy = isSubmitting || isRedirecting;
  const isSubmitDisabled = isBusy || !isCredentialsValid || Boolean(serverError);

  const clearServerError = () => {
    if (serverError) {
      setServerError(null);
    }
  };

  const emailField = register('email', { onChange: clearServerError });
  const passwordField = register('password', { onChange: clearServerError });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const loggedIn = await login(values.email, values.password);
      setIsRedirecting(true);
      toast.success(`Selamat datang, ${loggedIn.fullName}!`);
      navigate(loggedIn.role === 'HR_ADMIN' ? '/hr/monitoring' : '/attendance', { replace: true });
    } catch (err) {
      setIsRedirecting(false);
      const message =
        err instanceof ApiError ? err.message : 'Gagal masuk ke sistem. Coba lagi.';
      setServerError(message);
    }
  };

  const fillDemo = (email: string) => {
    setServerError(null);
    setValue('email', email, { shouldValidate: true, shouldDirty: true });
    setValue('password', 'Password123!', { shouldValidate: true, shouldDirty: true });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-muted via-primary/5 to-muted p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">DexaHRIS</h1>
          <p className="text-sm text-muted-foreground">
            Sistem Presensi WFH & Monitoring Karyawan
          </p>
        </div>

        <Card className="shadow-md">
          <CardHeader>
            <CardTitle>Masuk ke Akun Anda</CardTitle>
            <CardDescription>
              Gunakan email perusahaan dan kata sandi yang terdaftar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {serverError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                >
                  {serverError}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@dexahris.local"
                  disabled={isBusy}
                  {...emailField}
                />
                {errors.email && (
                  <p className="text-xs text-destructive">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Kata Sandi</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Masukkan kata sandi"
                    className="pr-10"
                    disabled={isBusy}
                    {...passwordField}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    disabled={isBusy}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-r-md disabled:pointer-events-none disabled:opacity-50"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-xs text-destructive">{errors.password.message}</p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitDisabled}>
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memproses...
                  </>
                ) : (
                  <>
                    <LogIn className="h-4 w-4" />
                    Masuk
                  </>
                )}
              </Button>
            </form>

            <div className="mt-5 rounded-md border border-border bg-muted/60 p-3 text-xs text-muted-foreground space-y-2">
              <p className="font-semibold text-foreground">Akun Demo (Seed):</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => fillDemo('hr@dexahris.local')}
                >
                  Isi HR Admin
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => fillDemo('budi@dexahris.local')}
                >
                  Isi Karyawan (Budi)
                </Button>
              </div>
              <p className="text-[11px]">
                Kata sandi akun seed: <code>Password123!</code>
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
