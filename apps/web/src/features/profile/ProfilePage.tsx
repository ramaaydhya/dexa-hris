import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { PasswordInput } from '@/components/custom/PasswordInput';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/features/auth/auth-context';
import { ApiError, apiRequestEnvelope } from '@/lib/api-client';
import { formatWibShortDate } from '@/lib/date';

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Kata sandi saat ini wajib diisi.'),
    newPassword: z.string().min(8, 'Kata sandi baru minimal 8 karakter.'),
    confirmPassword: z.string().min(1, 'Konfirmasi kata sandi wajib diisi.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Konfirmasi kata sandi tidak cocok.',
    path: ['confirmPassword'],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export function ProfilePage() {
  const { user, clearSession } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  if (!user) return null;

  const onSubmit = async (values: ChangePasswordValues) => {
    try {
      const res = await apiRequestEnvelope<null>('/auth/change-password', {
        method: 'PATCH',
        body: {
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        },
      });
      reset();
      await clearSession();
      toast.success(res.message);
      navigate('/login', { replace: true });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal memperbarui kata sandi.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Profil & Keamanan</h1>
        <p className="text-sm text-muted-foreground">
          Informasi akun karyawan Anda dan pengaturan kata sandi.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Informasi Karyawan</CardTitle>
            <CardDescription>
              Hubungi HRD apabila terdapat perubahan data kepegawaian.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">NIK / Kode Karyawan</span>
              <span className="font-semibold">{user.employeeCode}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">Nama Lengkap</span>
              <span className="font-semibold">{user.fullName}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">Email</span>
              <span className="font-medium">{user.email}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">No. Telepon</span>
              <span>{user.phone || '—'}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">Departemen</span>
              <span className="font-medium">
                {user.department.name} ({user.department.code})
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">Jabatan</span>
              <span>{user.position}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">Tanggal Bergabung</span>
              <span>{formatWibShortDate(user.joinedAt)}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-muted-foreground">Peran Akses</span>
              <Badge variant={user.role === 'HR_ADMIN' ? 'info' : 'secondary'}>
                {user.role === 'HR_ADMIN' ? 'Admin HRD' : 'Karyawan'}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              Ubah Kata Sandi
            </CardTitle>
            <CardDescription>
              Gunakan kata sandi minimal 8 karakter yang kuat dan mudah Anda ingat.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="currentPassword">Kata Sandi Saat Ini</Label>
                <PasswordInput
                  id="currentPassword"
                  autoComplete="current-password"
                  fieldLabel="kata sandi saat ini"
                  disabled={isSubmitting}
                  {...register('currentPassword')}
                />
                {errors.currentPassword && (
                  <p className="text-xs text-destructive">{errors.currentPassword.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="newPassword">Kata Sandi Baru</Label>
                <PasswordInput
                  id="newPassword"
                  autoComplete="new-password"
                  fieldLabel="kata sandi baru"
                  disabled={isSubmitting}
                  {...register('newPassword')}
                />
                {errors.newPassword && (
                  <p className="text-xs text-destructive">{errors.newPassword.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword">Konfirmasi Kata Sandi Baru</Label>
                <PasswordInput
                  id="confirmPassword"
                  autoComplete="new-password"
                  fieldLabel="konfirmasi kata sandi baru"
                  disabled={isSubmitting}
                  {...register('confirmPassword')}
                />
                {errors.confirmPassword && (
                  <p className="text-xs text-destructive">{errors.confirmPassword.message}</p>
                )}
              </div>

              <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Simpan Kata Sandi Baru
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
