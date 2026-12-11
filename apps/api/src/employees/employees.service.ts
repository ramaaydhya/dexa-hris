import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EmployeeStatus, Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { generateTemporaryPassword } from '../common/utils/password.util';
import { formatDateOnly, parseDateOnly } from '../common/utils/timezone.util';
import { DepartmentsService } from '../departments/departments.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { EmployeeStatusFilter, QueryEmployeesDto } from './dto/query-employees.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';

const EMPLOYEE_SAFE_SELECT = {
  id: true,
  employeeCode: true,
  fullName: true,
  email: true,
  phone: true,
  position: true,
  departmentId: true,
  role: true,
  status: true,
  joinedAt: true,
  mustChangePassword: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
  department: {
    select: {
      id: true,
      code: true,
      name: true,
    },
  },
} as const;

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly departmentsService: DepartmentsService,
  ) {}

  async findAll(query: QueryEmployeesDto) {
    const { page, limit, search, departmentId, status, includeDeleted } = query;
    const isDeletedFilter = status === EmployeeStatusFilter.DELETED;

    const where: Prisma.EmployeeWhereInput = {
      ...(isDeletedFilter
        ? { deletedAt: { not: null } }
        : includeDeleted
          ? {}
          : { deletedAt: null }),
      ...(departmentId ? { departmentId } : {}),
      ...(status && !isDeletedFilter ? { status: status as EmployeeStatus } : {}),
      ...(search?.trim()
        ? {
            OR: [
              { fullName: { contains: search.trim(), mode: 'insensitive' } },
              { employeeCode: { contains: search.trim(), mode: 'insensitive' } },
              { email: { contains: search.trim(), mode: 'insensitive' } },
              { position: { contains: search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.employee.findMany({
        where,
        select: EMPLOYEE_SAFE_SELECT,
        orderBy: [{ employeeCode: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.employee.count({ where }),
    ]);

    return {
      items: items.map((e) => this.serialize(e)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findById(id: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      select: EMPLOYEE_SAFE_SELECT,
    });
    if (!employee) {
      throw new NotFoundException('Data karyawan tidak ditemukan.');
    }
    return this.serialize(employee);
  }

  async create(dto: CreateEmployeeDto) {
    const targetRole = dto.role ?? Role.EMPLOYEE;
    const department = await this.departmentsService.findById(dto.departmentId);

    if (targetRole === Role.HR_ADMIN && !this.isHrDepartment(department)) {
      throw new BadRequestException('Admin HRD harus berada di departemen Human Resources.');
    }

    const generatedPassword = generateTemporaryPassword(12);
    const passwordHash = await bcrypt.hash(generatedPassword, 10);

    const created = await this.prisma.employee.create({
      data: {
        employeeCode: dto.employeeCode,
        fullName: dto.fullName,
        email: dto.email,
        passwordHash,
        mustChangePassword: true,
        phone: dto.phone ?? null,
        position: dto.position,
        departmentId: dto.departmentId,
        role: targetRole,
        status: EmployeeStatus.ACTIVE,
        joinedAt: parseDateOnly(dto.joinedAt.slice(0, 10)),
      },
      select: EMPLOYEE_SAFE_SELECT,
    });

    return {
      employee: this.serialize(created),
      generatedPassword,
    };
  }

  async update(id: string, dto: UpdateEmployeeDto, actorId: string) {
    const existing = await this.prisma.employee.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
        status: true,
        departmentId: true,
        deletedAt: true,
        department: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Data karyawan tidak ditemukan.');
    }

    if (existing.deletedAt !== null) {
      throw new BadRequestException('Karyawan yang sudah dihapus tidak dapat diperbarui.');
    }

    if (id === actorId) {
      if (dto.role !== undefined && dto.role !== Role.HR_ADMIN) {
        throw new BadRequestException('Anda tidak dapat menurunkan peran akun Anda sendiri.');
      }
      if (dto.status !== undefined && dto.status !== EmployeeStatus.ACTIVE) {
        throw new BadRequestException('Anda tidak dapat menonaktifkan akun Anda sendiri.');
      }
    }

    const nextRole = dto.role ?? existing.role;
    let nextDepartmentId = dto.departmentId;

    if (nextDepartmentId !== undefined) {
      const targetDepartment = await this.departmentsService.findById(nextDepartmentId);
      if (nextRole === Role.HR_ADMIN && !this.isHrDepartment(targetDepartment)) {
        throw new BadRequestException('Admin HRD harus berada di departemen Human Resources.');
      }
    } else if (nextRole === Role.HR_ADMIN) {
      const currentIsHr = existing.department ? this.isHrDepartment(existing.department) : false;
      if (!currentIsHr) {
        const hrDepartment = await this.departmentsService.findHrDepartment();
        if (!hrDepartment) {
          throw new BadRequestException(
            'Departemen Human Resources tidak ditemukan untuk peran Admin HRD.',
          );
        }
        nextDepartmentId = hrDepartment.id;
      }
    }

    const updated = await this.prisma.employee.update({
      where: { id },
      data: {
        ...(dto.employeeCode !== undefined ? { employeeCode: dto.employeeCode } : {}),
        ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone ?? null } : {}),
        ...(dto.position !== undefined ? { position: dto.position } : {}),
        ...(nextDepartmentId !== undefined ? { departmentId: nextDepartmentId } : {}),
        ...(dto.role !== undefined ? { role: dto.role } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.joinedAt !== undefined
          ? { joinedAt: parseDateOnly(dto.joinedAt.slice(0, 10)) }
          : {}),
      },
      select: EMPLOYEE_SAFE_SELECT,
    });

    // Revoke refresh tokens if deactivated
    if (dto.status === EmployeeStatus.INACTIVE) {
      await this.prisma.refreshToken.updateMany({
        where: { employeeId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    return this.serialize(updated);
  }

  async resetPassword(id: string) {
    const existing = await this.prisma.employee.findUnique({
      where: { id },
      select: { id: true, employeeCode: true, fullName: true, email: true, deletedAt: true },
    });

    if (!existing || existing.deletedAt !== null) {
      throw new NotFoundException('Karyawan aktif tidak ditemukan.');
    }

    const generatedPassword = generateTemporaryPassword(12);
    const passwordHash = await bcrypt.hash(generatedPassword, 10);

    await this.prisma.$transaction([
      this.prisma.employee.update({
        where: { id },
        data: {
          passwordHash,
          mustChangePassword: true,
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { employeeId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return {
      employeeId: existing.id,
      employeeCode: existing.employeeCode,
      fullName: existing.fullName,
      email: existing.email,
      generatedPassword,
    };
  }

  async softDelete(id: string, actorId: string) {
    if (id === actorId) {
      throw new BadRequestException('Anda tidak dapat menghapus akun Anda sendiri.');
    }

    const existing = await this.prisma.employee.findUnique({
      where: { id },
      select: { id: true, deletedAt: true },
    });

    if (!existing) {
      throw new NotFoundException('Data karyawan tidak ditemukan.');
    }

    if (existing.deletedAt !== null) {
      return { message: 'Karyawan sudah dinonaktifkan sebelumnya.' };
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.employee.update({
        where: { id },
        data: {
          deletedAt: now,
          status: EmployeeStatus.INACTIVE,
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { employeeId: id, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);

    return { message: 'Karyawan berhasil dinonaktifkan. Riwayat presensi tetap tersimpan.' };
  }

  private isHrDepartment(department: { code: string; name: string }) {
    return (
      department.code.trim().toUpperCase() === 'HR' ||
      department.name.trim().toLowerCase() === 'human resources'
    );
  }

  private serialize(employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string;
    phone: string | null;
    position: string;
    departmentId: string;
    role: Role;
    status: EmployeeStatus;
    joinedAt: Date;
    mustChangePassword: boolean;
    deletedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    department: { id: string; code: string; name: string };
  }) {
    return {
      ...employee,
      joinedAt: formatDateOnly(employee.joinedAt),
    };
  }
}
