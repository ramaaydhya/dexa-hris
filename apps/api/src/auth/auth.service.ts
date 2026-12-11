import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { EmployeeStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { getRequiredConfig } from '../common/config/env.validation';
import { formatDateOnly } from '../common/utils/timezone.util';
import { PrismaService } from '../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { JwtPayload } from './strategies/jwt.strategy';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  accessMaxAgeMs: number;
  refreshMaxAgeMs: number;
}

const PROFILE_SELECT = {
  id: true,
  employeeCode: true,
  fullName: true,
  email: true,
  phone: true,
  position: true,
  role: true,
  status: true,
  joinedAt: true,
  mustChangePassword: true,
  department: {
    select: {
      id: true,
      code: true,
      name: true,
    },
  },
} as const;

function parseDurationToMs(expr: string, keyName: string): number {
  const match = /^([1-9]\d*)([smhd])$/.exec(expr.trim());
  if (!match) {
    throw new Error(
      `Invalid duration expression for ${keyName}: "${expr}" (expected <positive-integer><s|m|h|d>)`,
    );
  }
  const value = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * multipliers[unit];
}

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

@Injectable()
export class AuthService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessMaxAgeMs: number;
  private readonly refreshMaxAgeMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    this.accessSecret = getRequiredConfig(this.configService, 'JWT_ACCESS_SECRET');
    this.refreshSecret = getRequiredConfig(this.configService, 'JWT_REFRESH_SECRET');
    this.accessMaxAgeMs = parseDurationToMs(
      getRequiredConfig(this.configService, 'JWT_ACCESS_EXPIRES_IN'),
      'JWT_ACCESS_EXPIRES_IN',
    );
    this.refreshMaxAgeMs = parseDurationToMs(
      getRequiredConfig(this.configService, 'JWT_REFRESH_EXPIRES_IN'),
      'JWT_REFRESH_EXPIRES_IN',
    );
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const employee = await this.prisma.employee.findUnique({
      where: { email },
      include: {
        department: {
          select: { id: true, code: true, name: true },
        },
      },
    });

    if (!employee) {
      throw new UnauthorizedException('Email atau kata sandi salah.');
    }

    if (employee.deletedAt !== null || employee.status !== EmployeeStatus.ACTIVE) {
      throw new UnauthorizedException('Akun Anda tidak aktif. Silakan hubungi HRD.');
    }

    const isValid = await bcrypt.compare(dto.password, employee.passwordHash);
    if (!isValid) {
      throw new UnauthorizedException('Email atau kata sandi salah.');
    }

    const tokens = await this.issueTokenPair({
      sub: employee.id,
      email: employee.email,
      role: employee.role,
    });

    return {
      user: {
        id: employee.id,
        employeeCode: employee.employeeCode,
        fullName: employee.fullName,
        email: employee.email,
        phone: employee.phone,
        position: employee.position,
        role: employee.role,
        status: employee.status,
        joinedAt: formatDateOnly(employee.joinedAt),
        mustChangePassword: employee.mustChangePassword,
        department: employee.department,
      },
      tokens,
    };
  }

  async refresh(rawRefreshToken: string | undefined) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token tidak ditemukan.');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(rawRefreshToken, {
        secret: this.refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Refresh token tidak valid atau sudah kedaluwarsa.');
    }

    const tokenHash = hashToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        employee: {
          select: {
            ...PROFILE_SELECT,
            deletedAt: true,
          },
        },
      },
    });

    if (
      !stored ||
      stored.revokedAt !== null ||
      stored.expiresAt <= new Date() ||
      stored.employeeId !== payload.sub
    ) {
      throw new UnauthorizedException('Refresh token sudah tidak berlaku.');
    }

    if (
      stored.employee.deletedAt !== null ||
      stored.employee.status !== EmployeeStatus.ACTIVE
    ) {
      throw new UnauthorizedException('Akun Anda tidak aktif. Silakan hubungi HRD.');
    }

    // Rotate refresh token
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueTokenPair({
      sub: stored.employee.id,
      email: stored.employee.email,
      role: stored.employee.role,
    });

    return {
      user: {
        id: stored.employee.id,
        employeeCode: stored.employee.employeeCode,
        fullName: stored.employee.fullName,
        email: stored.employee.email,
        phone: stored.employee.phone,
        position: stored.employee.position,
        role: stored.employee.role,
        status: stored.employee.status,
        joinedAt: formatDateOnly(stored.employee.joinedAt),
        mustChangePassword: stored.employee.mustChangePassword,
        department: stored.employee.department,
      },
      tokens,
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = hashToken(rawRefreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async getMe(employeeId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: PROFILE_SELECT,
    });

    if (!employee) {
      throw new UnauthorizedException('Karyawan tidak ditemukan.');
    }

    return {
      ...employee,
      joinedAt: formatDateOnly(employee.joinedAt),
    };
  }

  async changePassword(employeeId: string, dto: ChangePasswordDto) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        email: true,
        role: true,
        passwordHash: true,
      },
    });

    if (!employee) {
      throw new UnauthorizedException('Akun tidak ditemukan.');
    }

    const matchesCurrent = await bcrypt.compare(dto.currentPassword, employee.passwordHash);
    if (!matchesCurrent) {
      throw new BadRequestException('Kata sandi saat ini tidak sesuai.');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('Kata sandi baru harus berbeda dari kata sandi saat ini.');
    }

    const newHash = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.$transaction([
      this.prisma.employee.update({
        where: { id: employeeId },
        data: {
          passwordHash: newHash,
          mustChangePassword: false,
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { employeeId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    const tokens = await this.issueTokenPair({
      sub: employee.id,
      email: employee.email,
      role: employee.role,
    });

    const user = await this.getMe(employeeId);
    return {
      message: 'Kata sandi berhasil diperbarui.',
      user,
      tokens,
    };
  }

  private async issueTokenPair(payload: JwtPayload): Promise<AuthTokens> {
    const accessMaxAgeMs = this.accessMaxAgeMs;
    const refreshMaxAgeMs = this.refreshMaxAgeMs;

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.accessSecret,
      expiresIn: Math.floor(accessMaxAgeMs / 1000),
    });

    const refreshToken = await this.jwtService.signAsync(
      { ...payload, jti: crypto.randomUUID() },
      {
        secret: this.refreshSecret,
        expiresIn: Math.floor(refreshMaxAgeMs / 1000),
      },
    );

    await this.prisma.refreshToken.create({
      data: {
        employeeId: payload.sub,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + refreshMaxAgeMs),
      },
    });

    return {
      accessToken,
      refreshToken,
      accessMaxAgeMs,
      refreshMaxAgeMs,
    };
  }
}
