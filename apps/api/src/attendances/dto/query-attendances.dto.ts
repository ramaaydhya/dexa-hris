import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, Matches } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export enum AttendanceDerivedStatus {
  CLOCKED_IN = 'CLOCKED_IN',
  COMPLETED = 'COMPLETED',
  INCOMPLETE = 'INCOMPLETE',
}

export class QueryMyAttendancesDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'startDate harus berformat YYYY-MM-DD.' })
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'endDate harus berformat YYYY-MM-DD.' })
  endDate?: string;

  @ApiPropertyOptional({ enum: AttendanceDerivedStatus })
  @IsOptional()
  @IsEnum(AttendanceDerivedStatus)
  status?: AttendanceDerivedStatus;
}

export class QueryHrAttendancesDto extends QueryMyAttendancesDto {
  @ApiPropertyOptional({ description: 'Cari nama karyawan, NIK, atau email' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  departmentId?: string;
}

export class SummaryQueryDto {
  @ApiPropertyOptional({ example: '2026-12-08', description: 'Tanggal WIB (default hari ini)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date harus berformat YYYY-MM-DD.' })
  date?: string;
}
