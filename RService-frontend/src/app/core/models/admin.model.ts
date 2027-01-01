import { ParentLinkStatus, UserRole } from './user.model';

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
  phone?: string | null;
  createdAt: string;
  serviceCode?: string | null;
  maxStudents?: number | null;
  plateNumber?: string | null;
  bodyNumber?: string | null;
  isSharingLocation?: boolean;
  driverId?: string | null;
  gradeSection?: string | null;
  userCode?: string | null;
  anonId?: string | null;
  isAbsentToday?: boolean;
}

export interface AdminUpdateUserInput {
  userId: string;
  fullName?: string;
  phone?: string;
  gradeSection?: string;
  plateNumber?: string;
  bodyNumber?: string;
}

export interface AdminParentLinkRecord {
  id: string;
  studentId: string;
  studentName: string;
  gradeSection: string;
  userCode: string;
  parentId: string;
  parentName: string;
  driverName?: string | null;
  status: ParentLinkStatus;
  createdAt?: string;
}

export interface AdminFeedbackRecord {
  id: string;
  studentId: string;
  studentName: string;
  driverId: string;
  driverName: string;
  comment: string;
  rating: number | null;
  createdAt: string;
}

export interface AdminConsentRecord {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  type: 'data_privacy' | 'minor_guardian' | 'terms';
  isMinor: boolean;
  guardianName?: string | null;
  acceptedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorName?: string;
  action: string;
  targetId: string | null;
  targetName?: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}
