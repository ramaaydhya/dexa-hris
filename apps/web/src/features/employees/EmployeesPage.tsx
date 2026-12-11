import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { DataTablePagination } from '@/components/custom/DataTablePagination';
import {
  GeneratedPasswordInfo,
  GeneratedPasswordModal,
} from '@/components/custom/GeneratedPasswordModal';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { AUTH_ME_QUERY_KEY, useAuth } from '@/features/auth/auth-context';
import {
  ApiError,
  apiRequest,
  apiRequestEnvelope,
  apiRequestPaginated,
  buildQueryString,
} from '@/lib/api-client';
import { formatWibShortDate } from '@/lib/date';
import type {
  CreateEmployeeResponse,
  Department,
  EmployeeItem,
  ResetPasswordResponse,
} from '@/lib/types';

const employeeFormSchema = z.object({
  employeeCode: z.string().trim().min(1, 'NIK / kode karyawan wajib diisi.').max(30),
  fullName: z.string().trim().min(1, 'Nama lengkap wajib diisi.').max(120),
  email: z.string().trim().email('Format email tidak valid.'),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  position: z.string().trim().min(1, 'Jabatan wajib diisi.').max(100),
  departmentId: z.string().uuid('Pilih departemen yang valid.'),
  role: z.enum(['EMPLOYEE', 'HR_ADMIN']),
  status: z.enum(['ACTIVE', 'INACTIVE']),
  joinedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal bergabung wajib diisi.'),
});

type EmployeeFormValues = z.infer<typeof employeeFormSchema>;

