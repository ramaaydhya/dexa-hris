import { ApiProperty } from '@nestjs/swagger';
import { EmployeeStatus } from '@prisma/client';
import { DepartmentSummaryDto } from '../../common/dto/api-response.dto';
import { AttendanceDerivedStatus } from './query-attendances.dto';

export class AttendanceRecordDto {
  @ApiProperty({ format: 'uuid', example: 'f8e7d6c5-b4a3-4210-9876-543210fedcba' })
  id!: string;

  @ApiProperty({ format: 'uuid', example: 'c4a2e6d1-3f2b-4a8e-9b1c-1234567890ab' })
  employeeId!: string;

  @ApiProperty({ example: '2026-12-08', description: 'Tanggal kalender WIB (YYYY-MM-DD)' })
  attendanceDate!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-08T01:30:00.000Z' })
  clockInAt!: string;

  @ApiProperty({ example: '/api/attendances/f8e7d6c5-b4a3-4210-9876-543210fedcba/photo/clock-in' })
  clockInPhotoUrl!: string;

  @ApiProperty({ format: 'date-time', nullable: true, example: '2026-12-08T10:15:00.000Z' })
  clockOutAt!: string | null;

  @ApiProperty({
    nullable: true,
    example: '/api/attendances/f8e7d6c5-b4a3-4210-9876-543210fedcba/photo/clock-out',
  })
  clockOutPhotoUrl!: string | null;

  @ApiProperty({ enum: AttendanceDerivedStatus, example: AttendanceDerivedStatus.COMPLETED })
  status!: AttendanceDerivedStatus;

  @ApiProperty({ nullable: true, example: 525, description: 'Durasi kerja dalam menit' })
  durationMinutes!: number | null;

  @ApiProperty({ nullable: true, example: 'WFH — menyelesaikan modul laporan' })
  notes!: string | null;

  @ApiProperty({ format: 'date-time', example: '2026-12-08T01:30:00.000Z' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-08T10:15:00.000Z' })
  updatedAt!: string;
}

export class AttendanceEmployeeSnapshotDto {
  @ApiProperty({ format: 'uuid', example: 'c4a2e6d1-3f2b-4a8e-9b1c-1234567890ab' })
  id!: string;

  @ApiProperty({ example: 'EMP-002' })
  employeeCode!: string;

  @ApiProperty({ example: 'Budi Santoso' })
  fullName!: string;

  @ApiProperty({ example: 'budi@dexahris.local' })
  email!: string;

  @ApiProperty({ example: 'Software Engineer' })
  position!: string;

  @ApiProperty({ enum: EmployeeStatus, example: EmployeeStatus.ACTIVE })
  status!: EmployeeStatus;

  @ApiProperty({ format: 'date-time', nullable: true, example: null })
  deletedAt!: string | null;

  @ApiProperty({ type: DepartmentSummaryDto })
  department!: DepartmentSummaryDto;
}

export class HrAttendanceRecordDto extends AttendanceRecordDto {
  @ApiProperty({ type: AttendanceEmployeeSnapshotDto })
  employee!: AttendanceEmployeeSnapshotDto;
}

export class TodayAttendanceResponseDto {
  @ApiProperty({ format: 'date-time', example: '2026-12-08T01:32:15.000Z' })
  serverTime!: string;

  @ApiProperty({ example: 'Asia/Jakarta' })
  timeZone!: string;

  @ApiProperty({ example: '2026-12-08', description: 'Tanggal hari ini dalam WIB (YYYY-MM-DD)' })
  attendanceDate!: string;

  @ApiProperty({ type: AttendanceRecordDto, nullable: true })
  record!: AttendanceRecordDto | null;
}

export class AttendanceSummaryResponseDto {
  @ApiProperty({ example: '2026-12-08' })
  date!: string;

  @ApiProperty({ example: 5 })
  activeEmployees!: number;

  @ApiProperty({ example: 4 })
  presentToday!: number;

  @ApiProperty({ example: 2 })
  clockedOutToday!: number;

  @ApiProperty({ example: 1 })
  notYetClockedIn!: number;

  @ApiProperty({ example: 1, description: 'Jumlah presensi hari sebelumnya yang belum clock-out' })
  incompletePastCount!: number;
}
