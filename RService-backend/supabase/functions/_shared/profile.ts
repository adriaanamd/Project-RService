import { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.1';

export interface UserBundle {
  profile: {
    id: string;
    email: string;
    role: string;
    fullName: string;
    phone: string | null;
    avatarUrl: string | null;
    createdAt: string;
  } | null;
  driverDetails: {
    userId: string;
    serviceCode: string;
    maxStudents: number;
    plateNumber: string | null;
    bodyNumber: string | null;
    isSharingLocation: boolean;
  } | null;
  studentDetails: {
    userId: string;
    driverId: string | null;
    gradeSection: string;
    userCode: string;
    anonId: string;
    isSharingLocation: boolean;
    isAbsentToday: boolean;
    absentDate: string | null;
  } | null;
  assignedDriver: {
    driverId: string;
    fullName: string;
    phone: string | null;
    serviceCode: string;
    plateNumber: string | null;
    bodyNumber: string | null;
    maxStudents: number;
    isSharingLocation: boolean;
  } | null;
  assignedStudents: Array<{
    userId: string;
    fullName: string;
    gradeSection: string;
    userCode: string;
    isSharingLocation: boolean;
    isAbsentToday: boolean;
  }>;
  parentLinks: Array<{
    linkId: string;
    studentId: string;
    parentId: string;
    studentName: string;
    parentName?: string;
    gradeSection: string;
    userCode: string;
    status: string;
    isSharingLocation: boolean;
    isAbsentToday: boolean;
    driverId: string | null;
    driverName?: string | null;
    driverPlate?: string | null;
    driverBody?: string | null;
  }>;
}

export function mapAssignedStudents(rows: Array<Record<string, unknown>>): UserBundle['assignedStudents'] {
  return rows.map((s) => ({
    userId: String(s['user_id']),
    fullName: String((s['profiles'] as { full_name?: string } | null)?.full_name ?? 'Student'),
    gradeSection: String(s['grade_section'] ?? ''),
    userCode: String(s['user_code'] ?? ''),
    isSharingLocation: Boolean(s['is_sharing_location']),
    isAbsentToday: Boolean(s['is_absent_today']),
  }));
}

export function mapParentChildren(
  rows: Array<Record<string, unknown>>,
  parentId: string,
): UserBundle['parentLinks'] {
  return rows.map((r) => ({
    linkId: String(r['link_id']),
    studentId: String(r['student_id']),
    parentId,
    studentName: String(r['full_name'] ?? 'Student'),
    gradeSection: String(r['grade_section'] ?? ''),
    userCode: String(r['user_code'] ?? ''),
    status: String(r['status']),
    isSharingLocation: Boolean(r['is_sharing_location']),
    isAbsentToday: Boolean(r['is_absent_today']),
    driverId: (r['driver_id'] as string | null) ?? null,
    driverName: (r['driver_name'] as string | null) ?? null,
    driverPlate: (r['driver_plate'] as string | null) ?? null,
    driverBody: (r['driver_body'] as string | null) ?? null,
  }));
}

export async function fetchUserBundle(
  client: SupabaseClient,
  userId: string,
  email: string,
): Promise<UserBundle> {
  const empty: UserBundle = {
    profile: null,
    driverDetails: null,
    studentDetails: null,
    assignedDriver: null,
    assignedStudents: [],
    parentLinks: [],
  };

  const { data: prof } = await client
    .from('profiles')
    .select('id, role, full_name, phone, avatar_url, created_at')
    .eq('id', userId)
    .single();

  if (!prof) return empty;

  const bundle: UserBundle = {
    ...empty,
    profile: {
      id: String(prof.id),
      email,
      role: String(prof.role),
      fullName: String(prof.full_name),
      phone: (prof.phone as string | null) ?? null,
      avatarUrl: (prof.avatar_url as string | null) ?? null,
      createdAt: String(prof.created_at),
    },
  };

  if (prof.role === 'driver') {
    const [{ data: drv }, { data: stus }] = await Promise.all([
      client.from('drivers').select('*').eq('user_id', userId).single(),
      client
        .from('students')
        .select('user_id, grade_section, user_code, is_sharing_location, is_absent_today, profiles(full_name)')
        .eq('driver_id', userId),
    ]);

    if (drv) {
      bundle.driverDetails = {
        userId: String(drv.user_id),
        serviceCode: String(drv.service_code),
        maxStudents: Number(drv.max_students),
        plateNumber: (drv.plate_number as string | null) ?? null,
        bodyNumber: (drv.body_number as string | null) ?? null,
        isSharingLocation: Boolean(drv.is_sharing_location),
      };
    }
    bundle.assignedStudents = mapAssignedStudents((stus as Array<Record<string, unknown>>) ?? []);
  } else if (prof.role === 'student') {
    const [{ data: stu }, { data: drvRpc }, { data: links }] = await Promise.all([
      client.from('students').select('*').eq('user_id', userId).single(),
      client.rpc('get_my_driver'),
      client
        .from('parent_links')
        .select('id, student_id, parent_id, status, profiles!parent_links_parent_id_fkey(full_name)')
        .eq('student_id', userId),
    ]);

    if (stu) {
      bundle.studentDetails = {
        userId: String(stu.user_id),
        driverId: (stu.driver_id as string | null) ?? null,
        gradeSection: String(stu.grade_section ?? ''),
        userCode: String(stu.user_code),
        anonId: String(stu.anon_id),
        isSharingLocation: Boolean(stu.is_sharing_location),
        isAbsentToday: Boolean(stu.is_absent_today),
        absentDate: (stu.absent_date as string | null) ?? null,
      };
    }

    if (drvRpc) {
      bundle.assignedDriver = {
        driverId: String(drvRpc.driver_id),
        fullName: String(drvRpc.full_name),
        phone: (drvRpc.phone as string | null) ?? null,
        serviceCode: String(drvRpc.service_code),
        plateNumber: (drvRpc.plate_number as string | null) ?? null,
        bodyNumber: (drvRpc.body_number as string | null) ?? null,
        maxStudents: Number(drvRpc.max_students),
        isSharingLocation: Boolean(drvRpc.is_sharing_location),
      };
    }

    bundle.parentLinks = ((links as Array<Record<string, unknown>>) ?? []).map((l) => ({
      linkId: String(l['id']),
      studentId: String(l['student_id']),
      parentId: String(l['parent_id']),
      studentName: String(prof.full_name),
      parentName: String((l['profiles'] as { full_name?: string } | null)?.full_name ?? 'Parent'),
      gradeSection: String(stu?.grade_section ?? ''),
      userCode: String(stu?.user_code ?? ''),
      status: String(l['status']),
      isSharingLocation: Boolean(stu?.is_sharing_location),
      isAbsentToday: Boolean(stu?.is_absent_today),
      driverId: (stu?.driver_id as string | null) ?? null,
    }));
  } else if (prof.role === 'parent') {
    const { data: children } = await client.rpc('get_my_children');
    bundle.parentLinks = mapParentChildren(
      (children as Array<Record<string, unknown>>) ?? [],
      userId,
    );
  }

  return bundle;
}
