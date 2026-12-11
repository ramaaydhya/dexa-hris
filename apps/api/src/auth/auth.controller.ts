import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { ApiPayload } from '../common/http/api-response';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import {
  ApiErrorResponses,
  ApiMessageResponse,
  ApiSuccessResponse,
} from '../common/swagger/api-envelope-response.decorator';
import { getRequiredBooleanConfig } from '../common/config/env.validation';
import { AuthService, AuthTokens } from './auth.service';
import { AuthUserDataDto, UserProfileDto } from './dto/auth-response.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  private readonly cookieSecure: boolean;

  constructor(
    private readonly authService: AuthService,
    configService: ConfigService,
  ) {
    this.cookieSecure = getRequiredBooleanConfig(configService, 'COOKIE_SECURE');
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Login berhasil.')
  @ApiOperation({ summary: 'Login karyawan atau HR admin dengan email & kata sandi' })
  @ApiSuccessResponse({
    type: AuthUserDataDto,
    messageExample: 'Login berhasil.',
    description: 'Autentikasi berhasil. Cookie HttpOnly access_token dan refresh_token disetel.',
  })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.login(dto);
    this.setAuthCookies(res, result.tokens);
    return {
      user: result.user,
    };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Sesi berhasil diperbarui.')
  @ApiOperation({ summary: 'Perbarui sesi menggunakan HttpOnly refresh token cookie' })
  @ApiSuccessResponse({
    type: AuthUserDataDto,
    messageExample: 'Sesi berhasil diperbarui.',
    description: 'Refresh token berhasil dirotasi dan access token baru disetel pada cookie.',
  })
  @ApiErrorResponses(HttpStatus.UNAUTHORIZED)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefreshToken = req.cookies?.refresh_token as string | undefined;
    const result = await this.authService.refresh(rawRefreshToken);
    this.setAuthCookies(res, result.tokens);
    return {
      user: result.user,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout dan cabut refresh token' })
  @ApiMessageResponse({
    messageExample: 'Berhasil keluar dari sistem.',
    description: 'Refresh token dicabut dan cookie autentikasi dihapus.',
  })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefreshToken = req.cookies?.refresh_token as string | undefined;
    await this.authService.logout(rawRefreshToken);
    this.clearAuthCookies(res);
    return ApiPayload.message('Berhasil keluar dari sistem.');
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ambil profil pengguna yang sedang masuk' })
  @ApiSuccessResponse({
    type: UserProfileDto,
    description: 'Profil pengguna terautentikasi beserta departemennya.',
  })
  @ApiErrorResponses(HttpStatus.UNAUTHORIZED)
  async me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.id);
  }

  @Patch('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Ubah kata sandi sendiri (menghapus tanda kata sandi sementara dan mencabut sesi)',
  })
  @ApiMessageResponse({
    messageExample:
      'Kata sandi berhasil diperbarui. Silakan masuk kembali dengan kata sandi baru Anda.',
    description:
      'Password updated, all refresh tokens revoked, and auth cookies cleared. User must log in again.',
  })
  @ApiErrorResponses(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED)
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.changePassword(user.id, dto);
    this.clearAuthCookies(res);
    return ApiPayload.message(result.message);
  }

  private setAuthCookies(res: Response, tokens: AuthTokens) {
    res.cookie('access_token', tokens.accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.cookieSecure,
      path: '/api',
      maxAge: tokens.accessMaxAgeMs,
    });

    res.cookie('refresh_token', tokens.refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.cookieSecure,
      path: '/api/auth',
      maxAge: tokens.refreshMaxAgeMs,
    });
  }

  private clearAuthCookies(res: Response) {
    res.clearCookie('access_token', {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.cookieSecure,
      path: '/api',
    });
    res.clearCookie('refresh_token', {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.cookieSecure,
      path: '/api/auth',
    });
  }
}
