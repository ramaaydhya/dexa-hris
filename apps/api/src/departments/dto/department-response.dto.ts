import { ApiProperty } from '@nestjs/swagger';

export class DepartmentDto {
  @ApiProperty({ format: 'uuid', example: 'a1b2c3d4-e5f6-4789-abcd-ef0123456789' })
  id!: string;

  @ApiProperty({ example: 'ENG' })
  code!: string;

  @ApiProperty({ example: 'Engineering' })
  name!: string;

  @ApiProperty({ nullable: true, example: 'Tim pengembangan perangkat lunak' })
  description!: string | null;

  @ApiProperty({ format: 'date-time', example: '2026-12-08T01:00:00.000Z' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-08T01:00:00.000Z' })
  updatedAt!: string;
}

export class DepartmentWithCountsDto extends DepartmentDto {
  @ApiProperty({ example: 12, description: 'Jumlah karyawan aktif (tidak dihapus)' })
  activeEmployeeCount!: number;

  @ApiProperty({ example: 14, description: 'Total seluruh karyawan terkait (termasuk soft-deleted)' })
  totalEmployeeCount!: number;
}
