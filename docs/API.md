# DexaHRIS — REST API Specification & Contracts

> **Parent Spec**: [Technical Specification & Architecture](./SPEC.md)  
> **Base Path**: `/api`  
> **Interactive OpenAPI / Swagger UI**: `/api/docs`

All endpoints are prefixed with `/api`. Interactive OpenAPI / Swagger UI (with full envelope and DTO schemas) is available at `/api/docs`.  
Request validation uses a global NestJS `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) with structured per-field error output.

---

## 1. Standardized Response Envelopes

Every JSON endpoint is wrapped by `ResponseEnvelopeInterceptor` (for `2xx` responses) and `AllExceptionsFilter` (for `4xx`/`5xx` errors).

### 1.1 Success — Standard Payload (`200 OK` / `201 Created`)
Used for single-resource reads, mutations, auth responses, summary KPIs, health check, and non-paginated lists.

```json
{
  "success": true,
  "message": "OK",
  "data": { "...": "..." },
  "timestamp": "2026-12-08T01:30:00.000Z"
}
```

| Field | Type | Description |
|---|---|---|
| `success` | `true` | Always `true` for `2xx` responses |
| `message` | `string` | Human-readable status message (`"OK"` by default, or Bahasa Indonesia confirmation for mutations) |
| `data` | `T` | Endpoint-specific payload object or array |
| `timestamp` | `string` (ISO-8601 UTC) | Server UTC timestamp when the response was generated |

### 1.2 Success with Metadata — Paginated Collection (`200 OK`)
Used by paginated endpoints (`GET /api/employees`, `GET /api/attendances/me`, `GET /api/attendances`).

```json
{
  "success": true,
  "message": "OK",
  "data": [
    { "...": "..." }
  ],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 42,
    "totalPages": 5
  },
  "timestamp": "2026-12-08T01:30:00.000Z"
}
```

| Field | Type | Description |
|---|---|---|
| `data` | `T[]` | Items for the requested page |
| `meta.page` | `number` | Current 1-based page number |
| `meta.limit` | `number` | Page size (`1..100`) |
| `meta.total` | `number` | Total matching records across all pages |
| `meta.totalPages` | `number` | Total pages (`Math.max(1, Math.ceil(total / limit))`) |

### 1.3 Success — Message-Only Action (`200 OK`)
Used by endpoints that perform an action without returning an entity (`POST /api/auth/logout`, `PATCH /api/auth/change-password`, `DELETE /api/departments/:id`, `DELETE /api/employees/:id`).

```json
{
  "success": true,
  "message": "Departemen berhasil dihapus.",
  "data": null,
  "timestamp": "2026-12-08T01:30:00.000Z"
}
```

### 1.4 Error — Domain, Auth, RBAC, Conflict, or Server Error (`4xx` / `5xx`)
Returned for all exceptions without field-level validation breakdowns.

```json
{
  "success": false,
  "error": {
    "statusCode": 409,
    "code": "CONFLICT",
    "message": "Anda sudah melakukan clock-in hari ini."
  },
  "path": "/api/attendances/clock-in",
  "timestamp": "2026-12-08T01:30:00.000Z"
}
```

### 1.5 Error — Validation Error with Field Details (`400 Bad Request`)
Returned when DTO / query validation fails (`ValidationPipe`).

```json
{
  "success": false,
  "error": {
    "statusCode": 400,
    "code": "VALIDATION_ERROR",
    "message": "Format email tidak valid., Kata sandi minimal 8 karakter.",
    "details": [
      { "field": "email", "messages": ["Format email tidak valid."] },
      { "field": "password", "messages": ["Kata sandi minimal 8 karakter."] }
    ]
  },
  "path": "/api/auth/login",
  "timestamp": "2026-12-08T01:30:00.000Z"
}
```

### 1.6 Binary Stream Exception (Non-JSON)
`GET /api/attendances/:id/photo/:kind` bypasses the JSON envelope on `200 OK` and streams raw image bytes (`Content-Type: image/jpeg | image/png | image/webp`, `Cache-Control: private, max-age=3600`, `X-Content-Type-Options: nosniff`). Any failure (`400`, `401`, `403`, `404`) still returns the standard JSON Error Envelope.

### 1.7 Error Code Catalog

| HTTP Status | `error.code` | Typical Cause |
|---:|---|---|
| `400` | `VALIDATION_ERROR` | DTO / query validation failure (`details` included) |
| `400` | `BAD_REQUEST` | Invalid UUID param, missing/invalid upload photo, invalid business precondition (e.g. clock-out before clock-in, self-delete/self-demote) |
| `401` | `UNAUTHORIZED` | Missing/expired/invalid JWT or refresh cookie, wrong credentials, inactive/deleted account |
| `403` | `FORBIDDEN` | Authenticated user lacks `HR_ADMIN` role or does not own the requested attendance photo |
| `404` | `NOT_FOUND` | Record or photo file does not exist (including Prisma `P2025`) |
| `409` | `CONFLICT` | Duplicate unique field (`email`, `employeeCode`, department `code`/`name`, Prisma `P2002`), department has assigned employees (`P2003`), or duplicate clock-in / clock-out |
| `413` | `PAYLOAD_TOO_LARGE` | Uploaded photo exceeds Multer buffer limit |
| `500` | `DATABASE_ERROR` | Unexpected Prisma known error |
| `500` | `INTERNAL_SERVER_ERROR` | Unhandled server exception |

---

## 2. Shared Data Schemas

```ts
type Role = 'EMPLOYEE' | 'HR_ADMIN';
type EmployeeStatus = 'ACTIVE' | 'INACTIVE';
type AttendanceDerivedStatus = 'CLOCKED_IN' | 'COMPLETED' | 'INCOMPLETE';

