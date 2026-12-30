import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2.49.1';

export function createServiceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireAuthenticatedUser(req: Request, client: SupabaseClient) {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) {
    return null;
  }
  return data.user;
}

export async function requireAdminUser(req: Request, client: SupabaseClient) {
  const user = await requireAuthenticatedUser(req, client);
  if (!user) return null;

  const { data: profile, error } = await client
    .from('profiles')
    .select('id, role')
    .eq('id', user.id)
    .single();

  if (error || !profile || profile.role !== 'admin') {
    return null;
  }
  return user;
}
