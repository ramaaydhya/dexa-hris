import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ example: 'TempPass123!' })
  @IsString()
  @IsNotEmpty({ message: 'Kata sandi saat ini wajib diisi.' })
  currentPassword!: string;

  @ApiProperty({ example: 'NewStrongPass123!' })
  @IsString()
  @IsNotEmpty({ message: 'Kata sandi baru wajib diisi.' })
  @MinLength(8, { message: 'Kata sandi baru minimal 8 karakter.' })
  newPassword!: string;
}
