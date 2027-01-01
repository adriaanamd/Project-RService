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

interface UpsertLocationBody {
  lat?: number;
  lng?: number;
  accuracy?: number | null;
}

interface ToggleLocationBody {
  enabled?: boolean;
}

export function computeInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return parts
    .slice(0, 3)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function mapLocationRows(
  rows: Array<Record<string, unknown>>,
  currentUserId: string,
  currentUserRole: string,
) {
  return rows
    .filter((row) => !(currentUserRole === 'student' && String(row['user_id']) === currentUserId))
    .map((row) => {
      const prof = row['profiles'] as { full_name?: string; role?: string } | null;
      const fullName = prof?.full_name ?? 'RService User';
      return {
        userId: String(row['user_id']),
        fullName,
        initials: computeInitials(fullName),
        role: prof?.role ?? 'student',
        lat: Number(row['lat']),
        lng: Number(row['lng']),
        accuracy: row['accuracy'] != null ? Number(row['accuracy']) : null,
        updatedAt: String(row['updated_at']),
        isActive: Boolean(row['is_active']),
      };
    });
}

async function fetchVisibleLocations(
  userClient: SupabaseClient,
  userId: string,
  role: string,
) {
  const { data, error } = await userClient
    .from('locations')
    .select('user_id, lat, lng, accuracy, is_active, updated_at, profiles(full_name, role)');
  if (error || !data) {
    throw new Error(error?.message ?? 'Unable to load locations');
  }
  return mapLocationRows(data as Array<Record<string, unknown>>, userId, role);
}

export async function handleLocationsRequest(req: Request): Promise<Response> {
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

    const { data: prof } = await userClient
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();
    const role = String(prof?.role ?? 'student');
    const subPath = getSubPath(req, 'locations');

    if (req.method === 'GET' && (subPath === '/' || subPath === '')) {
      const locations = await fetchVisibleLocations(userClient, user.id, role);
      return jsonResponse({ locations }, 200, origin);
    }

    if ((req.method === 'PUT' || req.method === 'POST') && (subPath === '/' || subPath === '')) {
      const body = await parseJsonBody<UpsertLocationBody>(req);
      if (typeof body.lat !== 'number' || typeof body.lng !== 'number') {
        return jsonResponse({ error: 'lat and lng must be numbers' }, 400, origin);
      }

      const { error } = await userClient.from('locations').upsert({
        user_id: user.id,
        lat: body.lat,
        lng: body.lng,
        accuracy: body.accuracy ?? 10,
        is_active: true,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }

      const locations = await fetchVisibleLocations(userClient, user.id, role);
      return jsonResponse({ locations }, 200, origin);
    }

    if (req.method === 'POST' && subPath === '/toggle') {
      const body = await parseJsonBody<ToggleLocationBody>(req);
      if (typeof body.enabled !== 'boolean') {
        return jsonResponse({ error: 'enabled boolean is required' }, 400, origin);
      }
      const { error } = await userClient.rpc('toggle_location_sharing', {
        p_enabled: body.enabled,
      });
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }
      const locations = await fetchVisibleLocations(userClient, user.id, role);
      return jsonResponse({ isSharingLocation: body.enabled, locations }, 200, origin);
    }

    return jsonResponse({ error: 'Not found' }, 404, origin);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const status = message.includes('Invalid JSON') ? 400 : 500;
    return jsonResponse({ error: message }, status, origin);
  }
}

if (import.meta.main) {
  Deno.serve(handleLocationsRequest);
}
