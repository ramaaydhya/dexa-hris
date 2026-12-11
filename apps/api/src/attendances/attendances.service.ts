import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmployeeStatus, Prisma, Role } from '@prisma/client';
import { getRequiredConfig } from '../common/config/env.validation';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import {
  formatDateOnly,
  getDateStringInTimezone,
  parseDateOnly,
} from '../common/utils/timezone.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  STORAGE_SERVICE,
  StorageService,
  UploadedImageInput,
} from '../storage/storage.interface';
import { ClockInDto } from './dto/clock-in.dto';
import { ClockOutDto } from './dto/clock-out.dto';
import {
  AttendanceDerivedStatus,
  QueryHrAttendancesDto,
  QueryMyAttendancesDto,
} from './dto/query-attendances.dto';

export function computeAttendanceStatus(
  attendanceDateStr: string,
  clockOutAt: Date | null,
  todayWibStr: string,
): AttendanceDerivedStatus {
  if (clockOutAt !== null) {
    return AttendanceDerivedStatus.COMPLETED;
  }
  if (attendanceDateStr < todayWibStr) {
    return AttendanceDerivedStatus.INCOMPLETE;
  }
  return AttendanceDerivedStatus.CLOCKED_IN;
}

const ATTENDANCE_WITH_EMPLOYEE_INCLUDE = {
  employee: {
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      email: true,
      position: true,
      status: true,
      deletedAt: true,
      department: {
        select: {
          id: true,
          code: true,
          name: true,
        },
      },
    },
  },
} as const;

