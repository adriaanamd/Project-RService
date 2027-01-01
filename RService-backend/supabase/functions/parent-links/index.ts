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

interface RequestLinkBody {
  userCode?: string;
}

interface RespondLinkBody {
  linkId?: string;
  decision?: string;
}

export async function handleParentLinksRequest(req: Request): Promise<Response> {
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

    const subPath = getSubPath(req, 'parent-links');

    if (req.method === 'POST' && subPath === '/request') {
      const body = await parseJsonBody<RequestLinkBody>(req);
      const userCode = body.userCode?.trim();
      if (!userCode) {
        return jsonResponse({ error: 'userCode is required' }, 400, origin);
      }
      const { data, error } = await userClient.rpc('request_parent_link', {
        p_user_code: userCode,
      });
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }
      const bundle = await fetchUserBundle(userClient, user.id, user.email ?? '');
      return jsonResponse({ link: data, ...bundle }, 201, origin);
    }

    if (req.method === 'POST' && subPath === '/respond') {
      const body = await parseJsonBody<RespondLinkBody>(req);
      if (!body.linkId || (body.decision !== 'approved' && body.decision !== 'rejected')) {
        return jsonResponse(
          { error: 'linkId and decision (approved|rejected) are required' },
          400,
          origin,
        );
      }
      const { data, error } = await userClient.rpc('respond_parent_link', {
        p_link_id: body.linkId,
        p_decision: body.decision,
      });
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }
      const bundle = await fetchUserBundle(userClient, user.id, user.email ?? '');
      return jsonResponse({ result: data, ...bundle }, 200, origin);
    }

    return jsonResponse({ error: 'Not found' }, 404, origin);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const status = message.includes('Invalid JSON') ? 400 : 500;
    return jsonResponse({ error: message }, status, origin);
  }
}

if (import.meta.main) {
  Deno.serve(handleParentLinksRequest);
}
