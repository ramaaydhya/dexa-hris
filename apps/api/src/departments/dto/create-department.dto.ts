import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateDepartmentDto {
  @ApiProperty({ example: 'IT' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @IsNotEmpty({ message: 'Kode departemen wajib diisi.' })
  @MaxLength(20, { message: 'Kode departemen maksimal 20 karakter.' })
  code!: string;

  @ApiProperty({ example: 'Information Technology' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Nama departemen wajib diisi.' })
  @MaxLength(100, { message: 'Nama departemen maksimal 100 karakter.' })
  name!: string;

  @ApiPropertyOptional({ example: 'Tim pengembangan teknologi informasi' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsOptional()
  @IsString()
  @MaxLength(255, { message: 'Deskripsi maksimal 255 karakter.' })
  description?: string;
}
