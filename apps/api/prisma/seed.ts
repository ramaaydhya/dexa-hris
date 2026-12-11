import { PrismaClient, Role, EmployeeStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';

function loadDotEnvIfPresent() {
  const envPath = path.resolve(__dirname, '../.env');
  if (!fs.existsSync(envPath)) {
    return;
  }

  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const separatorIdx = line.indexOf('=');
    if (separatorIdx <= 0) {
      continue;
    }
    const key = line.slice(0, separatorIdx).trim();
    let value = line.slice(separatorIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function requireProcessEnv(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

loadDotEnvIfPresent();
requireProcessEnv('DATABASE_URL');

const prisma = new PrismaClient();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crcBuf]);
}

/**
 * Generates a valid RGB PNG placeholder image (solid gradient card) so seeded
 * attendance photos work immediately in the PhotoLightboxModal without external assets.
 */
function createPlaceholderPng(rBase: number, gBase: number, bBase: number): Buffer {
  const width = 320;
  const height = 240;
  const raw = Buffer.alloc(height * (1 + width * 3));

  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 3);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 3;
      const border = x < 12 || x >= width - 12 || y < 12 || y >= height - 12;
      const card = x >= 40 && x < width - 40 && y >= 48 && y < height - 48;
      if (border) {
        raw[idx] = Math.max(0, rBase - 35);
        raw[idx + 1] = Math.max(0, gBase - 35);
        raw[idx + 2] = Math.max(0, bBase - 35);
      } else if (card) {
        raw[idx] = Math.min(255, rBase + Math.floor((x / width) * 35));
        raw[idx + 1] = Math.min(255, gBase + Math.floor((y / height) * 35));
        raw[idx + 2] = Math.min(255, bBase + 25);
      } else {
        raw[idx] = rBase;
        raw[idx + 1] = gBase;
        raw[idx + 2] = bBase;
      }
    }
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function getWibDateString(offsetDays = 0): string {
  const tz = requireProcessEnv('APP_TIMEZONE');
  const target = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(target);
  const year = parts.find((p) => p.type === 'year')!.value;
  const month = parts.find((p) => p.type === 'month')!.value;
  const day = parts.find((p) => p.type === 'day')!.value;
  return `${year}-${month}-${day}`;
}

function makeWibTimestamp(dateStr: string, timeStr: string): Date {
  return new Date(`${dateStr}T${timeStr}+07:00`);
}

