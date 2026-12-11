import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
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
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { AUTH_ME_QUERY_KEY, useAuth } from '@/features/auth/auth-context';
import { ApiError, apiRequest, apiRequestEnvelope } from '@/lib/api-client';
import type { Department } from '@/lib/types';

const departmentSchema = z.object({
  code: z.string().trim().min(1, 'Kode departemen wajib diisi.').max(20),
  name: z.string().trim().min(1, 'Nama departemen wajib diisi.').max(100),
  description: z.string().trim().max(255).optional().or(z.literal('')),
});

type DepartmentFormValues = z.infer<typeof departmentSchema>;

export function DepartmentsPage() {
  const { user: currentUser, setUser } = useAuth();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Department | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Department | null>(null);

  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiRequest<Department[]>('/departments'),
  });

  const form = useForm<DepartmentFormValues>({
    resolver: zodResolver(departmentSchema),
    defaultValues: { code: '', name: '', description: '' },
  });

  const openCreate = () => {
    setEditing(null);
    form.reset({ code: '', name: '', description: '' });
    setFormOpen(true);
  };

  const openEdit = (dept: Department) => {
    setEditing(dept);
    form.reset({
      code: dept.code,
      name: dept.name,
      description: dept.description || '',
    });
    setFormOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: (values: DepartmentFormValues) => {
      const payload = {
        code: values.code,
        name: values.name,
        description: values.description || undefined,
      };
      if (editing) {
        return apiRequest<Department>(`/departments/${editing.id}`, {
          method: 'PATCH',
          body: payload,
        });
      }
      return apiRequest<Department>('/departments', {
        method: 'POST',
        body: payload,
      });
    },
    onSuccess: (saved) => {
      setFormOpen(false);
      toast.success(
        editing ? 'Departemen berhasil diperbarui.' : 'Departemen baru berhasil ditambahkan.',
      );
      if (currentUser && saved.id === currentUser.department.id) {
        setUser({
          ...currentUser,
          department: {
            id: saved.id,
            code: saved.code,
            name: saved.name,
          },
        });
        void queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
      }
      void queryClient.invalidateQueries({ queryKey: ['departments'] });
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menyimpan departemen.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequestEnvelope<null>(`/departments/${id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      setDeleteTarget(null);
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
    onError: (err) => {
      setDeleteTarget(null);
      toast.error(err instanceof ApiError ? err.message : 'Gagal menghapus departemen.');
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Data Departemen</h1>
          <p className="text-sm text-muted-foreground">
            Kelola daftar departemen perusahaan untuk pengelompokan data karyawan.
          </p>
        </div>
        <Button type="button" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Tambah Departemen
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {departmentsQuery.isLoading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !departmentsQuery.data?.length ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              Belum ada data departemen.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode</TableHead>
                  <TableHead>Nama Departemen</TableHead>
                  <TableHead>Deskripsi</TableHead>
                  <TableHead>Karyawan Aktif</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {departmentsQuery.data.map((dept) => (
                  <TableRow key={dept.id}>
                    <TableCell>
                      <Badge variant="outline" className="font-mono">
                        {dept.code}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-medium">{dept.name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {dept.description || '—'}
                    </TableCell>
                    <TableCell>
                      <span className="font-semibold">{dept.activeEmployeeCount}</span>
                      <span className="text-xs text-muted-foreground">
                        {' '}
                        (total: {dept.totalEmployeeCount})
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="Edit Departemen"
                          onClick={() => openEdit(dept)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="Hapus Departemen"
                          onClick={() => setDeleteTarget(dept)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Departemen' : 'Tambah Departemen Baru'}</DialogTitle>
            <DialogDescription>
              Kode dan nama departemen harus bersifat unik.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="dept-code">Kode Departemen</Label>
              <Input id="dept-code" placeholder="IT" {...form.register('code')} />
              {form.formState.errors.code && (
                <p className="text-xs text-destructive">{form.formState.errors.code.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dept-name">Nama Departemen</Label>
              <Input id="dept-name" placeholder="Information Technology" {...form.register('name')} />
              {form.formState.errors.name && (
                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dept-desc">Deskripsi (Opsional)</Label>
              <Textarea id="dept-desc" placeholder="Deskripsi singkat..." {...form.register('description')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Departemen?</AlertDialogTitle>
            <AlertDialogDescription>
              Anda akan menghapus departemen <strong>{deleteTarget?.name}</strong>. Penghapusan
              hanya diperbolehkan jika tidak ada karyawan yang terhubung dengan departemen ini.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              Ya, Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
