import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Loader2,
  LogIn,
  LogOut,
  Clock,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { AttendanceStatusBadge } from '@/components/custom/AttendanceStatusBadge';
import { PhotoCaptureInput } from '@/components/custom/PhotoCaptureInput';
import {
  LightboxPhotoData,
  PhotoLightboxModal,
} from '@/components/custom/PhotoLightboxModal';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { useAuth } from '@/features/auth/auth-context';
import { ApiError, apiRequest, apiRequestPaginated } from '@/lib/api-client';
import { formatDurationMinutes, formatWibShortDate, formatWibTime } from '@/lib/date';
import type {
  AttendanceRecord,
  TodayAttendanceResponse,
} from '@/lib/types';

export function AttendancePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [photoFile, setPhotoFile] = React.useState<File | null>(null);
  const [photoError, setPhotoError] = React.useState<string | undefined>();
  const [notes, setNotes] = React.useState('');
  const [lightboxPhoto, setLightboxPhoto] = React.useState<LightboxPhotoData | null>(null);

  const todayQuery = useQuery({
    queryKey: ['attendances', 'today'],
    queryFn: () => apiRequest<TodayAttendanceResponse>('/attendances/today'),
  });

  const recentQuery = useQuery({
    queryKey: ['attendances', 'me', 'recent'],
    queryFn: () => apiRequestPaginated<AttendanceRecord>('/attendances/me?page=1&limit=5'),
  });

  const clockInMutation = useMutation({
    mutationFn: async () => {
      if (!photoFile) throw new Error('Foto bukti WFH wajib diunggah.');
      const formData = new FormData();
      formData.append('photo', photoFile);
      if (notes.trim()) formData.append('notes', notes.trim());
      return apiRequest<AttendanceRecord>('/attendances/clock-in', {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: () => {
      toast.success('Clock-In WFH berhasil dicatat! Jangan lupa melakukan Clock-Out.');
      setPhotoFile(null);
      setNotes('');
      setPhotoError(undefined);
      void queryClient.invalidateQueries({ queryKey: ['attendances'] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal mencatat Clock-In.');
    },
  });

  const clockOutMutation = useMutation({
    mutationFn: async () => {
      if (!photoFile) throw new Error('Foto bukti WFH wajib diunggah saat Clock-Out.');
      const formData = new FormData();
      formData.append('photo', photoFile);
      if (notes.trim()) formData.append('notes', notes.trim());
      return apiRequest<AttendanceRecord>('/attendances/clock-out', {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: () => {
      toast.success('Clock-Out WFH berhasil dicatat. Presensi hari ini telah lengkap!');
      setPhotoFile(null);
      setNotes('');
      setPhotoError(undefined);
      void queryClient.invalidateQueries({ queryKey: ['attendances'] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal mencatat Clock-Out.');
    },
  });

  const todayRecord = todayQuery.data?.record ?? null;
  const isClockedInOnly = Boolean(todayRecord && !todayRecord.clockOutAt);
  const isCompletedToday = Boolean(todayRecord && todayRecord.clockOutAt);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoFile) {
      setPhotoError(
        isClockedInOnly
          ? 'Foto bukti WFH wajib diunggah untuk melakukan Clock-Out.'
          : 'Foto bukti WFH wajib diunggah untuk melakukan Clock-In.',
      );
      return;
    }
    setPhotoError(undefined);
    if (isClockedInOnly) {
      clockOutMutation.mutate();
    } else {
      clockInMutation.mutate();
    }
  };

  const isSubmitting = clockInMutation.isPending || clockOutMutation.isPending;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Presensi WFH Hari Ini</h1>
        <p className="text-sm text-muted-foreground">
          Catat kehadiran masuk dan pulang kerja dari rumah disertai bukti foto.
        </p>
      </div>

      {isClockedInOnly && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Clock-Out Wajib Dilakukan</p>
            <p className="text-amber-900/90">
              Anda sudah melakukan Clock-In pukul{' '}
              <strong>{formatWibTime(todayRecord?.clockInAt)}</strong>. Jangan lupa mengunggah foto
              bukti dan melakukan Clock-Out sebelum hari kerja berakhir agar presensi berstatus
              Lengkap.
            </p>
          </div>
        </div>
      )}

      {todayQuery.isLoading ? (
        <Card>
          <CardContent className="p-6 space-y-4">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-44 w-full" />
          </CardContent>
        </Card>
      ) : isCompletedToday && todayRecord ? (
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                <div>
                  <CardTitle className="text-emerald-950">Presensi Hari Ini Lengkap</CardTitle>
                  <CardDescription className="text-emerald-800">
                    Terima kasih! Clock-In dan Clock-Out Anda hari ini telah tercatat.
                  </CardDescription>
                </div>
              </div>
              <AttendanceStatusBadge status={todayRecord.status} />
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-md border border-emerald-200 bg-white p-4">
              <p className="text-xs font-medium text-muted-foreground">Jam Clock-In</p>
              <p className="mt-1 text-lg font-bold">{formatWibTime(todayRecord.clockInAt)}</p>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0 mt-1 text-xs"
                onClick={() =>
                  setLightboxPhoto({
                    url: todayRecord.clockInPhotoUrl,
                    kindLabel: 'Foto Clock-In',
                    employeeName: user?.fullName || 'Saya',
                    employeeCode: user?.employeeCode,
                    attendanceDate: todayRecord.attendanceDate,
                    timestampIso: todayRecord.clockInAt,
                  })
                }
              >
                <Eye className="h-3.5 w-3.5 mr-1" />
                Lihat Foto Clock-In
              </Button>
            </div>
            <div className="rounded-md border border-emerald-200 bg-white p-4">
              <p className="text-xs font-medium text-muted-foreground">Jam Clock-Out</p>
              <p className="mt-1 text-lg font-bold">{formatWibTime(todayRecord.clockOutAt)}</p>
              {todayRecord.clockOutPhotoUrl && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0 mt-1 text-xs"
                  onClick={() =>
                    setLightboxPhoto({
                      url: todayRecord.clockOutPhotoUrl!,
                      kindLabel: 'Foto Clock-Out',
                      employeeName: user?.fullName || 'Saya',
                      employeeCode: user?.employeeCode,
                      attendanceDate: todayRecord.attendanceDate,
                      timestampIso: todayRecord.clockOutAt,
                    })
                  }
                >
                  <Eye className="h-3.5 w-3.5 mr-1" />
                  Lihat Foto Clock-Out
                </Button>
              )}
            </div>
            <div className="rounded-md border border-emerald-200 bg-white p-4">
              <p className="text-xs font-medium text-muted-foreground">Total Durasi Kerja</p>
              <p className="mt-1 text-lg font-bold">
                {formatDurationMinutes(todayRecord.durationMinutes)}
              </p>
              {todayRecord.notes && (
                <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                  Catatan: {todayRecord.notes}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>
                  {isClockedInOnly ? 'Formulir Clock-Out WFH (Wajib)' : 'Formulir Clock-In WFH'}
                </CardTitle>
                <CardDescription>
                  {isClockedInOnly
                    ? `Clock-In tercatat pada ${formatWibTime(todayRecord?.clockInAt)}. Unggah foto bukti WFH untuk menyelesaikan presensi hari ini.`
                    : 'Unggah foto bukti bekerja dari rumah. Tanggal dan waktu akan dicatat otomatis oleh server.'}
                </CardDescription>
              </div>
              {todayRecord ? (
                <AttendanceStatusBadge status={todayRecord.status} />
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  Belum Clock-In
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              <PhotoCaptureInput
                value={photoFile}
                onChange={(f) => {
                  setPhotoFile(f);
                  if (f) setPhotoError(undefined);
                }}
                label={isClockedInOnly ? 'Foto Bukti Clock-Out WFH' : 'Foto Bukti Clock-In WFH'}
                disabled={isSubmitting}
                error={photoError}
              />

              <div className="space-y-1.5">
                <Label htmlFor="attendance-notes">Catatan Aktivitas (Opsional)</Label>
                <Textarea
                  id="attendance-notes"
                  placeholder={
                    isClockedInOnly
                      ? 'Ringkasan pekerjaan yang telah diselesaikan hari ini...'
                      : 'Rencana aktivitas kerja WFH hari ini...'
                  }
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={500}
                  disabled={isSubmitting}
                />
              </div>

              <div className="flex items-center justify-end gap-3">
                {isClockedInOnly && todayRecord && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setLightboxPhoto({
                        url: todayRecord.clockInPhotoUrl,
                        kindLabel: 'Foto Clock-In',
                        employeeName: user?.fullName || 'Saya',
                        employeeCode: user?.employeeCode,
                        attendanceDate: todayRecord.attendanceDate,
                        timestampIso: todayRecord.clockInAt,
                      })
                    }
                  >
                    <Eye className="h-4 w-4" />
                    Lihat Foto Clock-In
                  </Button>
                )}

                <Button type="submit" size="lg" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Menyimpan Presensi...
                    </>
                  ) : isClockedInOnly ? (
                    <>
                      <LogOut className="h-4 w-4" />
                      Submit Clock-Out WFH
                    </>
                  ) : (
                    <>
                      <LogIn className="h-4 w-4" />
                      Submit Clock-In WFH
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Recent 5 records */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Riwayat Presensi Terakhir</CardTitle>
            <CardDescription>5 catatan presensi WFH terbaru Anda.</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/attendance/history">Lihat Semua</Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {recentQuery.isLoading ? (
            <div className="p-6 space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !recentQuery.data?.items.length ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              Belum ada riwayat presensi.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Clock-In</TableHead>
                  <TableHead>Clock-Out</TableHead>
                  <TableHead>Durasi</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Bukti Foto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentQuery.data.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">
                      {formatWibShortDate(item.attendanceDate)}
                    </TableCell>
                    <TableCell>{formatWibTime(item.clockInAt)}</TableCell>
                    <TableCell>{formatWibTime(item.clockOutAt)}</TableCell>
                    <TableCell>{formatDurationMinutes(item.durationMinutes)}</TableCell>
                    <TableCell>
                      <AttendanceStatusBadge status={item.status} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() =>
                            setLightboxPhoto({
                              url: item.clockInPhotoUrl,
                              kindLabel: 'Foto Clock-In',
                              employeeName: user?.fullName || 'Saya',
                              employeeCode: user?.employeeCode,
                              attendanceDate: item.attendanceDate,
                              timestampIso: item.clockInAt,
                            })
                          }
                        >
                          <Eye className="h-3.5 w-3.5" />
                          In
                        </Button>
                        {item.clockOutPhotoUrl && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() =>
                              setLightboxPhoto({
                                url: item.clockOutPhotoUrl!,
                                kindLabel: 'Foto Clock-Out',
                                employeeName: user?.fullName || 'Saya',
                                employeeCode: user?.employeeCode,
                                attendanceDate: item.attendanceDate,
                                timestampIso: item.clockOutAt,
                              })
                            }
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Out
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <PhotoLightboxModal photo={lightboxPhoto} onClose={() => setLightboxPhoto(null)} />
    </div>
  );
}
