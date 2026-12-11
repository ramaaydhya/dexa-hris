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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { ApiPayload } from '../common/http/api-response';
import {
  ApiErrorResponses,
  ApiMessageResponse,
  ApiSuccessResponse,
} from '../common/swagger/api-envelope-response.decorator';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { DepartmentDto, DepartmentWithCountsDto } from './dto/department-response.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

@ApiTags('Departments')
@ApiCookieAuth('access_token')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar seluruh departemen beserta jumlah karyawan' })
  @ApiSuccessResponse({
    type: DepartmentWithCountsDto,
    isArray: true,
    description: 'Daftar departemen terurut berdasarkan nama.',
  })
  @ApiErrorResponses(HttpStatus.UNAUTHORIZED)
  findAll() {
    return this.departmentsService.findAll();
  }

  @Post()
  @Roles(Role.HR_ADMIN)
  @ResponseMessage('Departemen berhasil ditambahkan.')
  @ApiOperation({ summary: 'Tambah departemen baru (HR Admin)' })
  @ApiSuccessResponse({
    type: DepartmentDto,
    status: HttpStatus.CREATED,
    messageExample: 'Departemen berhasil ditambahkan.',
    description: 'Departemen baru berhasil dibuat.',
  })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.CONFLICT,
  )
  create(@Body() dto: CreateDepartmentDto) {
    return this.departmentsService.create(dto);
  }

  @Patch(':id')
  @Roles(Role.HR_ADMIN)
  @ResponseMessage('Departemen berhasil diperbarui.')
  @ApiOperation({ summary: 'Perbarui data departemen (HR Admin)' })
  @ApiParam({ name: 'id', format: 'uuid', description: 'ID departemen' })
  @ApiSuccessResponse({
    type: DepartmentDto,
    messageExample: 'Departemen berhasil diperbarui.',
    description: 'Data departemen berhasil diperbarui.',
  })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
    HttpStatus.CONFLICT,
  )
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDepartmentDto) {
    return this.departmentsService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.HR_ADMIN)
  @ApiOperation({ summary: 'Hapus departemen jika tidak memiliki karyawan terkait (HR Admin)' })
  @ApiParam({ name: 'id', format: 'uuid', description: 'ID departemen' })
  @ApiMessageResponse({
    messageExample: 'Departemen berhasil dihapus.',
    description: 'Departemen berhasil dihapus secara permanen.',
  })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
    HttpStatus.CONFLICT,
  )
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    const result = await this.departmentsService.remove(id);
    return ApiPayload.message(result.message);
  }
}
