import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { ApiPayload } from '../common/http/api-response';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import {
  ApiErrorResponses,
  ApiMessageResponse,
  ApiPaginatedResponse,
  ApiSuccessResponse,
} from '../common/swagger/api-envelope-response.decorator';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import {
  CreateEmployeeResponseDto,
  EmployeeResponseDto,
  ResetPasswordResponseDto,
} from './dto/employee-response.dto';
import { QueryEmployeesDto } from './dto/query-employees.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { EmployeesService } from './employees.service';

@ApiTags('Employees')
@ApiCookieAuth('access_token')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HR_ADMIN)
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar karyawan dengan pencarian, filter, dan paginasi (HR Admin)' })
  @ApiPaginatedResponse({
    type: EmployeeResponseDto,
    description: 'Daftar karyawan terpaginasi beserta metadata halaman.',
  })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN)
  async findAll(@Query() query: QueryEmployeesDto) {
    const result = await this.employeesService.findAll(query);
    return ApiPayload.paginated(result.items, result.meta);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detail karyawan berdasarkan ID (HR Admin)' })
  @ApiParam({ name: 'id', format: 'uuid', description: 'ID karyawan' })
  @ApiSuccessResponse({
    type: EmployeeResponseDto,
    description: 'Detail data master karyawan.',
  })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
  )
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.employeesService.findById(id);
  }

  @Post()
  @ResponseMessage('Karyawan berhasil ditambahkan.')
  @ApiOperation({
    summary:
      'Tambah karyawan baru (kata sandi sementara dibuat otomatis dan dikembalikan satu kali)',
  })
  @ApiSuccessResponse({
    type: CreateEmployeeResponseDto,
    status: HttpStatus.CREATED,
    messageExample: 'Karyawan berhasil ditambahkan.',
    description: 'Karyawan baru berhasil dibuat beserta kata sandi sementara satu kali.',
  })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
    HttpStatus.CONFLICT,
  )
  create(@Body() dto: CreateEmployeeDto) {
    return this.employeesService.create(dto);
  }

  @Patch(':id')
  @ResponseMessage('Data karyawan berhasil diperbarui.')
  @ApiOperation({ summary: 'Perbarui data master karyawan (HR Admin)' })
  @ApiParam({ name: 'id', format: 'uuid', description: 'ID karyawan' })
  @ApiSuccessResponse({
    type: EmployeeResponseDto,
    messageExample: 'Data karyawan berhasil diperbarui.',
    description: 'Data karyawan berhasil diperbarui.',
  })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
    HttpStatus.CONFLICT,
  )
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.employeesService.update(id, dto, user.id);
  }

  @Patch(':id/reset-password')
  @ResponseMessage('Kata sandi karyawan berhasil direset.')
  @ApiOperation({
    summary:
      'Reset kata sandi karyawan (membuat kata sandi sementara baru dan mencabut sesi aktif)',
  })
  @ApiParam({ name: 'id', format: 'uuid', description: 'ID karyawan' })
  @ApiSuccessResponse({
    type: ResetPasswordResponseDto,
    messageExample: 'Kata sandi karyawan berhasil direset.',
    description: 'Kata sandi sementara baru berhasil dibuat dan sesi aktif karyawan dicabut.',
  })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
  )
  resetPassword(@Param('id', ParseUUIDPipe) id: string) {
    return this.employeesService.resetPassword(id);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Soft-delete karyawan (menonaktifkan akun sambil mempertahankan riwayat presensi)',
  })
  @ApiParam({ name: 'id', format: 'uuid', description: 'ID karyawan' })
  @ApiMessageResponse({
    messageExample: 'Karyawan berhasil dinonaktifkan. Riwayat presensi tetap tersimpan.',
    description: 'Karyawan berhasil di-soft-delete dan seluruh sesi aktifnya dicabut.',
  })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
  )
  async softDelete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.employeesService.softDelete(id, user.id);
    return ApiPayload.message(result.message);
  }
}
