export type Role = 'EMPLOYEE' | 'HR_ADMIN';
export type EmployeeStatus = 'ACTIVE' | 'INACTIVE';
export type AttendanceStatus = 'CLOCKED_IN' | 'COMPLETED' | 'INCOMPLETE';

export interface DepartmentSummary {
  id: string;
  code: string;
  name: string;
}

export interface Department extends DepartmentSummary {
  description: string | null;
  activeEmployeeCount: number;
  totalEmployeeCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string | null;
  position: string;
  role: Role;
  status: EmployeeStatus;
  joinedAt: string;
  mustChangePassword: boolean;
  department: DepartmentSummary;
}

export interface EmployeeItem extends UserProfile {
  departmentId: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessEnvelope<T, M = undefined> {
  success: true;
  message: string;
  data: T;
  meta?: M;
  timestamp: string;
}

export interface ApiErrorDetail {
  field: string;
  messages: string[];
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    statusCode: number;
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
  path: string;
  timestamp: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  attendanceDate: string;
  clockInAt: string;
  clockInPhotoUrl: string;
  clockOutAt: string | null;
  clockOutPhotoUrl: string | null;
  status: AttendanceStatus;
  durationMinutes: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  employee?: {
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

export interface TodayAttendanceResponse {
  serverTime: string;
  timeZone: string;
  attendanceDate: string;
  record: AttendanceRecord | null;
}

export interface AttendanceSummaryResponse {
  date: string;
  activeEmployees: number;
  presentToday: number;
  clockedOutToday: number;
  notYetClockedIn: number;
  incompletePastCount: number;
}

export interface CreateEmployeeResponse {
  employee: EmployeeItem;
  generatedPassword: string;
}

export interface ResetPasswordResponse {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  email: string;
  generatedPassword: string;
}