function ensureSeedPhoto(uploadDir: string, relPath: string, rgb: [number, number, number]): string {
  const fullPath = path.resolve(uploadDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  if (!fs.existsSync(fullPath)) {
    fs.writeFileSync(fullPath, createPlaceholderPng(rgb[0], rgb[1], rgb[2]));
  }
  return relPath;
}

async function main() {
  const uploadDir = requireProcessEnv('UPLOAD_DIR');
  const defaultPassword = 'Password123!';
  const passwordHash = await bcrypt.hash(defaultPassword, 10);

  // 1. Seed Departments
  const departmentSeeds = [
    { code: 'HR', name: 'Human Resources', description: 'Pengelolaan SDM dan administrasi karyawan' },
    { code: 'ENG', name: 'Engineering', description: 'Pengembangan perangkat lunak dan infrastruktur' },
    { code: 'FIN', name: 'Finance', description: 'Keuangan, akuntansi, dan penggajian' },
    { code: 'OPS', name: 'Operations', description: 'Operasional harian dan layanan internal' },
  ];

  const departmentsByCode: Record<string, string> = {};
  for (const dept of departmentSeeds) {
    const created = await prisma.department.upsert({
      where: { code: dept.code },
      update: { name: dept.name, description: dept.description },
      create: dept,
    });
    departmentsByCode[dept.code] = created.id;
  }

  // 2. Seed Employees (1 HR Admin + 4 Sample Employees)
  const employeeSeeds = [
    {
      employeeCode: 'EMP-001',
      fullName: 'Rina Wijaya',
      email: 'hr@dexahris.local',
      phone: '081234567801',
      position: 'HR Manager',
      departmentCode: 'HR',
      role: Role.HR_ADMIN,
      joinedAt: new Date('2023-01-15T00:00:00.000Z'),
      mustChangePassword: false,
    },
    {
      employeeCode: 'EMP-002',
      fullName: 'Budi Santoso',
      email: 'budi@dexahris.local',
      phone: '081234567802',
      position: 'Senior Software Engineer',
      departmentCode: 'ENG',
      role: Role.EMPLOYEE,
      joinedAt: new Date('2023-06-01T00:00:00.000Z'),
      mustChangePassword: false,
    },
    {
      employeeCode: 'EMP-003',
      fullName: 'Siti Rahmawati',
      email: 'siti@dexahris.local',
      phone: '081234567803',
      position: 'Frontend Engineer',
      departmentCode: 'ENG',
      role: Role.EMPLOYEE,
      joinedAt: new Date('2024-02-10T00:00:00.000Z'),
      mustChangePassword: false,
    },
    {
      employeeCode: 'EMP-004',
      fullName: 'Andi Pratama',
      email: 'andi@dexahris.local',
      phone: '081234567804',
      position: 'Finance Analyst',
      departmentCode: 'FIN',
      role: Role.EMPLOYEE,
      joinedAt: new Date('2024-05-20T00:00:00.000Z'),
      mustChangePassword: false,
    },
    {
      employeeCode: 'EMP-005',
      fullName: 'Dewi Lestari',
      email: 'dewi@dexahris.local',
      phone: '081234567805',
      position: 'Operations Specialist',
      departmentCode: 'OPS',
      role: Role.EMPLOYEE,
      joinedAt: new Date('2025-01-08T00:00:00.000Z'),
      mustChangePassword: false,
    },
  ];

  const employeesByCode: Record<string, string> = {};
  for (const emp of employeeSeeds) {
    const existing = await prisma.employee.findUnique({ where: { email: emp.email } });
    if (existing) {
      employeesByCode[emp.employeeCode] = existing.id;
      continue;
    }
    const created = await prisma.employee.create({
      data: {
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        email: emp.email,
        passwordHash,
        mustChangePassword: emp.mustChangePassword,
        phone: emp.phone,
        position: emp.position,
        departmentId: departmentsByCode[emp.departmentCode],
        role: emp.role,
        status: EmployeeStatus.ACTIVE,
        joinedAt: emp.joinedAt,
      },
    });
    employeesByCode[emp.employeeCode] = created.id;
  }

  // 3. Seed Sample WFH Attendances with placeholder proof photos
  const clockInBlue = ensureSeedPhoto(uploadDir, 'attendances/seed/wfh-clockin-blue.png', [45, 110, 195]);
  const clockOutTeal = ensureSeedPhoto(uploadDir, 'attendances/seed/wfh-clockout-teal.png', [32, 148, 138]);
  const clockInIndigo = ensureSeedPhoto(uploadDir, 'attendances/seed/wfh-clockin-indigo.png', [79, 70, 200]);
  const clockOutSlate = ensureSeedPhoto(uploadDir, 'attendances/seed/wfh-clockout-slate.png', [71, 85, 105]);

  const d0 = getWibDateString(0);
  const d1 = getWibDateString(-1);
  const d2 = getWibDateString(-2);

  const attendanceSeeds = [
    // Yesterday (completed)
    {
      employeeCode: 'EMP-002',
      dateStr: d1,
      clockInTime: '08:42:15',
      clockInPhotoPath: clockInBlue,
      clockOutTime: '17:35:08',
      clockOutPhotoPath: clockOutTeal,
      notes: 'WFH — menyelesaikan integrasi modul presensi',
    },
    {
      employeeCode: 'EMP-003',
      dateStr: d1,
      clockInTime: '08:55:00',
      clockInPhotoPath: clockInIndigo,
      clockOutTime: '17:15:40',
      clockOutPhotoPath: clockOutSlate,
      notes: 'WFH — review komponen UI dashboard HR',
    },
    // Yesterday (incomplete — missed clock-out, demonstrates INCOMPLETE status)
    {
      employeeCode: 'EMP-004',
      dateStr: d1,
      clockInTime: '09:05:11',
      clockInPhotoPath: clockInBlue,
      clockOutTime: null,
      clockOutPhotoPath: null,
      notes: 'WFH — rekonsiliasi laporan bulanan',
    },
    // 2 days ago (completed)
    {
      employeeCode: 'EMP-002',
      dateStr: d2,
      clockInTime: '08:30:22',
      clockInPhotoPath: clockInIndigo,
      clockOutTime: '17:20:05',
      clockOutPhotoPath: clockOutTeal,
      notes: 'WFH — sprint planning dan code review',
    },
    {
      employeeCode: 'EMP-005',
      dateStr: d2,
      clockInTime: '08:48:10',
      clockInPhotoPath: clockInBlue,
      clockOutTime: '17:05:50',
      clockOutPhotoPath: clockOutSlate,
      notes: 'WFH — koordinasi vendor operasional',
    },
    // Today (Siti already clocked in & out, Budi clocked in and waiting for clock-out; HR & Dewi haven't clocked in yet)
    {
      employeeCode: 'EMP-003',
      dateStr: d0,
      clockInTime: '08:25:00',
      clockInPhotoPath: clockInBlue,
      clockOutTime: '17:10:00',
      clockOutPhotoPath: clockOutTeal,
      notes: 'WFH — testing halaman monitoring karyawan',
    },
    {
      employeeCode: 'EMP-004',
      dateStr: d0,
      clockInTime: '08:50:19',
      clockInPhotoPath: clockInIndigo,
      clockOutTime: null,
      clockOutPhotoPath: null,
      notes: 'WFH — penyusunan anggaran Q4',
    },
  ];

  for (const att of attendanceSeeds) {
    const employeeId = employeesByCode[att.employeeCode];
    if (!employeeId) continue;
    const attendanceDate = new Date(`${att.dateStr}T00:00:00.000Z`);
    await prisma.attendance.upsert({
      where: {
        employeeId_attendanceDate: {
          employeeId,
          attendanceDate,
        },
      },
      update: {},
      create: {
        employeeId,
        attendanceDate,
        clockInAt: makeWibTimestamp(att.dateStr, att.clockInTime),
        clockInPhotoPath: att.clockInPhotoPath,
        clockOutAt: att.clockOutTime ? makeWibTimestamp(att.dateStr, att.clockOutTime) : null,
        clockOutPhotoPath: att.clockOutPhotoPath,
        notes: att.notes,
      },
    });
  }

  console.log('Seed completed successfully.');
  console.log('Demo HR Admin:  hr@dexahris.local / Password123!');
  console.log('Demo Employees: budi@dexahris.local, siti@dexahris.local, andi@dexahris.local, dewi@dexahris.local / Password123!');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