export function EmployeesPage() {
  const { user: currentUser, setUser } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = React.useState('');
  const [departmentId, setDepartmentId] = React.useState('ALL');
  const [status, setStatus] = React.useState('ALL');
  const [page, setPage] = React.useState(1);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingEmployee, setEditingEmployee] = React.useState<EmployeeItem | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<EmployeeItem | null>(null);
  const [resetTarget, setResetTarget] = React.useState<EmployeeItem | null>(null);
  const [generatedPasswordInfo, setGeneratedPasswordInfo] =
    React.useState<GeneratedPasswordInfo | null>(null);

  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiRequest<Department[]>('/departments'),
  });

  const employeesQuery = useQuery({
    queryKey: ['employees', { search, departmentId, status, page }],
    queryFn: () =>
      apiRequestPaginated<EmployeeItem>(
        `/employees${buildQueryString({
          search: search.trim(),
          departmentId,
          status,
          page,
          limit: 10,
        })}`,
      ),
  });

  const hrDepartment = React.useMemo(
    () =>
      departmentsQuery.data?.find(
        (d) =>
          d.code.trim().toUpperCase() === 'HR' ||
          d.name.trim().toLowerCase() === 'human resources',
      ) ?? null,
    [departmentsQuery.data],
  );

  const form = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeFormSchema),
    defaultValues: {
      employeeCode: '',
      fullName: '',
      email: '',
      phone: '',
      position: '',
      departmentId: '',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
      joinedAt: new Date().toISOString().slice(0, 10),
    },
  });

  const selectedRole = form.watch('role');

  React.useEffect(() => {
    if (
      formOpen &&
      selectedRole === 'HR_ADMIN' &&
      hrDepartment &&
      form.getValues('departmentId') !== hrDepartment.id
    ) {
      form.setValue('departmentId', hrDepartment.id, { shouldValidate: true });
    }
  }, [formOpen, selectedRole, hrDepartment, form]);

  const openCreateModal = () => {
    setEditingEmployee(null);
    form.reset({
      employeeCode: '',
      fullName: '',
      email: '',
      phone: '',
      position: '',
      departmentId: departmentsQuery.data?.[0]?.id || '',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
      joinedAt: new Date().toISOString().slice(0, 10),
    });
    setFormOpen(true);
  };

  const openEditModal = (emp: EmployeeItem) => {
    setEditingEmployee(emp);
    form.reset({
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone || '',
      position: emp.position,
      departmentId: emp.departmentId,
      role: emp.role,
      status: emp.status,
      joinedAt: emp.joinedAt.slice(0, 10),
    });
    setFormOpen(true);
  };

  const createMutation = useMutation({
    mutationFn: (values: EmployeeFormValues) =>
      apiRequest<CreateEmployeeResponse>('/employees', {
        method: 'POST',
        body: {
          employeeCode: values.employeeCode,
          fullName: values.fullName,
          email: values.email,
          phone: values.phone || undefined,
          position: values.position,
          departmentId: values.departmentId,
          role: values.role,
          joinedAt: values.joinedAt,
        },
      }),
    onSuccess: (res) => {
      setFormOpen(false);
      toast.success(`Karyawan ${res.employee.fullName} berhasil ditambahkan.`);
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['departments'] });
      setGeneratedPasswordInfo({
        title: 'Akun Karyawan Berhasil Dibuat',
        employeeName: res.employee.fullName,
        employeeCode: res.employee.employeeCode,
        email: res.employee.email,
        password: res.generatedPassword,
      });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menambahkan karyawan.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: EmployeeFormValues }) =>
      apiRequest<EmployeeItem>(`/employees/${id}`, {
        method: 'PATCH',
        body: {
          employeeCode: values.employeeCode,
          fullName: values.fullName,
          email: values.email,
          phone: values.phone || undefined,
          position: values.position,
          departmentId: values.departmentId,
          role: values.role,
          status: values.status,
          joinedAt: values.joinedAt,
        },
      }),
    onSuccess: (updated) => {
      setFormOpen(false);
      toast.success(`Data ${updated.fullName} berhasil diperbarui.`);
      if (currentUser && updated.id === currentUser.id) {
        setUser({
          ...currentUser,
          employeeCode: updated.employeeCode,
          fullName: updated.fullName,
          email: updated.email,
          phone: updated.phone,
          position: updated.position,
          role: updated.role,
          status: updated.status,
          joinedAt: updated.joinedAt,
          mustChangePassword: updated.mustChangePassword,
          department: updated.department,
        });
        void queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
      }
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal memperbarui karyawan.');
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<ResetPasswordResponse>(`/employees/${id}/reset-password`, {
        method: 'PATCH',
      }),
    onSuccess: (res) => {
      setResetTarget(null);
      toast.success(`Kata sandi ${res.fullName} berhasil direset.`);
      setGeneratedPasswordInfo({
        title: 'Kata Sandi Sementara Baru',
        employeeName: res.fullName,
        employeeCode: res.employeeCode,
        email: res.email,
        password: res.generatedPassword,
      });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal mereset kata sandi.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequestEnvelope<null>(`/employees/${id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      setDeleteTarget(null);
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menonaktifkan karyawan.');
    },
  });

  const onSubmit = (values: EmployeeFormValues) => {
    if (editingEmployee) {
      updateMutation.mutate({ id: editingEmployee.id, values });
    } else {
      createMutation.mutate(values);
    }
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Data Master Karyawan
          </h1>
          <p className="text-sm text-muted-foreground">
            Kelola data karyawan, jabatan, departemen, serta akses masuk DexaHRIS.
          </p>
        </div>
        <Button type="button" onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          Tambah Karyawan
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Cari nama, NIK, email, jabatan..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <Select
              value={departmentId}
              onValueChange={(v) => {
                setDepartmentId(v);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter Departemen">
                <SelectValue placeholder="Semua Departemen" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Departemen</SelectItem>
                {departmentsQuery.data?.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter Status">
                <SelectValue placeholder="Semua Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Status</SelectItem>
                <SelectItem value="ACTIVE">Aktif</SelectItem>
                <SelectItem value="INACTIVE">Nonaktif</SelectItem>
                <SelectItem value="DELETED">Dihapus</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Employees Table */}
      <Card>
        <CardContent className="p-0">
          {employeesQuery.isLoading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !employeesQuery.data?.items.length ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              Tidak ada data karyawan ditemukan.
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>NIK</TableHead>
                    <TableHead>Nama & Email</TableHead>
                    <TableHead>Departemen & Jabatan</TableHead>
                    <TableHead>Peran</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Bergabung</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employeesQuery.data.items.map((emp) => {
                    const isSelf = emp.id === currentUser?.id;
                    const isDeleted = Boolean(emp.deletedAt);

                    return (
                      <TableRow key={emp.id} className={isDeleted ? 'opacity-65' : undefined}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {emp.employeeCode}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">{emp.fullName}</div>
                          <div className="text-xs text-muted-foreground">{emp.email}</div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{emp.department.name}</div>
                          <div className="text-xs text-muted-foreground">{emp.position}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={emp.role === 'HR_ADMIN' ? 'info' : 'secondary'}>
                            {emp.role === 'HR_ADMIN' ? 'Admin HRD' : 'Karyawan'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {isDeleted ? (
                            <Badge variant="destructive">Dihapus</Badge>
                          ) : emp.status === 'ACTIVE' ? (
                            <Badge variant="success">Aktif</Badge>
                          ) : (
                            <Badge variant="warning">Nonaktif</Badge>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatWibShortDate(emp.joinedAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          {!isDeleted && (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                title="Edit Karyawan"
                                onClick={() => openEditModal(emp)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                title="Reset Kata Sandi"
                                onClick={() => setResetTarget(emp)}
                              >
                                <KeyRound className="h-4 w-4 text-amber-600" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                title={
                                  isSelf
                                    ? 'Tidak dapat menghapus akun sendiri'
                                    : 'Nonaktifkan / Hapus Karyawan'
                                }
                                disabled={isSelf}
                                onClick={() => setDeleteTarget(emp)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <DataTablePagination meta={employeesQuery.data.meta} onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Employee Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingEmployee ? 'Edit Data Karyawan' : 'Tambah Karyawan Baru'}
            </DialogTitle>
            <DialogDescription>
              {editingEmployee
                ? 'Perbarui data master karyawan di bawah ini.'
                : 'Kata sandi sementara akan dibuat otomatis oleh sistem setelah akun disimpan dan ditampilkan satu kali.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="emp-code">NIK / Kode Karyawan</Label>
                <Input id="emp-code" placeholder="EMP-010" {...form.register('employeeCode')} />
                {form.formState.errors.employeeCode && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.employeeCode.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emp-name">Nama Lengkap</Label>
                <Input id="emp-name" placeholder="Nama lengkap" {...form.register('fullName')} />
                {form.formState.errors.fullName && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emp-email">Email</Label>
                <Input
                  id="emp-email"
                  type="email"
                  placeholder="nama@dexahris.local"
                  {...form.register('email')}
                />
                {form.formState.errors.email && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emp-phone">No. Telepon (Opsional)</Label>
                <Input id="emp-phone" placeholder="0812xxxxxxxx" {...form.register('phone')} />
              </div>

              <div className="space-y-1.5">
                <Label>Departemen</Label>
                <Controller
                  control={form.control}
                  name="departmentId"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={selectedRole === 'HR_ADMIN' && Boolean(hrDepartment)}
                    >
                      <SelectTrigger aria-label="Departemen">
                        <SelectValue placeholder="Pilih departemen" />
                      </SelectTrigger>
                      <SelectContent>
                        {departmentsQuery.data?.map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.name} ({d.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {selectedRole === 'HR_ADMIN' && hrDepartment && (
                  <p className="text-xs text-muted-foreground">
                    Admin HRD otomatis tergabung di departemen {hrDepartment.name}.
                  </p>
                )}
                {form.formState.errors.departmentId && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.departmentId.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emp-position">Jabatan</Label>
                <Input
                  id="emp-position"
                  placeholder="Software Engineer"
                  {...form.register('position')}
                />
                {form.formState.errors.position && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.position.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Peran Akses</Label>
                <Controller
                  control={form.control}
                  name="role"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(nextRole: 'EMPLOYEE' | 'HR_ADMIN') => {
                        field.onChange(nextRole);
                        if (nextRole === 'HR_ADMIN' && hrDepartment) {
                          form.setValue('departmentId', hrDepartment.id, {
                            shouldValidate: true,
                            shouldDirty: true,
                          });
                        }
                      }}
                    >
                      <SelectTrigger aria-label="Peran Akses">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EMPLOYEE">Karyawan</SelectItem>
                        <SelectItem value="HR_ADMIN">Admin HRD</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emp-joined">Tanggal Bergabung</Label>
                <Input id="emp-joined" type="date" {...form.register('joinedAt')} />
                {form.formState.errors.joinedAt && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.joinedAt.message}
                  </p>
                )}
              </div>

              {editingEmployee && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Status Akun</Label>
                  <Controller
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ACTIVE">Aktif</SelectItem>
                          <SelectItem value="INACTIVE">Nonaktif</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingEmployee ? 'Simpan Perubahan' : 'Buat Akun Karyawan'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Password Confirmation */}
      <AlertDialog open={Boolean(resetTarget)} onOpenChange={(o) => !o && setResetTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset Kata Sandi Karyawan?</AlertDialogTitle>
            <AlertDialogDescription>
              Sistem akan membuat kata sandi sementara baru secara otomatis untuk{' '}
              <strong>{resetTarget?.fullName}</strong> dan mencabut seluruh sesi login aktif mereka.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => resetTarget && resetPasswordMutation.mutate(resetTarget.id)}
            >
              Reset & Buat Kata Sandi Baru
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Soft Delete Confirmation */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Nonaktifkan & Hapus Karyawan?</AlertDialogTitle>
            <AlertDialogDescription>
              Karyawan <strong>{deleteTarget?.fullName}</strong> ({deleteTarget?.employeeCode}) akan
              dinonaktifkan dan tidak dapat login lagi. Seluruh riwayat presensi sebelumnya tetap
              tersimpan untuk keperluan monitoring HRD.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              Ya, Nonaktifkan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <GeneratedPasswordModal
        info={generatedPasswordInfo}
        onClose={() => setGeneratedPasswordInfo(null)}
      />
    </div>
  );
}
