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

interface JoinServiceBody {
  serviceCode?: string;
}

export async function handleServicesRequest(req: Request): Promise<Response> {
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

    const subPath = getSubPath(req, 'services');

    if (req.method === 'GET' && subPath === '/lookup') {
      const code = new URL(req.url).searchParams.get('code')?.trim() ?? '';
      if (!code) {
        return jsonResponse({ found: false }, 200, origin);
      }
      const { data, error } = await userClient.rpc('lookup_service_code', { p_code: code });
      if (error || !data) {
        return jsonResponse({ found: false }, 200, origin);
      }
      return jsonResponse(
        {
          found: Boolean(data.found),
          driverName: data.driver_name,
          slotsAvailable: data.slots_available,
        },
        200,
        origin,
      );
    }

    if (req.method === 'POST' && subPath === '/join') {
      const body = await parseJsonBody<JoinServiceBody>(req);
      const serviceCode = body.serviceCode?.trim();
      if (!serviceCode) {
        return jsonResponse({ error: 'serviceCode is required' }, 400, origin);
      }
      const { error } = await userClient.rpc('join_service', { p_service_code: serviceCode });
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }
      const bundle = await fetchUserBundle(userClient, user.id, user.email ?? '');
      return jsonResponse(bundle, 200, origin);
    }

    if (req.method === 'POST' && subPath === '/leave') {
      const { error } = await userClient.rpc('leave_service');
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
  Deno.serve(handleServicesRequest);
}
