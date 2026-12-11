import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, RotateCcw } from 'lucide-react';
import { AttendanceStatusBadge } from '@/components/custom/AttendanceStatusBadge';
import { DataTablePagination } from '@/components/custom/DataTablePagination';
import {
  LightboxPhotoData,
  PhotoLightboxModal,
} from '@/components/custom/PhotoLightboxModal';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { useAuth } from '@/features/auth/auth-context';
import { apiRequestPaginated, buildQueryString } from '@/lib/api-client';
import { formatDurationMinutes, formatWibShortDate, formatWibTime } from '@/lib/date';
import type { AttendanceRecord } from '@/lib/types';

export function AttendanceHistoryPage() {
  const { user } = useAuth();
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  const [status, setStatus] = React.useState('ALL');
  const [page, setPage] = React.useState(1);
  const [lightboxPhoto, setLightboxPhoto] = React.useState<LightboxPhotoData | null>(null);

  const query = useQuery({
    queryKey: ['attendances', 'me', { startDate, endDate, status, page }],
    queryFn: () =>
      apiRequestPaginated<AttendanceRecord>(
        `/attendances/me${buildQueryString({
          startDate,
          endDate,
          status,
          page,
          limit: 10,
        })}`,
      ),
  });

  const handleReset = () => {
    setStartDate('');
    setEndDate('');
    setStatus('ALL');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Riwayat Presensi Saya</h1>
        <p className="text-sm text-muted-foreground">
          Seluruh catatan presensi WFH Anda beserta foto bukti yang telah diunggah.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Filter Riwayat</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div className="space-y-1.5">
              <Label htmlFor="my-start-date">Dari Tanggal</Label>
              <Input
                id="my-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="my-end-date">Sampai Tanggal</Label>
              <Input
                id="my-end-date"
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status Presensi</Label>
              <Select
                value={status}
                onValueChange={(val) => {
                  setStatus(val);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Semua Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Status</SelectItem>
                  <SelectItem value="COMPLETED">Lengkap</SelectItem>
                  <SelectItem value="CLOCKED_IN">Belum Clock-Out (Hari Ini)</SelectItem>
                  <SelectItem value="INCOMPLETE">Tidak Lengkap (Tanpa Clock-Out)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Button type="button" variant="outline" onClick={handleReset} className="w-full">
                <RotateCcw className="h-4 w-4" />
                Reset Filter
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !query.data?.items.length ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              Tidak ada data presensi yang sesuai dengan filter.
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Clock-In</TableHead>
                    <TableHead>Clock-Out</TableHead>
                    <TableHead>Durasi</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Bukti Foto</TableHead>
                    <TableHead>Catatan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium whitespace-nowrap">
                        {formatWibShortDate(item.attendanceDate)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatWibTime(item.clockInAt)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatWibTime(item.clockOutAt)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatDurationMinutes(item.durationMinutes)}
                      </TableCell>
                      <TableCell>
                        <AttendanceStatusBadge status={item.status} />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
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
                            Masuk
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
                              Keluar
                            </Button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-muted-foreground">
                        {item.notes || '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <DataTablePagination meta={query.data.meta} onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>

      <PhotoLightboxModal photo={lightboxPhoto} onClose={() => setLightboxPhoto(null)} />
    </div>
  );
}
