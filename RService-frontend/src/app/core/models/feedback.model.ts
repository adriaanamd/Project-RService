export interface ServiceFeedback {
  id: string;
  studentId: string;
  studentName: string;
  driverId: string;
  comment: string;
  rating?: number | null;
  createdAt: string;
}
