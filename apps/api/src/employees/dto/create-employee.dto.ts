import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateEmployeeDto {
  @ApiProperty({ example: 'EMP-010' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @IsNotEmpty({ message: 'NIK / kode karyawan wajib diisi.' })
  @MaxLength(30, { message: 'Kode karyawan maksimal 30 karakter.' })
  employeeCode!: string;

  @ApiProperty({ example: 'Fajar Nugroho' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Nama lengkap wajib diisi.' })
  @MaxLength(120, { message: 'Nama lengkap maksimal 120 karakter.' })
  fullName!: string;

  @ApiProperty({ example: 'fajar@dexahris.local' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Format email tidak valid.' })
  @IsNotEmpty({ message: 'Email wajib diisi.' })
  @MaxLength(150)
  email!: string;

  @ApiPropertyOptional({ example: '081234567890' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsOptional()
  @IsString()
  @MaxLength(30, { message: 'Nomor telepon maksimal 30 karakter.' })
  phone?: string;

  @ApiProperty({ example: 'Backend Engineer' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Jabatan wajib diisi.' })
  @MaxLength(100, { message: 'Jabatan maksimal 100 karakter.' })
  position!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: 'Departemen tidak valid.' })
  departmentId!: string;

  @ApiPropertyOptional({ enum: Role, default: Role.EMPLOYEE })
  @IsOptional()
  @IsEnum(Role, { message: 'Peran tidak valid.' })
  role: Role = Role.EMPLOYEE;

  @ApiProperty({ example: '2026-01-15' })
  @IsDateString({}, { message: 'Tanggal bergabung harus berformat YYYY-MM-DD.' })
  joinedAt!: string;
}