@Injectable()
export class AttendancesService {
  private readonly timeZone: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Inject(STORAGE_SERVICE) private readonly storageService: StorageService,
  ) {
    this.timeZone = getRequiredConfig(this.configService, 'APP_TIMEZONE');
  }

  async getToday(employeeId: string) {
    const now = new Date();
    const todayStr = getDateStringInTimezone(now, this.timeZone);
    const attendanceDate = parseDateOnly(todayStr);

    const record = await this.prisma.attendance.findUnique({
      where: {
        employeeId_attendanceDate: {
          employeeId,
          attendanceDate,
        },
      },
    });

    return {
      serverTime: now.toISOString(),
      timeZone: this.timeZone,
      attendanceDate: todayStr,
      record: record ? this.serializeRecord(record, todayStr) : null,
    };
  }

  async clockIn(employeeId: string, file: UploadedImageInput | undefined, dto: ClockInDto) {
    if (!file) {
      throw new BadRequestException('Foto bukti WFH wajib diunggah saat clock-in.');
    }

    const now = new Date();
    const todayStr = getDateStringInTimezone(now, this.timeZone);
    const attendanceDate = parseDateOnly(todayStr);

    const existing = await this.prisma.attendance.findUnique({
      where: {
        employeeId_attendanceDate: {
          employeeId,
          attendanceDate,
        },
      },
    });

    if (existing) {
      throw new ConflictException('Anda sudah melakukan clock-in hari ini.');
    }

    const stored = await this.storageService.saveImage(file, 'attendances');

    try {
      const created = await this.prisma.attendance.create({
        data: {
          employeeId,
          attendanceDate,
          clockInAt: now,
          clockInPhotoPath: stored.key,
          notes: dto.notes ?? null,
        },
      });

      return this.serializeRecord(created, todayStr);
    } catch (error) {
      await this.storageService.delete(stored.key);
      throw error;
    }
  }

  async clockOut(employeeId: string, file: UploadedImageInput | undefined, dto: ClockOutDto) {
    if (!file) {
      throw new BadRequestException('Foto bukti WFH wajib diunggah saat clock-out.');
    }

    const now = new Date();
    const todayStr = getDateStringInTimezone(now, this.timeZone);
    const attendanceDate = parseDateOnly(todayStr);

    const existing = await this.prisma.attendance.findUnique({
      where: {
        employeeId_attendanceDate: {
          employeeId,
          attendanceDate,
        },
      },
    });

    if (!existing) {
      throw new BadRequestException('Anda belum melakukan clock-in hari ini.');
    }

    if (existing.clockOutAt !== null) {
      throw new ConflictException('Anda sudah melakukan clock-out hari ini.');
    }

    const stored = await this.storageService.saveImage(file, 'attendances');

    let updatedNotes = existing.notes;
    if (dto.notes) {
      updatedNotes = existing.notes
        ? `${existing.notes} | Clock-Out: ${dto.notes}`
        : dto.notes;
    }

    try {
      const updated = await this.prisma.attendance.update({
        where: { id: existing.id },
        data: {
          clockOutAt: now,
          clockOutPhotoPath: stored.key,
          notes: updatedNotes,
        },
      });

      return this.serializeRecord(updated, todayStr);
    } catch (error) {
      await this.storageService.delete(stored.key);
      throw error;
    }
  }

  async findMine(employeeId: string, query: QueryMyAttendancesDto) {
    const todayStr = getDateStringInTimezone(new Date(), this.timeZone);
    const andConditions: Prisma.AttendanceWhereInput[] = [{ employeeId }];

    this.applyDateAndStatusFilters(andConditions, query, todayStr);

    const where: Prisma.AttendanceWhereInput = { AND: andConditions };
    const { page, limit } = query;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.attendance.findMany({
        where,
        orderBy: [{ attendanceDate: 'desc' }, { clockInAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.attendance.count({ where }),
    ]);

    return {
      items: items.map((item) => this.serializeRecord(item, todayStr)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findAllForHr(query: QueryHrAttendancesDto) {
    const todayStr = getDateStringInTimezone(new Date(), this.timeZone);
    const andConditions: Prisma.AttendanceWhereInput[] = [];

    this.applyDateAndStatusFilters(andConditions, query, todayStr);

    if (query.departmentId) {
      andConditions.push({
        employee: { departmentId: query.departmentId },
      });
    }

    if (query.search?.trim()) {
      const q = query.search.trim();
      andConditions.push({
        employee: {
          OR: [
            { fullName: { contains: q, mode: 'insensitive' } },
            { employeeCode: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
          ],
        },
      });
    }

    const where: Prisma.AttendanceWhereInput =
      andConditions.length > 0 ? { AND: andConditions } : {};
    const { page, limit } = query;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.attendance.findMany({
        where,
        include: ATTENDANCE_WITH_EMPLOYEE_INCLUDE,
        orderBy: [{ attendanceDate: 'desc' }, { clockInAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.attendance.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        ...this.serializeRecord(item, todayStr),
        employee: item.employee,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getSummary(dateStr?: string) {
    const todayStr = getDateStringInTimezone(new Date(), this.timeZone);
    const targetDateStr = dateStr || todayStr;
    const targetDate = parseDateOnly(targetDateStr);
    const todayDate = parseDateOnly(todayStr);

    const [activeEmployees, presentOnDate, clockedOutOnDate, incompletePastCount] =
      await this.prisma.$transaction([
        this.prisma.employee.count({
          where: { deletedAt: null, status: EmployeeStatus.ACTIVE },
        }),
        this.prisma.attendance.count({
          where: { attendanceDate: targetDate },
        }),
        this.prisma.attendance.count({
          where: { attendanceDate: targetDate, clockOutAt: { not: null } },
        }),
        this.prisma.attendance.count({
          where: {
            attendanceDate: { lt: todayDate },
            clockOutAt: null,
          },
        }),
      ]);

    return {
      date: targetDateStr,
      activeEmployees,
      presentToday: presentOnDate,
      clockedOutToday: clockedOutOnDate,
      notYetClockedIn: Math.max(0, activeEmployees - presentOnDate),
      incompletePastCount,
    };
  }

  async getPhotoStream(
    attendanceId: string,
    kind: string,
    user: AuthenticatedUser,
  ) {
    if (kind !== 'clock-in' && kind !== 'clock-out') {
      throw new BadRequestException('Jenis foto harus clock-in atau clock-out.');
    }

    const attendance = await this.prisma.attendance.findUnique({
      where: { id: attendanceId },
      select: {
        id: true,
        employeeId: true,
        clockInPhotoPath: true,
        clockOutPhotoPath: true,
      },
    });

    if (!attendance) {
      throw new NotFoundException('Data presensi tidak ditemukan.');
    }

    if (user.role !== Role.HR_ADMIN && attendance.employeeId !== user.id) {
      throw new ForbiddenException('Anda tidak memiliki izin untuk melihat foto presensi ini.');
    }

    const photoKey =
      kind === 'clock-in' ? attendance.clockInPhotoPath : attendance.clockOutPhotoPath;

    if (!photoKey) {
      throw new NotFoundException('Foto presensi belum tersedia.');
    }

    return this.storageService.getReadStream(photoKey);
  }

  private applyDateAndStatusFilters(
    andConditions: Prisma.AttendanceWhereInput[],
    query: QueryMyAttendancesDto,
    todayStr: string,
  ) {
    if (query.startDate) {
      andConditions.push({
        attendanceDate: { gte: parseDateOnly(query.startDate) },
      });
    }
    if (query.endDate) {
      andConditions.push({
        attendanceDate: { lte: parseDateOnly(query.endDate) },
      });
    }

    if (query.status === AttendanceDerivedStatus.COMPLETED) {
      andConditions.push({ clockOutAt: { not: null } });
    } else if (query.status === AttendanceDerivedStatus.CLOCKED_IN) {
      andConditions.push({
        clockOutAt: null,
        attendanceDate: parseDateOnly(todayStr),
      });
    } else if (query.status === AttendanceDerivedStatus.INCOMPLETE) {
      andConditions.push({
        clockOutAt: null,
        attendanceDate: { lt: parseDateOnly(todayStr) },
      });
    }
  }

  private serializeRecord(
    record: {
      id: string;
      employeeId: string;
      attendanceDate: Date;
      clockInAt: Date;
      clockInPhotoPath: string;
      clockOutAt: Date | null;
      clockOutPhotoPath: string | null;
      notes: string | null;
      createdAt: Date;
      updatedAt: Date;
    },
    todayWibStr: string,
  ) {
    const attendanceDateStr = formatDateOnly(record.attendanceDate);
    const status = computeAttendanceStatus(attendanceDateStr, record.clockOutAt, todayWibStr);
    const durationMinutes = record.clockOutAt
      ? Math.max(0, Math.round((record.clockOutAt.getTime() - record.clockInAt.getTime()) / 60000))
      : null;

    return {
      id: record.id,
      employeeId: record.employeeId,
      attendanceDate: attendanceDateStr,
      clockInAt: record.clockInAt.toISOString(),
      clockInPhotoUrl: `/api/attendances/${record.id}/photo/clock-in`,
      clockOutAt: record.clockOutAt ? record.clockOutAt.toISOString() : null,
      clockOutPhotoUrl: record.clockOutPhotoPath
        ? `/api/attendances/${record.id}/photo/clock-out`
        : null,
      status,
      durationMinutes,
      notes: record.notes,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }
}
