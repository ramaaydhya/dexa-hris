import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorResponses,
  ApiSuccessResponse,
} from '../common/swagger/api-envelope-response.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { HealthResponseDto } from './dto/health-response.dto';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Pemeriksaan kesehatan layanan dan koneksi PostgreSQL' })
  @ApiSuccessResponse({
    type: HealthResponseDto,
    description: 'Layanan API dan koneksi database sehat.',
  })
  @ApiErrorResponses(HttpStatus.INTERNAL_SERVER_ERROR)
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      status: 'ok',
      database: 'up',
    };
  }
}
