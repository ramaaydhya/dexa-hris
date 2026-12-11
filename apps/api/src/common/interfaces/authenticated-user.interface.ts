import { Role } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}
