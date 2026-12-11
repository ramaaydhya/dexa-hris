# DexaHRIS — Technical Specification & Architecture

> **Status**: Implemented  
> **UI Language**: Bahasa Indonesia  
> **Timezone**: `Asia/Jakarta` (WIB, configurable via `APP_TIMEZONE`)

---

## 1. System Architecture

DexaHRIS is structured as a **`pnpm` workspace monorepo** delivering a **NestJS modular monolith** backend, a **Vite + React** single-page frontend, **PostgreSQL**, and an **Nginx** reverse proxy containerized with Docker Compose.

```mermaid
flowchart LR
    Browser["Browser (Employee / HR Admin)"]
    Nginx["Nginx Reverse Proxy (:80)"]
    Web["Static React SPA (Vite build)"]
    API["NestJS API (:3000)"]
    DB["PostgreSQL (:5432)"]
    Vol["Docker Volume (/app/uploads)"]

    Browser --> Nginx
    Nginx -->|"/"| Web
    Nginx -->|"/api/* & /api/docs"| API
    API --> DB
    API --> Vol
```

### 1.1 Modular Monolith & Microservice Readiness

The NestJS backend (`apps/api`) is organized into strict domain modules with clear boundaries so any domain can be extracted into an independent microservice later without rewriting business logic:

| Module | Ownership | Public Contract |
|---|---|---|
| `PrismaModule` | Database connection lifecycle & Prisma client | Shared persistence adapter |
| `AuthModule` | Login, JWT access/refresh cookie lifecycle, password hashing, RBAC guards | `JwtAuthGuard`, `RolesGuard`, `@CurrentUser()` |
| `DepartmentsModule` | Department master CRUD & referential checks | `DepartmentsService` |
| `EmployeesModule` | Employee master CRUD, soft delete, password reset, self profile/password | `EmployeesService` (lookup by ID/email for Auth & Attendance) |
| `AttendancesModule` | WFH clock-in / clock-out, WIB day boundary, employee history, HR view-only monitoring & KPIs | `AttendancesService` |
| `StorageModule` | File validation (MIME + magic bytes), safe key generation, disk read/write | `StorageService` interface (local disk impl; swappable to S3/MinIO) |

**Boundary rules:**
- Modules communicate across domains through exported service methods (not ad-hoc cross-domain table mutations).
- `AttendancesModule` never mutates `Employee` records; `EmployeesModule` never deletes `Attendance` rows.
- Extracting `AttendancesModule` into an independent `attendance-service` later only requires swapping direct `EmployeesService` lookups with an HTTP/TCP client or JWT claims + Nginx path routing (`/api/attendances/*`).

### 1.2 Repository Structure

```text
dexa-hris/
├── apps/
│   ├── api/                        # NestJS + Prisma + Swagger + Jest/Supertest
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── common/             # Filters, interceptors, decorators, timezone util
│   │   │   ├── prisma/
│   │   │   ├── auth/
│   │   │   ├── departments/
│   │   │   ├── employees/
│   │   │   ├── attendances/
│   │   │   └── storage/
│   │   ├── test/                   # Supertest E2E tests
│   │   └── Dockerfile
│   └── web/                        # Vite + React + TailwindCSS + ShadcnUI + Vitest
│       ├── src/
│       │   ├── components/
│       │   │   ├── ui/             # ShadcnUI primitives
│       │   │   └── custom/         # PhotoCaptureInput, LiveWibClock, PhotoLightboxModal, StatCard, DataTable
│       │   ├── features/
│       │   │   ├── auth/
│       │   │   ├── attendance/
│       │   │   ├── employees/
│       │   │   ├── departments/
│       │   │   └── profile/
│       │   ├── lib/                # API client, query client, date/WIB formatters
│       │   └── routes/
│       └── Dockerfile              # Builds static assets copied into Nginx image
├── nginx/
│   └── default.conf                # SPA fallback + /api reverse proxy + 10M body limit
├── docs/
│   ├── SPEC.md
│   └── API.md
├── docker-compose.yml              # Full stack: nginx + api + postgres
├── docker-compose.dev.yml          # Local dev: postgres only
├── pnpm-workspace.yaml
├── package.json
└── README.md
```