interface DepartmentSummary {
  id: string;           // UUID
  code: string;         // e.g. "ENG"
  name: string;         // e.g. "Engineering"
}

interface Department extends DepartmentSummary {
  description: string | null;
  createdAt: string;    // ISO-8601 UTC
  updatedAt: string;    // ISO-8601 UTC
}

interface DepartmentWithCounts extends Department {
  activeEmployeeCount: number; // active & not soft-deleted
  totalEmployeeCount: number;  // all assigned (including soft-deleted)
}

interface UserProfile {
  id: string;           // UUID
  employeeCode: string; // e.g. "EMP-001"
  fullName: string;
  email: string;
  phone: string | null;
  position: string;
  role: Role;
  status: EmployeeStatus;
  joinedAt: string;     // YYYY-MM-DD
  mustChangePassword: boolean;
  department: DepartmentSummary;
}

interface EmployeeItem extends UserProfile {
  departmentId: string; // UUID
  deletedAt: string | null; // ISO-8601 UTC or null
  createdAt: string;    // ISO-8601 UTC
  updatedAt: string;    // ISO-8601 UTC
}

interface AttendanceRecord {
  id: string;           // UUID
  employeeId: string;   // UUID
  attendanceDate: string;      // YYYY-MM-DD (WIB)
  clockInAt: string;           // ISO-8601 UTC
  clockInPhotoUrl: string;     // "/api/attendances/:id/photo/clock-in"
  clockOutAt: string | null;   // ISO-8601 UTC or null
  clockOutPhotoUrl: string | null; // "/api/attendances/:id/photo/clock-out" or null
  status: AttendanceDerivedStatus;
  durationMinutes: number | null;  // integer >= 0 when clocked out, else null
  notes: string | null;
  createdAt: string;    // ISO-8601 UTC
  updatedAt: string;    // ISO-8601 UTC
}

