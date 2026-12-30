import { buildCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createServiceClient, requireAuthenticatedUser } from '../_shared/supabase.ts';

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(origin) });
  }

  if (req.method !== 'POST' && req.method !== 'DELETE') {
    return jsonResponse({ error: 'Method not allowed' }, 405, origin);
  }

  try {
    const supabase = createServiceClient();
    const user = await requireAuthenticatedUser(req, supabase);
    if (!user) {
      return jsonResponse({ error: 'Unauthorized' }, 401, origin);
    }

    // Remove transient location immediately, log deletion audit event, and remove auth user
    await supabase.from('locations').delete().eq('user_id', user.id);
    await supabase.from('audit_logs').insert({
      actor_id: null,
      action: 'user.self_deleted',
      target_id: user.id,
      metadata: { reason: 'Data Privacy Act of 2012 right to erasure' },
    });

    const { error } = await supabase.auth.admin.deleteUser(user.id);
    if (error) {
      console.error('delete-account error', error);
      return jsonResponse({ error: 'Unable to delete account' }, 500, origin);
    }

    return jsonResponse({ deleted: true }, 200, origin);
  } catch (err) {
    console.error('delete-account unexpected error', err);
    return jsonResponse({ error: 'Internal server error' }, 500, origin);
  }
});
