import {
  buildCorsHeaders,
  getSubPath,
  jsonResponse,
  parseJsonBody,
} from '../_shared/cors.ts';
import {
  createServiceClient,
  createUserClient,
  requireAdminUser,
} from '../_shared/supabase.ts';

interface CapacityBody {
  driverId?: string;
  maxStudents?: number;
}

interface AssignStudentBody {
  studentId?: string;
  driverId?: string | null;
}

interface ParentLinkDecisionBody {
  linkId?: string;
  decision?: string;
}

function computeInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return parts
    .slice(0, 3)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function mapAdminUsers(
  rows: Array<Record<string, unknown>>,
  emailById: Record<string, string> = {},
) {
  return rows.map((u) => {
    const id = String(u['id']);
    const drv = u['drivers'] as Record<string, unknown> | null;
    const stu = u['students'] as Record<string, unknown> | null;
    return {
      id,
      email: emailById[id] ?? 'Managed in Auth',
      fullName: String(u['full_name']),
      role: String(u['role']),
      phone: (u['phone'] as string | null) ?? null,
      createdAt: String(u['created_at']),
      serviceCode: (drv?.['service_code'] as string | null) ?? null,
      maxStudents: (drv?.['max_students'] as number | null) ?? null,
      plateNumber: (drv?.['plate_number'] as string | null) ?? null,
      bodyNumber: (drv?.['body_number'] as string | null) ?? null,
      isSharingLocation:
        Boolean(drv?.['is_sharing_location']) || Boolean(stu?.['is_sharing_location']),
      driverId: (stu?.['driver_id'] as string | null) ?? null,
      gradeSection: (stu?.['grade_section'] as string | null) ?? null,
      userCode: (stu?.['user_code'] as string | null) ?? null,
      anonId: (stu?.['anon_id'] as string | null) ?? null,
      isAbsentToday: Boolean(stu?.['is_absent_today']),
    };
  });
}

