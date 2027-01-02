import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2.49.1';

export function getDefaultApiKey(keysJson: string | undefined, envName: string): string | null {
  if (!keysJson) return null;

  let keys: unknown;
  try {
    keys = JSON.parse(keysJson);
  } catch {
    throw new Error(`${envName} must contain a valid JSON key map`);
  }

  if (!keys || typeof keys !== 'object' || Array.isArray(keys)) {
    throw new Error(`${envName} must contain a valid JSON key map`);
  }

  const defaultKey = (keys as Record<string, unknown>).default;
  if (typeof defaultKey !== 'string' || !defaultKey) {
    throw new Error(`${envName} must contain a non-empty default key`);
  }
  return defaultKey;
}

function getSupabaseUrl(): string {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  if (!url) {
    throw new Error('Missing SUPABASE_URL');
  }
  return url;
}

function getAnonKey(): string {
  const key =
    getDefaultApiKey(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'), 'SUPABASE_PUBLISHABLE_KEYS') ??
    Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ??
    Deno.env.get('SUPABASE_ANON_KEY') ??
    '';
  if (!key) {
    throw new Error('Missing Supabase publishable or anon key');
  }
  return key;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return token || null;
}

export function createServiceClient(): SupabaseClient {
  const url = getSupabaseUrl();
  const serviceKey =
    getDefaultApiKey(Deno.env.get('SUPABASE_SECRET_KEYS'), 'SUPABASE_SECRET_KEYS') ??
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
    '';
  if (!serviceKey) {
    throw new Error('Missing Supabase secret or service-role key');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createAnonClient(): SupabaseClient {
  return createClient(getSupabaseUrl(), getAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createUserClientWithToken(token: string): SupabaseClient {
  return createClient(getSupabaseUrl(), getAnonKey(), {
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createUserClient(req: Request): SupabaseClient | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  return createUserClientWithToken(token);
}

export async function requireAuthenticatedUser(req: Request, client: SupabaseClient) {
  const token = extractBearerToken(req);
  if (!token) {
    return null;
  }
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
