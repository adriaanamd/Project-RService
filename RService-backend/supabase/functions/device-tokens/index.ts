import {
  buildCorsHeaders,
  jsonResponse,
  parseJsonBody,
} from '../_shared/cors.ts';
import {
  createServiceClient,
  createUserClient,
  requireAuthenticatedUser,
} from '../_shared/supabase.ts';

interface RegisterTokenBody {
  token?: string;
  platform?: string;
}

export async function handleDeviceTokensRequest(req: Request): Promise<Response> {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(origin) });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, origin);
  }

  try {
    const service = createServiceClient();
    const user = await requireAuthenticatedUser(req, service);
    const userClient = createUserClient(req);
    if (!user || !userClient) {
      return jsonResponse({ error: 'Unauthorized' }, 401, origin);
    }

    const body = await parseJsonBody<RegisterTokenBody>(req);
    const token = body.token?.trim();
    const platform = body.platform;
    if (!token || !platform || !['android', 'ios', 'web'].includes(platform)) {
      return jsonResponse(
        { error: 'token and valid platform (android|ios|web) are required' },
        400,
        origin,
      );
    }

    const { error } = await userClient.from('device_tokens').upsert({
      user_id: user.id,
      token,
      platform,
    });
    if (error) {
      return jsonResponse({ error: error.message }, 400, origin);
    }

    return jsonResponse({ registered: true }, 200, origin);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const status = message.includes('Invalid JSON') ? 400 : 500;
    return jsonResponse({ error: message }, status, origin);
  }
}

if (import.meta.main) {
  Deno.serve(handleDeviceTokensRequest);
}
