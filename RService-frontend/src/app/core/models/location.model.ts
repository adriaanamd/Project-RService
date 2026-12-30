import { UserRole } from './user.model';

export interface LiveLocation {
  userId: string;
  fullName: string;
  initials: string;
  role: UserRole;
  lat: number;
  lng: number;
  accuracy?: number | null;
  updatedAt: string;
  isActive: boolean;
  isFallbackDriver?: boolean;
  subtitle?: string;
}
