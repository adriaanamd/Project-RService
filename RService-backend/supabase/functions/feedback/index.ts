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

interface SubmitFeedbackBody {
  driverId?: string;
  comment?: string;
  rating?: number | null;
}

export function mapFeedbackRows(rows: Array<Record<string, unknown>>) {
  return rows.map((row) => {
    const stu = row['students'] as { profiles?: { full_name?: string } } | null;
    return {
      id: String(row['id']),
      studentId: String(row['student_id']),
      studentName: stu?.profiles?.full_name ?? 'Student',
      driverId: String(row['driver_id']),
      comment: String(row['comment']),
      rating: row['rating'] != null ? Number(row['rating']) : null,
      createdAt: String(row['created_at']),
    };
  });
}

async function fetchFeedbackForDriver(userClient: SupabaseClient, driverId: string) {
  const { data, error } = await userClient
    .from('feedback')
    .select('id, student_id, driver_id, comment, rating, created_at, students(profiles(full_name))')
    .eq('driver_id', driverId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return mapFeedbackRows((data as Array<Record<string, unknown>>) ?? []);
}

export async function handleFeedbackRequest(req: Request): Promise<Response> {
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

    const subPath = getSubPath(req, 'feedback');

    if (req.method === 'GET' && (subPath === '/' || subPath === '')) {
      const driverId = new URL(req.url).searchParams.get('driverId')?.trim();
      if (!driverId) {
        return jsonResponse({ error: 'driverId query parameter is required' }, 400, origin);
      }
      const feedbacks = await fetchFeedbackForDriver(userClient, driverId);
      return jsonResponse({ feedbacks }, 200, origin);
    }

    if (req.method === 'POST' && (subPath === '/' || subPath === '')) {
      const body = await parseJsonBody<SubmitFeedbackBody>(req);
      const comment = body.comment?.trim();
      if (!body.driverId || !comment) {
        return jsonResponse({ error: 'driverId and comment are required' }, 400, origin);
      }

      const { error } = await userClient.from('feedback').insert({
        student_id: user.id,
        driver_id: body.driverId,
        comment,
        rating: body.rating ?? null,
      });
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }

      const feedbacks = await fetchFeedbackForDriver(userClient, body.driverId);
      return jsonResponse({ created: true, feedbacks }, 201, origin);
    }

    return jsonResponse({ error: 'Not found' }, 404, origin);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const status = message.includes('Invalid JSON') ? 400 : 500;
    return jsonResponse({ error: message }, status, origin);
  }
}

if (import.meta.main) {
  Deno.serve(handleFeedbackRequest);
}
