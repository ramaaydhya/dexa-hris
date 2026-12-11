import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  RotateCcw,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import { AttendanceStatusBadge } from '@/components/custom/AttendanceStatusBadge';
import { DataTablePagination } from '@/components/custom/DataTablePagination';
import {
  LightboxPhotoData,
  PhotoLightboxModal,
} from '@/components/custom/PhotoLightboxModal';
import { StatCard } from '@/components/custom/StatCard';
import { Badge } from '@/components/ui/badge';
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
import { apiRequest, apiRequestPaginated, buildQueryString } from '@/lib/api-client';
import { formatDurationMinutes, formatWibShortDate, formatWibTime } from '@/lib/date';
import type {
  AttendanceRecord,
  AttendanceSummaryResponse,
  Department,
} from '@/lib/types';

export function HrMonitoringPage() {
  const [search, setSearch] = React.useState('');
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  const [departmentId, setDepartmentId] = React.useState('ALL');
  const [status, setStatus] = React.useState('ALL');
  const [page, setPage] = React.useState(1);
  const [lightboxPhoto, setLightboxPhoto] = React.useState<LightboxPhotoData | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['attendances', 'summary'],
    queryFn: () => apiRequest<AttendanceSummaryResponse>('/attendances/summary'),
  });

  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiRequest<Department[]>('/departments'),
  });

  const listQuery = useQuery({
    queryKey: ['attendances', 'hr', { search, startDate, endDate, departmentId, status, page }],
    queryFn: () =>
      apiRequestPaginated<AttendanceRecord>(
        `/attendances${buildQueryString({
          search: search.trim(),
          startDate,
          endDate,
          departmentId,
          status,
          page,
          limit: 10,
        })}`,
      ),
  });

  const handleReset = () => {
    setSearch('');
    setStartDate('');
    setEndDate('');
    setDepartmentId('ALL');
    setStatus('ALL');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Monitoring Presensi Karyawan
          </h1>
          <p className="text-sm text-muted-foreground">
            Kontrol presensi WFH seluruh karyawan beserta bukti foto (hanya lihat / view-only).
          </p>
        </div>
        <Badge variant="outline" className="text-xs">
          Mode Kontrol (View-Only)
        </Badge>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Karyawan Aktif"
          value={summaryQuery.data?.activeEmployees ?? '—'}
          subtitle="Total karyawan berstatus aktif"
          icon={<Users className="h-5 w-5" />}
          accentClassName="bg-muted text-muted-foreground"
        />
        <StatCard
          title="Hadir Hari Ini"
          value={summaryQuery.data?.presentToday ?? '—'}
          subtitle={`Belum clock-in: ${summaryQuery.data?.notYetClockedIn ?? '—'}`}
          icon={<UserCheck className="h-5 w-5" />}
          accentClassName="bg-primary/10 text-primary"
        />
        <StatCard
          title="Sudah Clock-Out Hari Ini"
          value={summaryQuery.data?.clockedOutToday ?? '—'}
          subtitle="Presensi lengkap hari ini"
          icon={<CheckCircle2 className="h-5 w-5" />}
          accentClassName="bg-emerald-50 text-emerald-700"
        />
        <StatCard
          title="Tanpa Clock-Out (Lampau)"
          value={summaryQuery.data?.incompletePastCount ?? '—'}
          subtitle="Hari sebelumnya belum clock-out"
          icon={<AlertTriangle className="h-5 w-5" />}
          accentClassName="bg-red-50 text-red-700"
        />
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Filter Presensi</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="space-y-1.5 lg:col-span-2">
              <Label htmlFor="hr-search">Cari Karyawan</Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="hr-search"
                  className="pl-8"
                  placeholder="Nama, NIK, atau email..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hr-start">Dari Tanggal</Label>
              <Input
                id="hr-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hr-end">Sampai Tanggal</Label>
              <Input
                id="hr-end"
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Departemen</Label>
              <Select
                value={departmentId}
                onValueChange={(v) => {
                  setDepartmentId(v);
                  setPage(1);
                }}
              >
                <SelectTrigger>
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
            </div>

            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={status}
                onValueChange={(v) => {
                  setStatus(v);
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
                  <SelectItem value="INCOMPLETE">Tidak Lengkap (Lampau)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="mt-3 flex justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Semua Filter
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Attendance Table */}
      <Card>
        <CardContent className="p-0">
          {listQuery.isLoading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !listQuery.data?.items.length ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              Belum ada data presensi karyawan untuk filter yang dipilih.
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Karyawan</TableHead>
                    <TableHead>Departemen</TableHead>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Clock-In</TableHead>
                    <TableHead>Clock-Out</TableHead>
                    <TableHead>Durasi</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Bukti Foto</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listQuery.data.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="font-medium text-foreground">
                          {item.employee?.fullName || '—'}
                          {item.employee?.deletedAt && (
                            <Badge variant="secondary" className="ml-2 text-[10px]">
                              Nonaktif
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {item.employee?.employeeCode} • {item.employee?.position}
                        </div>
                      </TableCell>
                      <TableCell>{item.employee?.department.name || '—'}</TableCell>
                      <TableCell className="whitespace-nowrap">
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
                                employeeName: item.employee?.fullName || 'Karyawan',
                                employeeCode: item.employee?.employeeCode,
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
                                  employeeName: item.employee?.fullName || 'Karyawan',
                                  employeeCode: item.employee?.employeeCode,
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
              <DataTablePagination meta={listQuery.data.meta} onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>

      <PhotoLightboxModal photo={lightboxPhoto} onClose={() => setLightboxPhoto(null)} />
    </div>
  );
}
