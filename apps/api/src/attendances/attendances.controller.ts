import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { ApiPayload } from '../common/http/api-response';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import {
  ApiErrorResponses,
  ApiPaginatedResponse,
  ApiSuccessResponse,
} from '../common/swagger/api-envelope-response.decorator';
import { AttendancesService } from './attendances.service';
import {
  AttendanceRecordDto,
  AttendanceSummaryResponseDto,
  HrAttendanceRecordDto,
  TodayAttendanceResponseDto,
} from './dto/attendance-response.dto';
import { ClockInDto } from './dto/clock-in.dto';
import { ClockOutDto } from './dto/clock-out.dto';
import {
  QueryHrAttendancesDto,
  QueryMyAttendancesDto,
  SummaryQueryDto,
} from './dto/query-attendances.dto';

const PHOTO_UPLOAD_OPTIONS = {
  storage: memoryStorage(),
  limits: {
    fileSize: 6 * 1024 * 1024, // 6MB buffer cap; StorageService enforces exact MAX_UPLOAD_SIZE_MB (5MB)
  },
};

@ApiTags('Attendances')
@ApiCookieAuth('access_token')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('attendances')
export class AttendancesController {
  constructor(private readonly attendancesService: AttendancesService) {}

  @Get('today')
  @ApiOperation({ summary: 'Status presensi WFH hari ini (WIB) untuk pengguna yang masuk' })
  @ApiSuccessResponse({
    type: TodayAttendanceResponseDto,
    description: 'Status presensi hari ini beserta waktu server dan zona waktu aktif.',
  })
  @ApiErrorResponses(HttpStatus.UNAUTHORIZED)
  getToday(@CurrentUser() user: AuthenticatedUser) {
    return this.attendancesService.getToday(user.id);
  }

  @Post('clock-in')
  @ResponseMessage('Clock-in WFH berhasil dicatat.')
  @UseInterceptors(FileInterceptor('photo', PHOTO_UPLOAD_OPTIONS))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['photo'],
      properties: {
        photo: {
          type: 'string',
          format: 'binary',
          description: 'Foto bukti WFH (JPEG/PNG/WebP, maks 5 MB)',
        },
        notes: { type: 'string', maxLength: 500, example: 'WFH — mulai sprint baru' },
      },
    },
  })
  @ApiOperation({ summary: 'Submit clock-in WFH dengan foto bukti wajib' })
  @ApiSuccessResponse({
    type: AttendanceRecordDto,
    status: HttpStatus.CREATED,
    messageExample: 'Clock-in WFH berhasil dicatat.',
    description: 'Presensi clock-in hari ini berhasil disimpan.',
  })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.CONFLICT,
    HttpStatus.PAYLOAD_TOO_LARGE,
  )
  clockIn(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: ClockInDto,
  ) {
    return this.attendancesService.clockIn(user.id, file, dto);
  }

  @Post('clock-out')
  @ResponseMessage('Clock-out WFH berhasil dicatat.')
  @UseInterceptors(FileInterceptor('photo', PHOTO_UPLOAD_OPTIONS))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['photo'],
      properties: {
        photo: {
          type: 'string',
          format: 'binary',
          description: 'Foto bukti WFH saat clock-out (JPEG/PNG/WebP, maks 5 MB)',
        },
        notes: { type: 'string', maxLength: 500, example: 'WFH — selesai seluruh tugas hari ini' },
      },
    },
  })
  @ApiOperation({ summary: 'Submit clock-out WFH wajib dengan foto bukti' })
  @ApiSuccessResponse({
    type: AttendanceRecordDto,
    status: HttpStatus.CREATED,
    messageExample: 'Clock-out WFH berhasil dicatat.',
    description: 'Presensi clock-out hari ini berhasil dicatat.',
  })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.CONFLICT,
    HttpStatus.PAYLOAD_TOO_LARGE,
  )
  clockOut(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: ClockOutDto,
  ) {
    return this.attendancesService.clockOut(user.id, file, dto);
  }

  @Get('me')
  @ApiOperation({ summary: 'Riwayat presensi milik pengguna yang masuk' })
  @ApiPaginatedResponse({
    type: AttendanceRecordDto,
    description: 'Daftar riwayat presensi milik pengguna terpaginasi.',
  })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED)
  async findMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryMyAttendancesDto,
  ) {
    const result = await this.attendancesService.findMine(user.id, query);
    return ApiPayload.paginated(result.items, result.meta);
  }

  @Get('summary')
  @Roles(Role.HR_ADMIN)
  @ApiOperation({ summary: 'Ringkasan KPI presensi untuk HR Admin (view-only)' })
  @ApiSuccessResponse({
    type: AttendanceSummaryResponseDto,
    description: 'Ringkasan KPI kehadiran harian untuk HR Admin.',
  })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN)
  getSummary(@Query() query: SummaryQueryDto) {
    return this.attendancesService.getSummary(query.date);
  }

  @Get()
  @Roles(Role.HR_ADMIN)
  @ApiOperation({ summary: 'Monitoring seluruh presensi karyawan untuk HR Admin (view-only)' })
  @ApiPaginatedResponse({
    type: HrAttendanceRecordDto,
    description: 'Daftar presensi seluruh karyawan terpaginasi beserta snapshot data karyawan.',
  })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN)
  async findAllForHr(@Query() query: QueryHrAttendancesDto) {
    const result = await this.attendancesService.findAllForHr(query);
    return ApiPayload.paginated(result.items, result.meta);
  }

  @Get(':id/photo/:kind')
  @ApiOperation({ summary: 'Ambil foto bukti WFH terproteksi (hanya pemilik atau HR Admin)' })
  @ApiParam({ name: 'id', format: 'uuid', description: 'ID record presensi' })
  @ApiParam({
    name: 'kind',
    enum: ['clock-in', 'clock-out'],
    description: 'Jenis foto bukti presensi',
  })
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Stream biner gambar bukti WFH (bukan JSON envelope).',
    content: {
      'image/jpeg': { schema: { type: 'string', format: 'binary' } },
      'image/png': { schema: { type: 'string', format: 'binary' } },
      'image/webp': { schema: { type: 'string', format: 'binary' } },
    },
  })
  @ApiErrorResponses(
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.FORBIDDEN,
    HttpStatus.NOT_FOUND,
  )
  async getPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind') kind: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const { stream, mimeType } = await this.attendancesService.getPhotoStream(id, kind, user);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    stream.pipe(res);
  }
}
