import { buildCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  createServiceClient,
  createUserClient,
  requireAuthenticatedUser,
} from '../_shared/supabase.ts';

export function pickLatestTimestamp(timestamps: Array<string | null | undefined>): string | null {
  let best: string | null = null;
  let bestMs = -1;
  for (const ts of timestamps) {
    if (!ts) continue;
    const ms = Date.parse(ts);
    if (!Number.isNaN(ms) && ms > bestMs) {
      bestMs = ms;
      best = ts;
    }
  }
  return best;
}

export function hasChangesSince(latestAt: string | null, since: string | null): boolean {
  if (!latestAt) return false;
  if (!since) return true;
  const latestMs = Date.parse(latestAt);
  const sinceMs = Date.parse(since);
  if (Number.isNaN(latestMs) || Number.isNaN(sinceMs)) return true;
  return latestMs > sinceMs;
}

export async function handleSyncRequest(req: Request): Promise<Response> {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(origin) });
  }

  if (req.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405, origin);
  }

  try {
    const service = createServiceClient();
    const user = await requireAuthenticatedUser(req, service);
    const userClient = createUserClient(req);
    if (!user || !userClient) {
      return jsonResponse({ error: 'Unauthorized' }, 401, origin);
    }

    const since = new URL(req.url).searchParams.get('since');

    const [locRes, msgRes, rideRes, linkRes, incidentRes, alertRes] = await Promise.all([
      userClient
        .from('locations')
        .select('updated_at')
        .order('updated_at', { ascending: false })
        .limit(1),
      userClient
        .from('messages')
        .select('created_at')
        .order('created_at', { ascending: false })
        .limit(1),
      userClient
        .from('ride_events')
        .select('created_at')
        .order('created_at', { ascending: false })
        .limit(1),
      userClient
        .from('parent_links')
        .select('updated_at')
        .order('updated_at', { ascending: false })
        .limit(1),
      userClient
        .from('safety_incidents')
        .select('updated_at')
        .order('updated_at', { ascending: false })
        .limit(1),
      userClient
        .from('safety_alerts')
        .select('created_at')
        .order('created_at', { ascending: false })
        .limit(1),
    ]);

    const latestAt = pickLatestTimestamp([
      locRes.data?.[0]?.updated_at as string | undefined,
      msgRes.data?.[0]?.created_at as string | undefined,
      rideRes.data?.[0]?.created_at as string | undefined,
      linkRes.data?.[0]?.updated_at as string | undefined,
      incidentRes.data?.[0]?.updated_at as string | undefined,
      alertRes.data?.[0]?.created_at as string | undefined,
    ]);

    return jsonResponse(
      {
        latestAt,
        changed: hasChangesSince(latestAt, since),
        serverTime: new Date().toISOString(),
      },
      200,
      origin,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return jsonResponse({ error: message }, 500, origin);
  }
}

if (import.meta.main) {
  Deno.serve(handleSyncRequest);
}