---

## 2. Database Schema (PostgreSQL + Prisma)

```mermaid
erDiagram
    Department ||--o{ Employee : "has"
    Employee ||--o{ Attendance : "submits"
    Employee ||--o{ RefreshToken : "owns"

    Department {
        uuid id PK
        string code UK
        string name UK
        string description
        datetime createdAt
        datetime updatedAt
    }

    Employee {
        uuid id PK
        string employeeCode UK
        string fullName
        string email UK
        string passwordHash
        boolean mustChangePassword
        string phone
        string position
        uuid departmentId FK
        enum role "EMPLOYEE | HR_ADMIN"
        enum status "ACTIVE | INACTIVE"
        date joinedAt
        string avatarPath "nullable"
        datetime deletedAt "nullable"
        datetime createdAt
        datetime updatedAt
    }

    RefreshToken {
        uuid id PK
        uuid employeeId FK
        string tokenHash UK
        datetime expiresAt
        datetime revokedAt "nullable"
        datetime createdAt
    }

    Attendance {
        uuid id PK
        uuid employeeId FK
        date attendanceDate "unique with employeeId (WIB)"
        datetime clockInAt
        string clockInPhotoPath
        datetime clockOutAt "nullable"
        string clockOutPhotoPath "nullable"
        string notes "nullable"
        datetime createdAt
        datetime updatedAt
    }
```

### Key Constraints & Data Integrity Rules

1. **Unified Employee Identity**: Every account (both `EMPLOYEE` and `HR_ADMIN`) lives in `Employee`. HR admins can manage employees/departments, monitor all attendances, and also submit their own WFH attendance.
2. **Soft Delete on Employee**: `DELETE /api/employees/:id` sets `deletedAt = now()`, `status = INACTIVE`, and revokes all active `RefreshToken` rows. Historical `Attendance` rows remain intact and readable in HR monitoring.
3. **Self-Protection Guardrail**: An HR admin cannot soft-delete themselves or demote their own `role` from `HR_ADMIN` to `EMPLOYEE`.
4. **Department Referential Protection**: Deleting a `Department` that still has any assigned `Employee` (active or soft-deleted) returns `409 Conflict` so historical records stay consistent.
5. **One Attendance Per Employee Per WIB Day & Mandatory Clock-Out**: `@@unique([employeeId, attendanceDate])` enforces at most one attendance record per employee per calendar day in `APP_TIMEZONE` (`Asia/Jakarta`). Both Clock-In and Clock-Out (each with a WFH proof photo) are required to complete a day's attendance:
   - **`COMPLETED` (`Lengkap`)**: Both `clockInAt` and `clockOutAt` are recorded.
   - **`CLOCKED_IN` (`Belum Clock-Out`)**: Today's record (`attendanceDate === todayWIB`) where `clockOutAt` is still `null`.
   - **`INCOMPLETE` (`Tidak Lengkap`)**: A past day's record (`attendanceDate < todayWIB`) where `clockOutAt` is `null` — flagged clearly in Employee History and HR Monitoring without blocking the next day's Clock-In.
6. **Indexes**:
   - `Employee(departmentId)`, `Employee(status, deletedAt)`
   - `Attendance(attendanceDate)`, `Attendance(employeeId, attendanceDate)`
   - `RefreshToken(employeeId)`

---

## 3. Authentication, Authorization & Security

### 3.1 Session Strategy

