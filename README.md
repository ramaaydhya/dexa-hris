# DexaHRIS

## Background

**DexaHRIS** is a mini-HRIS (Human Resource Information System) built for managing employee master data and Work-From-Home (WFH) employee attendance with photo proof verification.

It fulfills two core web workflows inside a unified role-based application (with Bahasa Indonesia UI copy and `Asia/Jakarta` / WIB timezone):

1. **Employee WFH Attendance Recorder** — Employees log in, record daily WFH clock-in and mandatory clock-out (each with server-captured date/time and a required WFH photo proof via file upload or live webcam), and review their own attendance history.
2. **Employee Monitoring** — HR Admins manage master employee & department data (CRUD with soft delete to preserve history) and perform view-only monitoring of submitted WFH attendance records and photo proofs.

## Tech Stack

- **Monorepo**: `pnpm` workspaces (`apps/api`, `apps/web`)
- **Backend (`apps/api`)**: TypeScript, NestJS (modular monolith with strict bounded-context modules), Prisma ORM, Swagger/OpenAPI
- **Database**: PostgreSQL
- **Frontend (`apps/web`)**: React.js (Vite), TypeScript, TailwindCSS, ShadcnUI, React Router, TanStack Query, React Hook Form, Zod
- **Containerization**: Docker & Docker Compose
- **Reverse Proxy**: Nginx (serves SPA + proxies `/api/*` & `/api/docs`)
- **Testing**: Jest + Supertest (backend unit & E2E), Vitest + React Testing Library (frontend)

## User Stories

### Employee Stories

- **US-1**: As an employee, I want to log in with my email and password so I can access the system securely.
- **US-2**: As an employee, I want to submit my daily WFH clock-in and mandatory clock-out (each with server-captured date/time and a required WFH photo proof via upload or webcam).
- **US-3**: As an employee, I want to view all of my own attendance records (including incomplete past days missing clock-out), filter them by date range, and preview my uploaded proof photos.
- **US-4**: As an employee, I want to view my profile, see a reminder to change my auto-generated initial password, and change my own password.

### HR Admin Stories

- **US-5**: As an HR admin, I want to view, search, filter, create (with an auto-generated temporary password shown once), edit, and soft-delete employee master data, as well as trigger a password reset when needed.
- **US-6**: As an HR admin, I want to manage department master data (create, view, update, delete).
- **US-7**: As an HR admin, I want to monitor (view-only) attendance records of any employee with summary KPIs, date/department/search filters, and photo proof inspection.
- **US-8**: As an HR admin, I can also submit my own WFH attendance as an employee.

## Quick Start (Docker Compose)

Start PostgreSQL, NestJS API (auto-runs Prisma migrations & idempotent seed), and the Nginx + React SPA with one command:

```bash
docker compose up --build
```

- **Web App**: `http://localhost:8080` (configurable via `APP_PORT`)
- **Swagger / OpenAPI Docs**: `http://localhost:8080/api/docs`
- **Health Check**: `http://localhost:8080/api/health`

### Seeded Demo Accounts

| Role | Email | Password |
|---|---|---|
| HR Admin | `hr@dexahris.local` | `Password123!` |
| Employee (Budi) | `budi@dexahris.local` | `Password123!` |
| Employee (Siti) | `siti@dexahris.local` | `Password123!` |
| Employee (Andi) | `andi@dexahris.local` | `Password123!` |
| Employee (Dewi) | `dewi@dexahris.local` | `Password123!` |

> Newly created employee accounts do **not** require HR to input a password — the backend generates a strong temporary password shown once, and the employee is prompted to change it on login.

## Local Development

```bash
# 1. Start local PostgreSQL
docker compose -f docker-compose.dev.yml up -d

# 2. Configure API environment
cp apps/api/.env.example apps/api/.env

# 3. Install dependencies, run migrations & seed
pnpm install
pnpm prisma:generate
pnpm --filter @dexa-hris/api prisma:migrate:deploy
pnpm prisma:seed

# 4. Run API & Web concurrently
pnpm dev
```

### Tests

```bash
pnpm test       # Backend Jest unit tests + Frontend Vitest component tests
pnpm test:e2e   # Backend Supertest E2E suite (requires running PostgreSQL)
```

## Architecture & Specification

See the full technical specification and architecture document in [`docs/SPEC.md`](./docs/SPEC.md) for:

- Modular monolith architecture & microservice extraction blueprint
- PostgreSQL / Prisma schema design
- REST API contracts & RBAC rules
- Photo storage & security design
- Frontend routes, Bahasa Indonesia UI copy, and custom components
- Docker, Nginx, seeding, and verification plan
