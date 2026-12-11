import { BadRequestException } from '@nestjs/common';
import { EmployeeStatus, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { EmployeeStatusFilter } from './dto/query-employees.dto';
import { EmployeesService } from './employees.service';

describe('EmployeesService', () => {
  jest.setTimeout(20000);

  const mockDepartmentsService = {
    findById: jest.fn(),
    findHrDepartment: jest.fn(),
  };

  const mockPrisma = {
    employee: {
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    refreshToken: {
      updateMany: jest.fn(),
    },
    $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };

  let service: EmployeesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new EmployeesService(mockPrisma as any, mockDepartmentsService as any);
  });

  it('auto-generates a strong temporary password and sets mustChangePassword=true on create', async () => {
    mockDepartmentsService.findById.mockResolvedValue({ id: 'dept-1', code: 'ENG', name: 'Engineering' });
    mockPrisma.employee.create.mockImplementation(async ({ data }) => ({
      id: 'emp-new',
      ...data,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      department: { id: 'dept-1', code: 'ENG', name: 'Engineering' },
    }));

    const result = await service.create({
      employeeCode: 'EMP-099',
      fullName: 'Nadia Kusuma',
      email: 'nadia@dexahris.local',
      position: 'QA Engineer',
      departmentId: 'dept-1',
      role: Role.EMPLOYEE,
      joinedAt: '2026-03-01',
    });

    expect(result.generatedPassword).toHaveLength(12);
    expect(result.employee.mustChangePassword).toBe(true);

    const savedData = mockPrisma.employee.create.mock.calls[0][0].data;
    expect(savedData.mustChangePassword).toBe(true);
    expect(await bcrypt.compare(result.generatedPassword, savedData.passwordHash)).toBe(true);
  });

  it('blocks HR admin from soft-deleting their own account', async () => {
    await expect(service.softDelete('hr-1', 'hr-1')).rejects.toThrow(BadRequestException);
    expect(mockPrisma.employee.update).not.toHaveBeenCalled();
  });

  it('blocks HR admin from demoting their own role', async () => {
    mockPrisma.employee.findUnique.mockResolvedValue({
      id: 'hr-1',
      role: Role.HR_ADMIN,
      status: EmployeeStatus.ACTIVE,
      deletedAt: null,
    });

    await expect(
      service.update('hr-1', { role: Role.EMPLOYEE }, 'hr-1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('soft-deletes an employee and revokes active refresh tokens', async () => {
    mockPrisma.employee.findUnique.mockResolvedValue({ id: 'emp-2', deletedAt: null });
    mockPrisma.employee.update.mockResolvedValue({});
    mockPrisma.refreshToken.updateMany.mockResolvedValue({ count: 2 });

    const res = await service.softDelete('emp-2', 'hr-1');

    expect(res.message).toContain('berhasil dinonaktifkan');
    expect(mockPrisma.employee.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'emp-2' },
        data: expect.objectContaining({ status: EmployeeStatus.INACTIVE }),
      }),
    );
    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalled();
  });

  it('resets employee password with a new auto-generated temporary password', async () => {
    mockPrisma.employee.findUnique.mockResolvedValue({
      id: 'emp-2',
      employeeCode: 'EMP-002',
      fullName: 'Budi Santoso',
      email: 'budi@dexahris.local',
      deletedAt: null,
    });
    mockPrisma.employee.update.mockResolvedValue({});
    mockPrisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

    const res = await service.resetPassword('emp-2');

    expect(res.generatedPassword).toHaveLength(12);
    expect(mockPrisma.employee.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'emp-2' },
        data: expect.objectContaining({ mustChangePassword: true }),
      }),
    );
  });

  it('rejects creating an HR_ADMIN outside the Human Resources department', async () => {
    mockDepartmentsService.findById.mockResolvedValue({
      id: 'dept-eng',
      code: 'ENG',
      name: 'Engineering',
    });

    await expect(
      service.create({
        employeeCode: 'EMP-100',
        fullName: 'Budi HR',
        email: 'budi.hr@dexahris.local',
        position: 'HR Specialist',
        departmentId: 'dept-eng',
        role: Role.HR_ADMIN,
        joinedAt: '2026-03-01',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.employee.create).not.toHaveBeenCalled();
  });

  it('rejects updating an employee to HR_ADMIN with a non-HR department', async () => {
    mockPrisma.employee.findUnique.mockResolvedValue({
      id: 'emp-2',
      role: Role.EMPLOYEE,
      status: EmployeeStatus.ACTIVE,
      departmentId: 'dept-eng',
      deletedAt: null,
      department: { id: 'dept-eng', code: 'ENG', name: 'Engineering' },
    });
    mockDepartmentsService.findById.mockResolvedValue({
      id: 'dept-eng',
      code: 'ENG',
      name: 'Engineering',
    });

    await expect(
      service.update('emp-2', { role: Role.HR_ADMIN, departmentId: 'dept-eng' }, 'hr-1'),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.employee.update).not.toHaveBeenCalled();
  });

  it('automatically switches department to Human Resources when promoting to HR_ADMIN without departmentId', async () => {
    mockPrisma.employee.findUnique.mockResolvedValue({
      id: 'emp-2',
      role: Role.EMPLOYEE,
      status: EmployeeStatus.ACTIVE,
      departmentId: 'dept-eng',
      deletedAt: null,
      department: { id: 'dept-eng', code: 'ENG', name: 'Engineering' },
    });
    mockDepartmentsService.findHrDepartment.mockResolvedValue({
      id: 'dept-hr',
      code: 'HR',
      name: 'Human Resources',
    });
    mockPrisma.employee.update.mockResolvedValue({
      id: 'emp-2',
      employeeCode: 'EMP-002',
      fullName: 'Budi Santoso',
      email: 'budi@dexahris.local',
      phone: null,
      position: 'HR Specialist',
      departmentId: 'dept-hr',
      role: Role.HR_ADMIN,
      status: EmployeeStatus.ACTIVE,
      joinedAt: new Date('2023-06-01T00:00:00.000Z'),
      mustChangePassword: false,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      department: { id: 'dept-hr', code: 'HR', name: 'Human Resources' },
    });

    const updated = await service.update('emp-2', { role: Role.HR_ADMIN }, 'hr-1');

    expect(mockPrisma.employee.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'emp-2' },
        data: expect.objectContaining({
          role: Role.HR_ADMIN,
          departmentId: 'dept-hr',
        }),
      }),
    );
    expect(updated.department.code).toBe('HR');
  });

  it('filters soft-deleted employees when status=DELETED is requested', async () => {
    mockPrisma.employee.findMany.mockResolvedValue([]);
    mockPrisma.employee.count.mockResolvedValue(0);

    await service.findAll({
      page: 1,
      limit: 10,
      status: EmployeeStatusFilter.DELETED,
    });

    expect(mockPrisma.employee.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          deletedAt: { not: null },
        },
      }),
    );
  });
});