- **Login**: `POST /api/auth/login` accepts `{ email, password }`. Passwords are verified with `bcrypt` (cost factor 12). Rejected if `status !== ACTIVE` or `deletedAt !== null`.
- **Tokens**:
  - **Access Token (JWT)**: 15-minute TTL, stored in `HttpOnly`, `SameSite=Lax`, `Path=/api` cookie (`access_token`). Contains `{ sub: employeeId, email, role }`.
  - **Refresh Token (JWT/opaque)**: 7-day TTL, hashed (SHA-256) in `RefreshToken` table, stored in `HttpOnly`, `SameSite=Lax`, `Path=/api/auth` cookie (`refresh_token`). Rotated on every `/api/auth/refresh`; revoked on `/api/auth/logout` and password change.
  - **Swagger / API Client Support**: `JwtStrategy` extracts the access token from `access_token` cookie first, falling back to `Authorization: Bearer <token>` so Swagger UI and curl/Postman work effortlessly alongside the browser SPA.
- **No Public Signup & Auto-Generated Initial Passwords**: Accounts are created exclusively via HR Admin (`POST /api/employees`) or database seed. HR does **not** input a password when creating an employee; the backend cryptographically generates a strong temporary password (`crypto.randomBytes`, 12 characters), stores its `bcrypt` hash with `mustChangePassword = true`, and returns `generatedPassword` **once** in the response so HR can copy and share it with the employee.
- **Password Change Suggestion**: `GET /api/auth/me` and `POST /api/auth/login` expose `mustChangePassword`. While `true`, the UI displays a persistent Bahasa Indonesia suggestion banner prompting the employee to change their password (without blocking urgent attendance actions). Completing `PATCH /api/auth/change-password` sets `mustChangePassword = false`.

### 3.2 Role-Based Access Control (RBAC)

| Capability | `EMPLOYEE` | `HR_ADMIN` |
|---|:---:|:---:|
| Login / Refresh / Logout / View own profile / Change own password | Yes | Yes |
| Submit own WFH Clock-In & Clock-Out | Yes | Yes |
| View own attendance history & own proof photos | Yes | Yes |
| Edit or delete submitted attendance records | **No** | **No (View-Only)** |
| View all employees' attendance records & KPIs & proof photos | No | Yes |
| Employee Master CRUD (Create / Read / Update / Soft-Delete / Reset Password) | No | Yes |
| Department Master CRUD | No | Yes |

---

## 4. WFH Photo Upload & Storage Design

- **Abstraction**: `StorageService` interface (`save(file, folder)`, `readStream(key)`, `exists(key)`, `delete(key)`) backed by `LocalDiskStorageService` writing to a mounted Docker volume (`/app/uploads`).
- **Validation**:
  - Allowed formats: **JPEG, PNG, WebP** — validated by both MIME header and file magic bytes (prevents spoofed extensions).
  - Max file size: **5 MB** (enforced in NestJS Multer/pipe and Nginx `client_max_body_size 10m`).
  - Filenames are never trusted; stored as `<folder>/<YYYY-MM>/<uuid>.<ext>`.
- **Authenticated Retrieval**:
  - Photos are **not** served publicly by Nginx.
  - Endpoint `GET /api/attendances/:id/photo/:kind` (`kind` = `clock-in` | `clock-out`) is protected by `JwtAuthGuard`.
  - Access is granted only if `user.role === 'HR_ADMIN'` OR `attendance.employeeId === user.id`; otherwise returns `403 Forbidden`.
  - Served with `Content-Type`, `Cache-Control: private, max-age=3600`, and `X-Content-Type-Options: nosniff`.

---

## 5. REST API Specification & Contracts

All endpoints are prefixed with `/api`, validated globally via NestJS `ValidationPipe`, and wrapped in standardized JSON response envelopes (with `/api/docs` serving interactive Swagger / OpenAPI documentation).

See the dedicated **[REST API Specification & Contracts](./API.md)** document for the full reference, including:

