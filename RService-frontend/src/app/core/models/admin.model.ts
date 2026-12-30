import { UserRole } from './user.model';

export interface AdminStats {
  totalUsers: number;
  students: number;
  drivers: number;
  parents: number;
  assignedStudents: number;
  activeDriversSharing: number;
  rideEventsToday: number;
  pendingParentLinks: number;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  createdAt: string;
  serviceCode?: string | null;
  maxStudents?: number | null;
  plateNumber?: string | null;
  bodyNumber?: string | null;
  driverId?: string | null;
  gradeSection?: string | null;
  userCode?: string | null;
}

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorName?: string;
  action: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}
