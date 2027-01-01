import { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.1';
import {
  buildCorsHeaders,
  getSubPath,
  jsonResponse,
  parseJsonBody,
} from '../_shared/cors.ts';
import {
  createServiceClient,
  createUserClient,
  requireAuthenticatedUser,
} from '../_shared/supabase.ts';

interface MarkRideBody {
  studentId?: string;
  type?: string;
  note?: string | null;
  clientCreatedAt?: string | null;
}

export function mapRideEventRows(rows: Array<Record<string, unknown>>) {
  return rows.map((row) => {
    const stu = row['students'] as { profiles?: { full_name?: string } } | null;
    return {
      id: String(row['id']),
      studentId: String(row['student_id']),
      studentName: stu?.profiles?.full_name ?? 'Student',
      driverId: String(row['driver_id']),
      type: String(row['type']),
      note: (row['note'] as string | null) ?? null,
      createdAt: String(row['created_at']),
    };
  });
}

async function fetchRideEvents(userClient: SupabaseClient) {
  const { data, error } = await userClient
    .from('ride_events')
    .select('id, student_id, driver_id, type, note, created_at, students(profiles(full_name))')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return mapRideEventRows((data as Array<Record<string, unknown>>) ?? []);
}

export async function handleRidesRequest(req: Request): Promise<Response> {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(origin) });
  }

  try {
    const service = createServiceClient();
    const user = await requireAuthenticatedUser(req, service);
    const userClient = createUserClient(req);
    if (!user || !userClient) {
      return jsonResponse({ error: 'Unauthorized' }, 401, origin);
    }

    const subPath = getSubPath(req, 'rides');

    if (req.method === 'GET' && (subPath === '/' || subPath === '')) {
      const events = await fetchRideEvents(userClient);
      return jsonResponse({ events }, 200, origin);
    }

    if (req.method === 'POST' && (subPath === '/' || subPath === '')) {
      const body = await parseJsonBody<MarkRideBody>(req);
      if (!body.studentId || !body.type || !['pickup', 'drop', 'absent'].includes(body.type)) {
        return jsonResponse(
          { error: 'studentId and valid type (pickup|drop|absent) are required' },
          400,
          origin,
        );
      }

      const { data, error } = await userClient.rpc('mark_ride_event', {
        p_student_id: body.studentId,
        p_type: body.type,
        p_note: body.note ?? null,
        ...(body.clientCreatedAt ? { p_client_created_at: body.clientCreatedAt } : {}),
      });
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }

      const events = await fetchRideEvents(userClient);
      return jsonResponse({ event: data, events }, 201, origin);
    }

    return jsonResponse({ error: 'Not found' }, 404, origin);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const status = message.includes('Invalid JSON') ? 400 : 500;
    return jsonResponse({ error: message }, status, origin);
  }
}

if (import.meta.main) {
  Deno.serve(handleRidesRequest);
}