- [Standardized Response Envelopes & Error Code Catalog](./API.md#1-standardized-response-envelopes)
- [Shared Data Schemas](./API.md#2-shared-data-schemas)
- [Auth Endpoints (`/api/auth`)](./API.md#3-auth-endpoints-apiauth)
- [Departments Endpoints (`/api/departments`)](./API.md#4-departments-endpoints-apidepartments)
- [Employees Endpoints (`/api/employees`)](./API.md#5-employees-endpoints-apiemployees)
- [Attendances Endpoints (`/api/attendances`)](./API.md#6-attendances-endpoints-apiattendances)
- [Health Endpoint (`/api/health`)](./API.md#7-health-endpoint-apihealth)

---

## 6. Frontend Design (`apps/web`)

### 6.1 Visual & Language Direction

- **Language**: All UI navigation, headings, form labels, validation messages, empty states, confirmation dialogs, and toast notifications in **Bahasa Indonesia**.
- **Date & Time Display**: Formatted in `id-ID` locale with `Asia/Jakarta` timezone (e.g., `Selasa, 8 Desember 2026`, `08:32 WIB`).
- **UI Kit**: TailwindCSS + ShadcnUI components with clean, high-contrast HRIS workspace aesthetic (sidebar navigation, responsive mobile drawer, clear status badges).

### 6.2 Route Map & Navigation

| Route | Allowed Role | Page Name (ID) | Key Features |
|---|---|---|---|
| `/login` | Public | Masuk ke DexaHRIS | Email & password form, validation, demo credentials hint (dev/seed mode) |
| `/attendance` | `EMPLOYEE`, `HR_ADMIN` | Presensi WFH | `LiveWibClock`, today's status badge + reminder banner when clocked in without clock-out, Clock-In form (`PhotoCaptureInput` required + notes) & mandatory Clock-Out form (`PhotoCaptureInput` required + notes), recent 5 records |
| `/attendance/history` | `EMPLOYEE`, `HR_ADMIN` | Riwayat Presensi | Date range & status filter (`Lengkap`, `Belum Clock-Out`, `Tidak Lengkap`), paginated table (Tanggal, Jam Masuk, Foto Masuk, Jam Keluar, Foto Keluar, Durasi, Status, Catatan), `PhotoLightboxModal` |
| `/profile` | `EMPLOYEE`, `HR_ADMIN` | Profil & Keamanan | Read-only employee identity card + Ubah Kata Sandi form (clears `mustChangePassword` and dismisses reminder banner once updated) |
| `/hr/monitoring` | `HR_ADMIN` | Monitoring Presensi | 4 `StatCard` KPIs, filters (rentang tanggal, cari nama/NIK, departemen, status including `Tidak Lengkap`), paginated view-only table, `PhotoLightboxModal` |
| `/hr/employees` | `HR_ADMIN` | Data Karyawan | Search, department & status filter, paginated table, Tambah Karyawan dialog (no password field -> shows one-time `GeneratedPasswordModal` with copy button), Edit Karyawan dialog, Reset Kata Sandi action (shows one-time `GeneratedPasswordModal`), Nonaktifkan/Hapus confirmation |
| `/hr/departments` | `HR_ADMIN` | Data Departemen | Department list with employee count, Tambah/Edit/Hapus Departemen dialogs with conflict handling |

### 6.3 Highlighted Custom Components (`src/components/custom/`)

1. **`PhotoCaptureInput`**: Dual-mode WFH proof photo input supporting:
   - Drag-and-drop & file picker (`image/jpeg`, `image/png`, `image/webp`, max 5 MB client validation with Bahasa Indonesia error messages).
   - Live browser webcam capture (`navigator.mediaDevices.getUserMedia` + canvas snapshot to JPEG `File`) with camera preview, capture button, and retake/remove controls.
   - Graceful fallback to file upload if camera permission is denied or unavailable.
2. **`LiveWibClock`**: Displays live date and time synchronized to `Asia/Jakarta` (WIB) with optional server-offset awareness.
3. **`PhotoLightboxModal`**: Accessible modal viewer for authenticated attendance proof photos showing employee name, NIK, date, and exact clock-in/clock-out timestamp.
4. **`StatCard`**: Reusable KPI summary card for HR Monitoring dashboard.
5. **`DataTablePagination`**: Reusable table pagination + empty/loading skeleton wrapper.
6. **`PasswordChangeBanner`**: Persistent reminder banner rendered in the authenticated layout whenever `user.mustChangePassword === true` (*"Anda masih menggunakan kata sandi sementara. Demi keamanan akun, disarankan untuk segera mengganti kata sandi Anda."*), linking directly to `/profile`.
7. **`GeneratedPasswordModal`**: One-time modal displayed to HR after creating an employee or resetting a password, with click-to-copy (`Salin Kata Sandi`) and a notice that the temporary password will not be shown again.

---

## 7. Docker, Nginx & Seeding

### 7.1 `docker-compose.yml` (One-Command Reviewer Setup)

Running `docker compose up --build` starts:
1. **`postgres`**: PostgreSQL 16 with persistent volume & `pg_isready` healthcheck.
2. **`api`**: Runs `prisma migrate deploy`, runs idempotent `prisma db seed`, and starts the NestJS server on internal port `3000` with persistent `/app/uploads` volume.
3. **`nginx`**: Serves the compiled Vite SPA from `/usr/share/nginx/html`, routes `/api/*` and `/api/docs*` to `api:3000`, exposes port `8080:80` (or `80:80` via env `APP_PORT`, default `8080` to avoid root port conflicts on Linux/macOS).

### 7.2 `docker-compose.dev.yml` (Local Development)

Runs only `postgres` on port `5432` so developers can run `pnpm dev` (`apps/api` watch mode + `apps/web` Vite HMR with `/api` proxy to `localhost:3000`).

### 7.3 Idempotent Seed Data (`apps/api/prisma/seed.ts`)

Safe to re-run without duplicating rows:
- **4 Departments**: `ENG` (Engineering), `HR` (Human Resources), `FIN` (Finance), `OPS` (Operations).
- **Demo Accounts** (documented clearly in README for reviewers):
  - **HR Admin**: `hr@dexahris.local` / `Password123!` (`EMP-001`)
  - **Employees**: 4 sample employees (`EMP-002` .. `EMP-005`, e.g., `budi@dexahris.local`, `siti@dexahris.local`, `andi@dexahris.local`, `dewi@dexahris.local`, all with `Password123!`).
- **Sample Attendances**: Pre-populated WFH records across the last 5 days, complete with generated valid PNG placeholder proof images written into `/app/uploads` so the HR Monitoring table and Photo Lightbox work immediately after startup.

---

## 8. Verification & Testing Strategy

1. **Backend Unit Tests (Jest)**:
   - Auth password verification, cookie/token issuance, inactive/deleted employee login rejection.
   - Attendance business rules: WIB date boundary calculation, mandatory photo validation on both clock-in and clock-out, duplicate clock-in (`409`), clock-out without clock-in (`400`), duplicate clock-out (`409`), and derived `INCOMPLETE` status for past days missing clock-out.
   - Employee auto-generated password flow (`mustChangePassword = true` on create & reset, cleared on self-service password change), soft-delete & HR self-delete/self-demote guardrails.
   - Storage magic-byte & size validation.
2. **Backend E2E Tests (Jest + Supertest)**:
   - Full HTTP flow against PostgreSQL: login -> cookie auth -> employee CRUD -> department CRUD & conflict -> clock-in multipart photo upload -> clock-out -> photo authorization check (owner vs HR vs other employee `403`) -> HR monitoring filters -> soft delete invalidates login while keeping attendance history.
3. **Frontend Component Tests (Vitest + React Testing Library)**:
   - `PhotoCaptureInput` (file selection preview, invalid type/size rejection, clear/retake).
   - Login form validation & submission.
   - Role-based route guard (employee blocked from `/hr/*`, HR allowed).
4. **End-to-End Docker Smoke Verification**:
   - `docker compose up --build -d` -> verify `/api/health`, `/api/docs`, login, WFH attendance submission with photo, HR monitoring & photo preview through Nginx.
