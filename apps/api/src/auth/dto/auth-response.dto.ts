import { ApiProperty } from '@nestjs/swagger';
import { EmployeeStatus, Role } from '@prisma/client';
import { DepartmentSummaryDto } from '../../common/dto/api-response.dto';

export class UserProfileDto {
  @ApiProperty({ format: 'uuid', example: 'c4a2e6d1-3f2b-4a8e-9b1c-1234567890ab' })
  id!: string;

  @ApiProperty({ example: 'EMP-001' })
  employeeCode!: string;

  @ApiProperty({ example: 'Rina Wijaya' })
  fullName!: string;

  @ApiProperty({ example: 'hr@dexahris.local' })
  email!: string;

  @ApiProperty({ nullable: true, example: '081234567890' })
  phone!: string | null;

  @ApiProperty({ example: 'HR Manager' })
  position!: string;

  @ApiProperty({ enum: Role, example: Role.HR_ADMIN })
  role!: Role;

  @ApiProperty({ enum: EmployeeStatus, example: EmployeeStatus.ACTIVE })
  status!: EmployeeStatus;

  @ApiProperty({ example: '2024-01-10', description: 'Tanggal bergabung (YYYY-MM-DD)' })
  joinedAt!: string;

  @ApiProperty({ example: false })
  mustChangePassword!: boolean;

  @ApiProperty({ type: DepartmentSummaryDto })
  department!: DepartmentSummaryDto;
}

export class AuthUserDataDto {
  @ApiProperty({ type: UserProfileDto })
  user!: UserProfileDto;
}
