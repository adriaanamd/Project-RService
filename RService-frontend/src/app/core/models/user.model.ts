export type UserRole = 'student' | 'driver' | 'parent' | 'admin';
export type PublicSignupRole = 'student' | 'driver' | 'parent';
export type ParentLinkStatus = 'pending' | 'approved' | 'rejected';

export interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  createdAt: string;
}

export interface DriverDetails {
  userId: string;
  serviceCode: string;
  maxStudents: number;
  plateNumber?: string | null;
  bodyNumber?: string | null;
  isSharingLocation: boolean;
}

export interface StudentDetails {
  userId: string;
  driverId: string | null;
  gradeSection: string;
  userCode: string;
  anonId: string;
  isSharingLocation: boolean;
  isAbsentToday: boolean;
  absentDate?: string | null;
}

export interface ParentLinkView {
  linkId: string;
  studentId: string;
  parentId: string;
  studentName: string;
  parentName?: string;
  gradeSection: string;
  userCode: string;
  status: ParentLinkStatus;
  isSharingLocation: boolean;
  isAbsentToday: boolean;
  driverId: string | null;
  driverName?: string | null;
  driverPlate?: string | null;
  driverBody?: string | null;
}

export interface AssignedDriverInfo {
  driverId: string;
  fullName: string;
  phone?: string | null;
  serviceCode: string;
  plateNumber?: string | null;
  bodyNumber?: string | null;
  maxStudents: number;
  isSharingLocation: boolean;
}

export interface AssignedStudentItem {
  userId: string;
  fullName: string;
  gradeSection: string;
  userCode: string;
  isSharingLocation: boolean;
  isAbsentToday: boolean;
}

export interface SignupPayload {
  role: PublicSignupRole;
  email: string;
  fullName: string;
  password: string;
  gradeSection?: string;
  serviceCode?: string;
  studentUserCode?: string;
  isMinor: boolean;
  guardianName?: string;
}
