import { buildCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createServiceClient, requireAuthenticatedUser } from '../_shared/supabase.ts';

interface PushPayload {
  recipient_ids: string[];
  title: string;
  body: string;
  event_type:
    | 'message'
    | 'pickup'
    | 'drop'
    | 'absent'
    | 'parent_link'
    | 'safety_warning'
    | 'safety_sos'
    | 'safety_resolved';
  data?: Record<string, string>;
}

export function buildFcmMessage(token: string, payload: PushPayload) {
  const isSos = payload.event_type === 'safety_sos';
  return {
    message: {
      token,
      notification: {
        title: payload.title,
        body: payload.body,
      },
      data: {
        event_type: payload.event_type,
        ...(payload.data ?? {}),
      },
      android: {
        priority: 'HIGH',
        notification: {
          channel_id: isSos ? 'rservice_emergency_sos' : 'rservice_alerts',
          sound: isSos ? 'alarm' : 'default',
        },
      },
    },
  };
}

if (import.meta.main) {
  Deno.serve(async (req: Request) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(origin) });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, origin);
  }

  try {
    const supabase = createServiceClient();
    const user = await requireAuthenticatedUser(req, supabase);
    if (!user) {
      return jsonResponse({ error: 'Unauthorized' }, 401, origin);
    }

    const payload = (await req.json()) as PushPayload;
    if (!Array.isArray(payload.recipient_ids) || payload.recipient_ids.length === 0) {
      return jsonResponse({ error: 'recipient_ids must be non-empty' }, 400, origin);
    }

    const { data: tokens, error } = await supabase
      .from('device_tokens')
      .select('token, platform, user_id')
      .in('user_id', payload.recipient_ids);

    if (error) {
      console.error('send-push token lookup error', error);
      return jsonResponse({ error: 'Failed to load device tokens' }, 500, origin);
    }

    const fcmProjectId = Deno.env.get('FCM_PROJECT_ID');
    const fcmBearer = Deno.env.get('FCM_ACCESS_TOKEN');

    if (!fcmProjectId || !fcmBearer) {
      // Dry-run fallback when FCM credentials are not configured in local dev
      return jsonResponse(
        {
          dispatched: 0,
          queued_dry_run: tokens?.length ?? 0,
          note: 'FCM credentials not configured; payload validated',
        },
        202,
        origin,
      );
    }

    let dispatched = 0;
    for (const row of tokens ?? []) {
      const fcmRes = await fetch(
        `https://fcm.googleapis.com/v1/projects/${fcmProjectId}/messages:send`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${fcmBearer}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(buildFcmMessage(row.token, payload)),
        },
      );
      if (fcmRes.ok) dispatched += 1;
    }

    return jsonResponse({ dispatched, total_tokens: tokens?.length ?? 0 }, 200, origin);
  } catch (err) {
    console.error('send-push unexpected error', err);
    return jsonResponse({ error: 'Internal server error' }, 500, origin);
  }
  });
}
