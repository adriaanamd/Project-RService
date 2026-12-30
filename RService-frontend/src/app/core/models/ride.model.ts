export type RideEventType = 'pickup' | 'drop' | 'absent';

export interface RideEvent {
  id: string;
  studentId: string;
  studentName?: string;
  driverId: string;
  driverName?: string;
  type: RideEventType;
  note?: string | null;
  createdAt: string;
  queuedOffline?: boolean;
}
