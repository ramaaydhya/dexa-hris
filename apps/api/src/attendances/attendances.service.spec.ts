import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '@prisma/client';
import { Readable } from 'stream';
import {
  AttendancesService,
  computeAttendanceStatus,
} from './attendances.service';
import { AttendanceDerivedStatus } from './dto/query-attendances.dto';

const SAMPLE_FILE = {
  buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]),
  mimetype: 'image/png',
  size: 12,
};

describe('AttendancesService', () => {
  const mockPrisma = {
    attendance: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  const mockStorage = {
    saveImage: jest.fn(),
    getReadStream: jest.fn(),
    delete: jest.fn(),
  };

  const mockConfig = {
    get: (key: string) => (key === 'APP_TIMEZONE' ? 'Asia/Jakarta' : undefined),
  } as ConfigService;

  let service: AttendancesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AttendancesService(mockPrisma as any, mockConfig, mockStorage as any);
  });

  it('computes COMPLETED, CLOCKED_IN, and INCOMPLETE derived statuses accurately', () => {
    expect(computeAttendanceStatus('2026-12-08', new Date(), '2026-12-08')).toBe(
      AttendanceDerivedStatus.COMPLETED,
    );
    expect(computeAttendanceStatus('2026-12-08', null, '2026-12-08')).toBe(
      AttendanceDerivedStatus.CLOCKED_IN,
    );
    expect(computeAttendanceStatus('2026-12-07', null, '2026-12-08')).toBe(
      AttendanceDerivedStatus.INCOMPLETE,
    );
  });

  it('requires a photo on clock-in and rejects duplicate clock-in', async () => {
    await expect(service.clockIn('emp-1', undefined, {})).rejects.toThrow(BadRequestException);

    mockPrisma.attendance.findUnique.mockResolvedValue({ id: 'att-1' });
    await expect(service.clockIn('emp-1', SAMPLE_FILE, {})).rejects.toThrow(ConflictException);
  });

  it('requires a mandatory photo on clock-out, requires prior clock-in, and rejects duplicate clock-out', async () => {
    await expect(service.clockOut('emp-1', undefined, {})).rejects.toThrow(BadRequestException);

    mockPrisma.attendance.findUnique.mockResolvedValue(null);
    await expect(service.clockOut('emp-1', SAMPLE_FILE, {})).rejects.toThrow(BadRequestException);

    mockPrisma.attendance.findUnique.mockResolvedValue({
      id: 'att-1',
      clockOutAt: new Date(),
    });
    await expect(service.clockOut('emp-1', SAMPLE_FILE, {})).rejects.toThrow(ConflictException);
  });

  it('enforces photo authorization so only owner or HR_ADMIN can view proof photos', async () => {
    mockPrisma.attendance.findUnique.mockResolvedValue({
      id: 'att-1',
      employeeId: 'emp-owner',
      clockInPhotoPath: 'attendances/2026-12/photo.png',
      clockOutPhotoPath: null,
    });
    mockStorage.getReadStream.mockResolvedValue({
      stream: Readable.from(Buffer.from('img')),
      mimeType: 'image/png',
    });

    // Different employee -> 403
    await expect(
      service.getPhotoStream('att-1', 'clock-in', {
        id: 'emp-other',
        employeeCode: 'EMP-009',
        fullName: 'Other',
        email: 'other@dexahris.local',
        role: Role.EMPLOYEE,
        mustChangePassword: false,
      }),
    ).rejects.toThrow(ForbiddenException);

    // Owner -> allowed
    const ownerRes = await service.getPhotoStream('att-1', 'clock-in', {
      id: 'emp-owner',
      employeeCode: 'EMP-002',
      fullName: 'Owner',
      email: 'owner@dexahris.local',
      role: Role.EMPLOYEE,
      mustChangePassword: false,
    });
    expect(ownerRes.mimeType).toBe('image/png');

    // HR Admin -> allowed
    const hrRes = await service.getPhotoStream('att-1', 'clock-in', {
      id: 'hr-1',
      employeeCode: 'EMP-001',
      fullName: 'HR Admin',
      email: 'hr@dexahris.local',
      role: Role.HR_ADMIN,
      mustChangePassword: false,
    });
    expect(hrRes.mimeType).toBe('image/png');
  });
});