export async function handleAdminDashboardRequest(req: Request): Promise<Response> {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(origin) });
  }

  try {
    const service = createServiceClient();
    const admin = await requireAdminUser(req, service);
    const userClient = createUserClient(req);
    if (!admin || !userClient) {
      return jsonResponse({ error: 'Forbidden: admin access required' }, 403, origin);
    }

    const subPath = getSubPath(req, 'admin-dashboard');

    if (req.method === 'GET' && (subPath === '/' || subPath === '')) {
      const [
        { data: statsData },
        { data: safetyStatsData },
        { data: usersData },
        { data: linksData },
        { data: ridesData },
        { data: fbData },
        { data: consentsData },
        { data: auditData },
        { data: locationsData },
        authUsersRes,
      ] = await Promise.all([
        userClient.rpc('admin_stats'),
        userClient.rpc('admin_safety_stats'),
        userClient
          .from('profiles')
          .select(
            'id, role, full_name, phone, created_at, drivers(service_code, max_students, plate_number, body_number, is_sharing_location), students(driver_id, grade_section, user_code, anon_id, is_sharing_location, is_absent_today)',
          )
          .order('created_at', { ascending: false }),
        userClient
          .from('parent_links')
          .select('id, student_id, parent_id, status, created_at')
          .order('created_at', { ascending: false }),
        userClient
          .from('ride_events')
          .select('id, student_id, driver_id, type, note, created_at')
          .order('created_at', { ascending: false })
          .limit(100),
        userClient
          .from('feedback')
          .select('id, student_id, driver_id, comment, rating, created_at')
          .order('created_at', { ascending: false })
          .limit(100),
        userClient
          .from('consents')
          .select('id, user_id, type, is_minor, guardian_name, accepted_at')
          .order('accepted_at', { ascending: false })
          .limit(100),
        userClient
          .from('audit_logs')
          .select('id, actor_id, action, target_id, metadata, created_at')
          .order('created_at', { ascending: false })
          .limit(100),
        userClient
          .from('locations')
          .select('user_id, lat, lng, accuracy, is_active, updated_at, profiles(full_name, role)'),
        service.auth.admin.listUsers({ perPage: 1000 }),
      ]);

      const emailById: Record<string, string> = {};
      for (const au of authUsersRes.data?.users ?? []) {
        if (au.email) emailById[au.id] = au.email;
      }

      const s = (statsData as Record<string, number> | null) ?? {};
      const stats = {
        totalUsers: s['total_users'] ?? 0,
        students: s['students'] ?? 0,
        drivers: s['drivers'] ?? 0,
        parents: s['parents'] ?? 0,
        assignedStudents: s['assigned_students'] ?? 0,
        activeDriversSharing: s['active_drivers_sharing'] ?? 0,
        rideEventsToday: s['ride_events_today'] ?? 0,
        pendingParentLinks: s['pending_parent_links'] ?? 0,
      };

      const users = mapAdminUsers((usersData as Array<Record<string, unknown>>) ?? [], emailById);
      const userMap = new Map(users.map((u) => [u.id, u]));

      const parentLinks = ((linksData as Array<Record<string, unknown>>) ?? []).map((row) => {
        const stu = userMap.get(String(row['student_id']));
        const par = userMap.get(String(row['parent_id']));
        const drv = stu?.driverId ? userMap.get(stu.driverId) : null;
        return {
          id: String(row['id']),
          studentId: String(row['student_id']),
          studentName: stu?.fullName ?? 'Student',
          gradeSection: stu?.gradeSection ?? '',
          userCode: stu?.userCode ?? '',
          parentId: String(row['parent_id']),
          parentName: par?.fullName ?? 'Parent',
          driverName: drv?.fullName ?? null,
          status: String(row['status']),
          createdAt: String(row['created_at']),
        };
      });

      const rideEvents = ((ridesData as Array<Record<string, unknown>>) ?? []).map((row) => {
        const stu = userMap.get(String(row['student_id']));
        const drv = userMap.get(String(row['driver_id']));
        return {
          id: String(row['id']),
          studentId: String(row['student_id']),
          studentName: stu?.fullName ?? 'Student',
          driverId: String(row['driver_id']),
          driverName: drv?.fullName ?? 'Driver',
          type: String(row['type']),
          note: (row['note'] as string | null) ?? null,
          createdAt: String(row['created_at']),
        };
      });

      const feedbackList = ((fbData as Array<Record<string, unknown>>) ?? []).map((row) => {
        const stu = userMap.get(String(row['student_id']));
        const drv = userMap.get(String(row['driver_id']));
        return {
          id: String(row['id']),
          studentId: String(row['student_id']),
          studentName: stu?.fullName ?? 'Student',
          driverId: String(row['driver_id']),
          driverName: drv?.fullName ?? 'Driver',
          comment: String(row['comment']),
          rating: row['rating'] != null ? Number(row['rating']) : null,
          createdAt: String(row['created_at']),
        };
      });

      const consents = ((consentsData as Array<Record<string, unknown>>) ?? []).map((row) => {
        const usr = userMap.get(String(row['user_id']));
        return {
          id: String(row['id']),
          userId: String(row['user_id']),
          userName: usr?.fullName ?? 'User',
          userRole: usr?.role ?? 'student',
          type: String(row['type']),
          isMinor: Boolean(row['is_minor']),
          guardianName: (row['guardian_name'] as string | null) ?? null,
          acceptedAt: String(row['accepted_at']),
        };
      });

      const auditLogs = ((auditData as Array<Record<string, unknown>>) ?? []).map((a) => {
        const actorId = (a['actor_id'] as string | null) ?? null;
        const targetId = (a['target_id'] as string | null) ?? null;
        return {
          id: String(a['id']),
          actorId,
          actorName: actorId ? userMap.get(actorId)?.fullName : 'System',
          action: String(a['action']),
          targetId,
          targetName: targetId ? userMap.get(targetId)?.fullName : undefined,
          metadata: (a['metadata'] as Record<string, unknown>) ?? {},
          createdAt: String(a['created_at']),
        };
      });

      const fleetLocations = ((locationsData as Array<Record<string, unknown>>) ?? []).map((row) => {
        const prof = row['profiles'] as { full_name?: string; role?: string } | null;
        const fullName = prof?.full_name ?? 'RService User';
        return {
          userId: String(row['user_id']),
          fullName,
          initials: computeInitials(fullName),
          role: prof?.role ?? 'driver',
          lat: Number(row['lat']),
          lng: Number(row['lng']),
          accuracy: row['accuracy'] != null ? Number(row['accuracy']) : null,
          updatedAt: String(row['updated_at']),
          isActive: Boolean(row['is_active']),
        };
      });

      const sf = (safetyStatsData as Record<string, number> | null) ?? {};
      const safetyStats = {
        activeSos: sf['active_sos'] ?? 0,
        unacknowledgedSos: sf['unacknowledged_sos'] ?? 0,
        activeWarnings: sf['active_warnings'] ?? 0,
        pendingCheckins: sf['pending_checkins'] ?? 0,
        resolvedToday: sf['resolved_today'] ?? 0,
        occupantsAtRisk: sf['occupants_at_risk'] ?? 0,
      };

      return jsonResponse(
        {
          stats,
          safetyStats,
          users,
          parentLinks,
          rideEvents,
          feedbackList,
          consents,
          auditLogs,
          fleetLocations,
        },
        200,
        origin,
      );
    }

    if (req.method === 'POST' && subPath === '/capacity') {
      const body = await parseJsonBody<CapacityBody>(req);
      if (!body.driverId || typeof body.maxStudents !== 'number') {
        return jsonResponse({ error: 'driverId and maxStudents are required' }, 400, origin);
      }
      const { error } = await userClient.rpc('admin_set_capacity', {
        p_driver_id: body.driverId,
        p_max_students: body.maxStudents,
      });
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }
      return jsonResponse({ updated: true }, 200, origin);
    }

    if (req.method === 'POST' && subPath === '/assign') {
      const body = await parseJsonBody<AssignStudentBody>(req);
      if (!body.studentId) {
        return jsonResponse({ error: 'studentId is required' }, 400, origin);
      }
      const { error } = await userClient.rpc('admin_assign_student', {
        p_student_id: body.studentId,
        p_driver_id: body.driverId ?? null,
      });
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }
      return jsonResponse({ assigned: true }, 200, origin);
    }

    if (req.method === 'POST' && subPath === '/parent-links') {
      const body = await parseJsonBody<ParentLinkDecisionBody>(req);
      if (!body.linkId || (body.decision !== 'approved' && body.decision !== 'rejected')) {
        return jsonResponse(
          { error: 'linkId and decision (approved|rejected) are required' },
          400,
          origin,
        );
      }
      const { error } = await userClient.rpc('respond_parent_link', {
        p_link_id: body.linkId,
        p_decision: body.decision,
      });
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }
      return jsonResponse({ updated: true }, 200, origin);
    }

    return jsonResponse({ error: 'Not found' }, 404, origin);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const status = message.includes('Invalid JSON') ? 400 : 500;
    return jsonResponse({ error: message }, status, origin);
  }
}

if (import.meta.main) {
  Deno.serve(handleAdminDashboardRequest);
}
