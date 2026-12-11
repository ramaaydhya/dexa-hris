import { ApiProperty } from '@nestjs/swagger';
import { EmployeeStatus, Role } from '@prisma/client';
import { DepartmentSummaryDto } from '../../common/dto/api-response.dto';

export class EmployeeResponseDto {
  @ApiProperty({ format: 'uuid', example: 'c4a2e6d1-3f2b-4a8e-9b1c-1234567890ab' })
  id!: string;

  @ApiProperty({ example: 'EMP-010' })
  employeeCode!: string;

  @ApiProperty({ example: 'Fajar Nugroho' })
  fullName!: string;

  @ApiProperty({ example: 'fajar@dexahris.local' })
  email!: string;

  @ApiProperty({ nullable: true, example: '081234567890' })
  phone!: string | null;

  @ApiProperty({ example: 'Backend Engineer' })
  position!: string;

  @ApiProperty({ format: 'uuid', example: 'a1b2c3d4-e5f6-4789-abcd-ef0123456789' })
  departmentId!: string;

  @ApiProperty({ enum: Role, example: Role.EMPLOYEE })
  role!: Role;

  @ApiProperty({ enum: EmployeeStatus, example: EmployeeStatus.ACTIVE })
  status!: EmployeeStatus;

  @ApiProperty({ example: '2026-01-15', description: 'Tanggal bergabung (YYYY-MM-DD)' })
  joinedAt!: string;

  @ApiProperty({ example: true })
  mustChangePassword!: boolean;

  @ApiProperty({ format: 'date-time', nullable: true, example: null })
  deletedAt!: string | null;

  @ApiProperty({ format: 'date-time', example: '2026-12-08T01:00:00.000Z' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-08T01:00:00.000Z' })
  updatedAt!: string;

  @ApiProperty({ type: DepartmentSummaryDto })
  department!: DepartmentSummaryDto;
}

export class CreateEmployeeResponseDto {
  @ApiProperty({ type: EmployeeResponseDto })
  employee!: EmployeeResponseDto;

  @ApiProperty({
    example: 'Kx7mP2qR9vL4',
    description: 'Kata sandi sementara 12 karakter (hanya ditampilkan satu kali)',
  })
  generatedPassword!: string;
}

export class ResetPasswordResponseDto {
  @ApiProperty({ format: 'uuid', example: 'c4a2e6d1-3f2b-4a8e-9b1c-1234567890ab' })
  employeeId!: string;

  @ApiProperty({ example: 'EMP-010' })
  employeeCode!: string;

  @ApiProperty({ example: 'Fajar Nugroho' })
  fullName!: string;

  @ApiProperty({ example: 'fajar@dexahris.local' })
  email!: string;

  @ApiProperty({
    example: 'Tn4bW8zH5cJ9',
    description: 'Kata sandi sementara baru 12 karakter (hanya ditampilkan satu kali)',
  })
  generatedPassword!: string;
}