interface HrAttendanceRecord extends AttendanceRecord {
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string;
    position: string;
    status: EmployeeStatus;
    deletedAt: string | null;
    department: DepartmentSummary;
  };
}
```

---

## 3. Auth Endpoints (`/api/auth`)

### `POST /api/auth/login`
- **Auth**: Public
- **Request Body (`application/json`)**:
  ```json
  {
    "email": "hr@dexahris.local",
    "password": "Password123!"
  }
  ```
  - `email`: required, valid email (trimmed & lowercased)
  - `password`: required, string, min 8 chars
- **Response (`200 OK`)** — Sets `HttpOnly` cookies `access_token` (`Path=/api`) and `refresh_token` (`Path=/api/auth`):
  ```json
  {
    "success": true,
    "message": "Login berhasil.",
    "data": {
      "user": {
        "id": "c4a2e6d1-3f2b-4a8e-9b1c-1234567890ab",
        "employeeCode": "EMP-001",
        "fullName": "Rina Wijaya",
        "email": "hr@dexahris.local",
        "phone": "081234567890",
        "position": "HR Manager",
        "role": "HR_ADMIN",
        "status": "ACTIVE",
        "joinedAt": "2024-01-10",
        "mustChangePassword": false,
        "department": { "id": "a1b2c3d4-...", "code": "HR", "name": "Human Resources" }
      }
    },
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED` (invalid credentials or inactive/deleted account).

### `POST /api/auth/refresh`
- **Auth**: `refresh_token` HttpOnly cookie
- **Request Body**: None
- **Response (`200 OK`)** — Revokes old refresh token and sets rotated `access_token` & `refresh_token` cookies:
  ```json
  {
    "success": true,
    "message": "Sesi berhasil diperbarui.",
    "data": {
      "user": { "...UserProfile" }
    },
    "timestamp": "2026-12-08T01:45:00.000Z"
  }
  ```
- **Errors**: `401 UNAUTHORIZED` (missing, expired, revoked, or inactive account).

### `POST /api/auth/logout`
- **Auth**: Public / Cookie (`refresh_token` revoked if present)
- **Request Body**: None
- **Response (`200 OK`)** — Clears `access_token` & `refresh_token` cookies:
  ```json
  {
    "success": true,
    "message": "Berhasil keluar dari sistem.",
    "data": null,
    "timestamp": "2026-12-08T09:00:00.000Z"
  }
  ```

### `GET /api/auth/me`
- **Auth**: Authenticated (`access_token` cookie or `Authorization: Bearer <token>`)
- **Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "message": "OK",
    "data": { "...UserProfile" },
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `401 UNAUTHORIZED`.

### `PATCH /api/auth/change-password`
- **Auth**: Authenticated
- **Request Body (`application/json`)**:
  ```json
  {
    "currentPassword": "TempPass123!",
    "newPassword": "NewStrongPass123!"
  }
  ```
  - `currentPassword`: required, non-empty string
  - `newPassword`: required, string, min 8 chars (must differ from `currentPassword`)
- **Response (`200 OK`)** — Sets `mustChangePassword = false`, revokes all prior refresh tokens, and clears `access_token` & `refresh_token` cookies (user must log in again manually):
  ```json
  {
    "success": true,
    "message": "Kata sandi berhasil diperbarui. Silakan masuk kembali dengan kata sandi baru Anda.",
    "data": null,
    "timestamp": "2026-12-08T01:35:00.000Z"
  }
  ```
- **Errors**: `400 VALIDATION_ERROR` / `400 BAD_REQUEST` (wrong current password or same password), `401 UNAUTHORIZED`.

---

## 4. Departments Endpoints (`/api/departments`)

### `GET /api/departments`
- **Auth**: Authenticated (`EMPLOYEE` or `HR_ADMIN`)
- **Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "message": "OK",
    "data": [
      {
        "id": "a1b2c3d4-e5f6-4789-abcd-ef0123456789",
        "code": "ENG",
        "name": "Engineering",
        "description": "Tim pengembangan perangkat lunak",
        "activeEmployeeCount": 3,
        "totalEmployeeCount": 3,
        "createdAt": "2026-12-08T01:00:00.000Z",
        "updatedAt": "2026-12-08T01:00:00.000Z"
      }
    ],
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `401 UNAUTHORIZED`.

### `POST /api/departments`
- **Auth**: `HR_ADMIN`
- **Request Body (`application/json`)**:
  ```json
  {
    "code": "IT",
    "name": "Information Technology",
    "description": "Tim pengembangan teknologi informasi"
  }
  ```
  - `code`: required, string, max 20 chars (trimmed & uppercased, unique)
  - `name`: required, string, max 100 chars (trimmed, unique)
  - `description`: optional, string, max 255 chars
- **Response (`201 Created`)**:
  ```json
  {
    "success": true,
    "message": "Departemen berhasil ditambahkan.",
    "data": {
      "id": "a1b2c3d4-e5f6-4789-abcd-ef0123456789",
      "code": "IT",
      "name": "Information Technology",
      "description": "Tim pengembangan teknologi informasi",
      "createdAt": "2026-12-08T01:30:00.000Z",
      "updatedAt": "2026-12-08T01:30:00.000Z"
    },
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `409 CONFLICT` (duplicate `code` or `name`).

### `PATCH /api/departments/:id`
- **Auth**: `HR_ADMIN`
- **Path Params**: `id` (UUID v4)
- **Request Body (`application/json`)**: Partial of `CreateDepartmentDto` (`code?`, `name?`, `description?`)
- **Response (`200 OK`)**: `{ success: true, message: "Departemen berhasil diperbarui.", data: Department, timestamp }`
- **Errors**: `400 BAD_REQUEST` / `VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CONFLICT`.

### `DELETE /api/departments/:id`
- **Auth**: `HR_ADMIN`
- **Path Params**: `id` (UUID v4)
- **Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "message": "Departemen berhasil dihapus.",
    "data": null,
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `400 BAD_REQUEST`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CONFLICT` (employees still assigned).

---

## 5. Employees Endpoints (`/api/employees`)

All endpoints under `/api/employees` require `HR_ADMIN`.

### `GET /api/employees`
- **Auth**: `HR_ADMIN`
- **Query Params**:
  | Param | Type | Default | Constraints |
  |---|---|---|---|
  | `page` | `integer` | `1` | `>= 1` |
  | `limit` | `integer` | `10` | `1..100` |
  | `search` | `string` | — | Case-insensitive match on `fullName`, `employeeCode`, `email`, `position` |
  | `departmentId` | `uuid` | — | Filter by department UUID |
  | `status` | `ACTIVE \| INACTIVE` | — | Filter by employee status |
  | `includeDeleted` | `boolean` | `false` | Include soft-deleted employees when `true` |
- **Response (`200 OK`, Paginated Envelope)**:
  ```json
  {
    "success": true,
    "message": "OK",
    "data": [ { "...EmployeeItem" } ],
    "meta": { "page": 1, "limit": 10, "total": 5, "totalPages": 1 },
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`.

### `GET /api/employees/:id`
- **Auth**: `HR_ADMIN`
- **Path Params**: `id` (UUID v4)
- **Response (`200 OK`)**: `{ success: true, message: "OK", data: EmployeeItem, timestamp }`
- **Errors**: `400 BAD_REQUEST`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`.

### `POST /api/employees`
- **Auth**: `HR_ADMIN`
- **Request Body (`application/json`)** (no password input — backend generates a 12-char temporary password):
  ```json
  {
    "employeeCode": "EMP-010",
    "fullName": "Fajar Nugroho",
    "email": "fajar@dexahris.local",
    "phone": "081234567890",
    "position": "Backend Engineer",
    "departmentId": "a1b2c3d4-e5f6-4789-abcd-ef0123456789",
    "role": "EMPLOYEE",
    "joinedAt": "2026-01-15"
  }
  ```
  - `employeeCode`: required, max 30 chars (trimmed & uppercased, unique)
  - `fullName`: required, max 120 chars (trimmed)
  - `email`: required, valid email, max 150 chars (trimmed & lowercased, unique)
  - `phone`: optional, max 30 chars
  - `position`: required, max 100 chars
  - `departmentId`: required, UUID v4 (must exist)
  - `role`: optional (`EMPLOYEE` \| `HR_ADMIN`, default `EMPLOYEE`)
  - `joinedAt`: required, ISO date string (`YYYY-MM-DD`)
- **Response (`201 Created`)**:
  ```json
  {
    "success": true,
    "message": "Karyawan berhasil ditambahkan.",
    "data": {
      "employee": { "...EmployeeItem (mustChangePassword: true)" },
      "generatedPassword": "Kx7mP2qR9vL4"
    },
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND` (department not found), `409 CONFLICT` (duplicate `employeeCode` or `email`).

### `PATCH /api/employees/:id`
- **Auth**: `HR_ADMIN`
- **Path Params**: `id` (UUID v4)
- **Request Body (`application/json`)**: Partial of `CreateEmployeeDto` plus optional `status` (`ACTIVE` \| `INACTIVE`). Setting `status: "INACTIVE"` immediately revokes all active refresh tokens.
- **Response (`200 OK`)**: `{ success: true, message: "Data karyawan berhasil diperbarui.", data: EmployeeItem, timestamp }`
- **Errors**: `400 VALIDATION_ERROR` / `400 BAD_REQUEST` (editing soft-deleted employee, or HR self-demote / self-deactivate), `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CONFLICT`.

### `PATCH /api/employees/:id/reset-password`
- **Auth**: `HR_ADMIN`
- **Path Params**: `id` (UUID v4)
- **Request Body**: None
- **Response (`200 OK`)** — Generates new 12-char password, sets `mustChangePassword = true`, revokes active refresh tokens:
  ```json
  {
    "success": true,
    "message": "Kata sandi karyawan berhasil direset.",
    "data": {
      "employeeId": "c4a2e6d1-3f2b-4a8e-9b1c-1234567890ab",
      "employeeCode": "EMP-010",
      "fullName": "Fajar Nugroho",
      "email": "fajar@dexahris.local",
      "generatedPassword": "Tn4bW8zH5cJ9"
    },
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `400 BAD_REQUEST`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND` (employee missing or soft-deleted).

### `DELETE /api/employees/:id`
- **Auth**: `HR_ADMIN`
- **Path Params**: `id` (UUID v4)
- **Response (`200 OK`)** — Soft-deletes employee (`deletedAt = now()`, `status = INACTIVE`) and revokes active refresh tokens while preserving attendance history:
  ```json
  {
    "success": true,
    "message": "Karyawan berhasil dinonaktifkan. Riwayat presensi tetap tersimpan.",
    "data": null,
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `400 BAD_REQUEST` (HR admin attempting to delete own account), `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`.

---

## 6. Attendances Endpoints (`/api/attendances`)

### `GET /api/attendances/today`
- **Auth**: Authenticated
- **Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "message": "OK",
    "data": {
      "serverTime": "2026-12-08T01:32:15.000Z",
      "timeZone": "Asia/Jakarta",
      "attendanceDate": "2026-12-08",
      "record": { "...AttendanceRecord or null" }
    },
    "timestamp": "2026-12-08T01:32:15.000Z"
  }
  ```
- **Errors**: `401 UNAUTHORIZED`.

### `POST /api/attendances/clock-in`
- **Auth**: Authenticated
- **Request Body (`multipart/form-data`)**:
  | Field | Type | Required | Constraints |
  |---|---|---|---|
  | `photo` | `binary` | **Yes** | JPEG, PNG, or WebP (magic-byte validated), max 5 MB |
  | `notes` | `string` | No | Trimmed, max 500 chars |
- **Response (`201 Created`)**:
  ```json
  {
    "success": true,
    "message": "Clock-in WFH berhasil dicatat.",
    "data": {
      "id": "f8e7d6c5-b4a3-4210-9876-543210fedcba",
      "employeeId": "c4a2e6d1-3f2b-4a8e-9b1c-1234567890ab",
      "attendanceDate": "2026-12-08",
      "clockInAt": "2026-12-08T01:30:00.000Z",
      "clockInPhotoUrl": "/api/attendances/f8e7d6c5-b4a3-4210-9876-543210fedcba/photo/clock-in",
      "clockOutAt": null,
      "clockOutPhotoUrl": null,
      "status": "CLOCKED_IN",
      "durationMinutes": null,
      "notes": "WFH — mulai sprint baru",
      "createdAt": "2026-12-08T01:30:00.000Z",
      "updatedAt": "2026-12-08T01:30:00.000Z"
    },
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `400 BAD_REQUEST` / `VALIDATION_ERROR` (missing photo, invalid image magic bytes, file > 5 MB, notes > 500 chars), `401 UNAUTHORIZED`, `409 CONFLICT` (already clocked in today), `413 PAYLOAD_TOO_LARGE`.

### `POST /api/attendances/clock-out`
- **Auth**: Authenticated
- **Request Body (`multipart/form-data`)**:
  | Field | Type | Required | Constraints |
  |---|---|---|---|
  | `photo` | `binary` | **Yes** | JPEG, PNG, or WebP (magic-byte validated), max 5 MB |
  | `notes` | `string` | No | Trimmed, max 500 chars (appended to existing notes if present) |
- **Response (`201 Created`)**:
  ```json
  {
    "success": true,
    "message": "Clock-out WFH berhasil dicatat.",
    "data": { "...AttendanceRecord (status: COMPLETED, clockOutAt & clockOutPhotoUrl populated, durationMinutes computed)" },
    "timestamp": "2026-12-08T10:15:00.000Z"
  }
  ```
- **Errors**: `400 BAD_REQUEST` (missing/invalid photo or not yet clocked in today), `401 UNAUTHORIZED`, `409 CONFLICT` (already clocked out today), `413 PAYLOAD_TOO_LARGE`.

### `GET /api/attendances/me`
- **Auth**: Authenticated
- **Query Params**:
  | Param | Type | Default | Constraints |
  |---|---|---|---|
  | `page` | `integer` | `1` | `>= 1` |
  | `limit` | `integer` | `10` | `1..100` |
  | `startDate` | `string` | — | `YYYY-MM-DD` (inclusive) |
  | `endDate` | `string` | — | `YYYY-MM-DD` (inclusive) |
  | `status` | `CLOCKED_IN \| COMPLETED \| INCOMPLETE` | — | Derived attendance status filter |
- **Response (`200 OK`, Paginated Envelope)**:
  ```json
  {
    "success": true,
    "message": "OK",
    "data": [ { "...AttendanceRecord" } ],
    "meta": { "page": 1, "limit": 10, "total": 12, "totalPages": 2 },
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`.

### `GET /api/attendances`
- **Auth**: `HR_ADMIN` (**View-Only** — no edit/delete endpoints exist)
- **Query Params**: All `GET /api/attendances/me` params plus:
  | Param | Type | Default | Constraints |
  |---|---|---|---|
  | `search` | `string` | — | Case-insensitive match on employee `fullName`, `employeeCode`, `email` |
  | `departmentId` | `uuid` | — | Filter by employee department UUID |
- **Response (`200 OK`, Paginated Envelope)**:
  ```json
  {
    "success": true,
    "message": "OK",
    "data": [ { "...HrAttendanceRecord" } ],
    "meta": { "page": 1, "limit": 10, "total": 25, "totalPages": 3 },
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`.

### `GET /api/attendances/summary`
- **Auth**: `HR_ADMIN`
- **Query Params**:
  - `date` (optional, `YYYY-MM-DD`, defaults to today in WIB)
- **Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "message": "OK",
    "data": {
      "date": "2026-12-08",
      "activeEmployees": 5,
      "presentToday": 4,
      "clockedOutToday": 2,
      "notYetClockedIn": 1,
      "incompletePastCount": 1
    },
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`.

### `GET /api/attendances/:id/photo/:kind`
- **Auth**: Record owner (`attendance.employeeId === user.id`) or `HR_ADMIN`
- **Path Params**:
  - `id`: UUID v4 (attendance record ID)
  - `kind`: `clock-in` \| `clock-out`
- **Response (`200 OK`, Binary Stream)**:
  - Headers: `Content-Type: image/jpeg | image/png | image/webp`, `Cache-Control: private, max-age=3600`, `X-Content-Type-Options: nosniff`
  - Body: Raw image bytes (not wrapped in JSON envelope)
- **Errors** (JSON Error Envelope): `400 BAD_REQUEST` (invalid `id` or `kind`), `401 UNAUTHORIZED`, `403 FORBIDDEN` (other employee), `404 NOT_FOUND` (record, photo key, or file missing).

---

## 7. Health Endpoint (`/api/health`)

### `GET /api/health`
- **Auth**: Public
- **Response (`200 OK`)**:
  ```json
  {
    "success": true,
    "message": "OK",
    "data": {
      "status": "ok",
      "database": "up"
    },
    "timestamp": "2026-12-08T01:30:00.000Z"
  }
  ```
- **Errors**: `500 INTERNAL_SERVER_ERROR` / `DATABASE_ERROR` if PostgreSQL connectivity check fails.
