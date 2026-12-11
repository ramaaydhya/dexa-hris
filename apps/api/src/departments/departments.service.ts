import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EmployeeStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

@Injectable()
export class DepartmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const departments = await this.prisma.department.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: {
            employees: true,
          },
        },
        employees: {
          where: { deletedAt: null, status: EmployeeStatus.ACTIVE },
          select: { id: true },
        },
      },
    });

    return departments.map(({ employees, _count, ...dept }) => ({
      ...dept,
      activeEmployeeCount: employees.length,
      totalEmployeeCount: _count.employees,
    }));
  }

  async findById(id: string) {
    const department = await this.prisma.department.findUnique({ where: { id } });
    if (!department) {
      throw new NotFoundException('Departemen tidak ditemukan.');
    }
    return department;
  }

  async findHrDepartment() {
    return this.prisma.department.findFirst({
      where: {
        OR: [
          { code: { equals: 'HR', mode: 'insensitive' } },
          { name: { equals: 'Human Resources', mode: 'insensitive' } },
        ],
      },
    });
  }

  async create(dto: CreateDepartmentDto) {
    return this.prisma.department.create({
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description ?? null,
      },
    });
  }

  async update(id: string, dto: UpdateDepartmentDto) {
    await this.findById(id);
    return this.prisma.department.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description ?? null } : {}),
      },
    });
  }

  async remove(id: string) {
    await this.findById(id);
    const assignedCount = await this.prisma.employee.count({
      where: { departmentId: id },
    });

    if (assignedCount > 0) {
      throw new ConflictException(
        'Departemen tidak dapat dihapus karena masih memiliki data karyawan terkait.',
      );
    }

    await this.prisma.department.delete({ where: { id } });
    return { message: 'Departemen berhasil dihapus.' };
  }
}
