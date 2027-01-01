import {
  buildCorsHeaders,
  getSubPath,
  jsonResponse,
  parseJsonBody,
} from '../_shared/cors.ts';
import { fetchUserBundle } from '../_shared/profile.ts';
import {
  createServiceClient,
  createUserClient,
  requireAuthenticatedUser,
} from '../_shared/supabase.ts';

interface VehicleUpdateBody {
  plateNumber?: string;
  bodyNumber?: string;
}

export async function handleProfileRequest(req: Request): Promise<Response> {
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

    const subPath = getSubPath(req, 'profile');

    if (req.method === 'GET' && (subPath === '/' || subPath === '')) {
      const bundle = await fetchUserBundle(userClient, user.id, user.email ?? '');
      return jsonResponse(bundle, 200, origin);
    }

    if (req.method === 'PATCH' && (subPath === '/' || subPath === '/vehicle')) {
      const body = await parseJsonBody<VehicleUpdateBody>(req);
      const { error } = await userClient
        .from('drivers')
        .update({
          plate_number: body.plateNumber ?? null,
          body_number: body.bodyNumber ?? null,
        })
        .eq('user_id', user.id);

      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }

      const bundle = await fetchUserBundle(userClient, user.id, user.email ?? '');
      return jsonResponse(bundle, 200, origin);
    }

    return jsonResponse({ error: 'Not found' }, 404, origin);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const status = message.includes('Invalid JSON') ? 400 : 500;
    return jsonResponse({ error: message }, status, origin);
  }
}

if (import.meta.main) {
  Deno.serve(handleProfileRequest);
}
