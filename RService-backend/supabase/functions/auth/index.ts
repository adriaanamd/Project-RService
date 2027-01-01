import { Session } from 'npm:@supabase/supabase-js@2.49.1';
import {
  buildCorsHeaders,
  getSubPath,
  jsonResponse,
  parseJsonBody,
} from '../_shared/cors.ts';
import { fetchUserBundle } from '../_shared/profile.ts';
import {
  createAnonClient,
  createServiceClient,
  createUserClient,
  createUserClientWithToken,
  extractBearerToken,
  requireAuthenticatedUser,
} from '../_shared/supabase.ts';

interface SignInBody {
  email?: string;
  password?: string;
}

interface SignUpBody {
  role?: string;
  email?: string;
  fullName?: string;
  password?: string;
  gradeSection?: string;
  serviceCode?: string;
  studentUserCode?: string;
  isMinor?: boolean;
  guardianName?: string;
}

interface RefreshBody {
  refreshToken?: string;
}

interface PasswordBody {
  newPassword?: string;
}

interface ResetPasswordBody {
  email?: string;
}

export function formatSession(session: Session) {
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at ?? Math.floor(Date.now() / 1000) + (session.expires_in ?? 3600),
  };
}

export function validateSignupInput(body: SignUpBody): string | null {
  if (body.role === 'admin') {
    return 'Admin role cannot be self-assigned';
  }
  if (!body.role || !['student', 'driver', 'parent'].includes(body.role)) {
    return 'Role must be student, driver, or parent';
  }
  if (!body.email?.trim() || !body.fullName?.trim() || !body.password) {
    return 'Email, full name, and password are required';
  }
  if (body.password.length < 6) {
    return 'Password must be at least 6 characters';
  }
  return null;
}

export async function handleAuthRequest(req: Request): Promise<Response> {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(origin) });
  }

  const subPath = getSubPath(req, 'auth');

  try {
    if (req.method === 'POST' && subPath === '/signin') {
      const body = await parseJsonBody<SignInBody>(req);
      if (!body.email?.trim() || !body.password) {
        return jsonResponse({ error: 'Email and password are required' }, 400, origin);
      }

      const anon = createAnonClient();
      const { data, error } = await anon.auth.signInWithPassword({
        email: body.email.trim(),
        password: body.password,
      });

      if (error || !data.user || !data.session) {
        return jsonResponse({ error: 'Invalid email or password' }, 401, origin);
      }

      const userClient = createUserClientWithToken(data.session.access_token);
      const bundle = await fetchUserBundle(
        userClient,
        data.user.id,
        data.user.email ?? body.email.trim(),
      );

      return jsonResponse({ session: formatSession(data.session), ...bundle }, 200, origin);
    }

    if (req.method === 'POST' && subPath === '/signup') {
      const body = await parseJsonBody<SignUpBody>(req);
      const validationErr = validateSignupInput(body);
      if (validationErr) {
        const status = body.role === 'admin' ? 403 : 400;
        return jsonResponse({ error: validationErr }, status, origin);
      }

      const anon = createAnonClient();
      const email = body.email!.trim();
      const fullName = body.fullName!.trim();

      const { data, error } = await anon.auth.signUp({
        email,
        password: body.password!,
        options: { data: { full_name: fullName } },
      });

      if (error || !data.user) {
        return jsonResponse({ error: error?.message ?? 'Sign up failed' }, 400, origin);
      }

      let activeSession = data.session;
      if (!activeSession) {
        const signInRes = await anon.auth.signInWithPassword({ email, password: body.password! });
        activeSession = signInRes.data.session;
      }

      if (!activeSession) {
        return jsonResponse(
          { error: 'Account created, please confirm your email before signing in' },
          400,
          origin,
        );
      }

      const userClient = createUserClientWithToken(activeSession.access_token);
      const { error: rpcErr } = await userClient.rpc('complete_signup', {
        p_role: body.role,
        p_full_name: fullName,
        p_grade_section: body.gradeSection ?? null,
        p_service_code: body.serviceCode ?? null,
        p_student_user_code: body.studentUserCode ?? null,
        p_is_minor: Boolean(body.isMinor),
        p_guardian_name: body.guardianName ?? null,
      });

      if (rpcErr) {
        await createServiceClient().auth.admin.deleteUser(data.user.id);
        return jsonResponse({ error: rpcErr.message }, 400, origin);
      }

      const bundle = await fetchUserBundle(userClient, data.user.id, email);
      return jsonResponse({ session: formatSession(activeSession), ...bundle }, 201, origin);
    }

    if (req.method === 'POST' && subPath === '/refresh') {
      const body = await parseJsonBody<RefreshBody>(req);
      if (!body.refreshToken?.trim()) {
        return jsonResponse({ error: 'refreshToken is required' }, 400, origin);
      }
      const anon = createAnonClient();
      const { data, error } = await anon.auth.refreshSession({
        refresh_token: body.refreshToken.trim(),
      });
      if (error || !data.session) {
        return jsonResponse({ error: 'Unable to refresh session' }, 401, origin);
      }
      return jsonResponse({ session: formatSession(data.session) }, 200, origin);
    }

    if (req.method === 'GET' && subPath === '/session') {
      const service = createServiceClient();
      const user = await requireAuthenticatedUser(req, service);
      const userClient = createUserClient(req);
      if (!user || !userClient) {
        return jsonResponse({ error: 'Unauthorized' }, 401, origin);
      }
      const bundle = await fetchUserBundle(userClient, user.id, user.email ?? '');
      return jsonResponse(bundle, 200, origin);
    }

    if (req.method === 'POST' && subPath === '/signout') {
      const token = extractBearerToken(req);
      if (token) {
        const service = createServiceClient();
        const user = await requireAuthenticatedUser(req, service);
        const userClient = createUserClient(req);
        if (user && userClient) {
          await userClient.rpc('toggle_location_sharing', { p_enabled: false });
          await service.auth.admin.signOut(token);
        }
      }
      return jsonResponse({ signedOut: true }, 200, origin);
    }

    if (req.method === 'POST' && subPath === '/password') {
      const service = createServiceClient();
      const user = await requireAuthenticatedUser(req, service);
      if (!user) {
        return jsonResponse({ error: 'Unauthorized' }, 401, origin);
      }
      const body = await parseJsonBody<PasswordBody>(req);
      if (!body.newPassword || body.newPassword.length < 6) {
        return jsonResponse({ error: 'Password must be at least 6 characters' }, 400, origin);
      }
      const { error } = await service.auth.admin.updateUserById(user.id, {
        password: body.newPassword,
      });
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }
      return jsonResponse({ updated: true }, 200, origin);
    }

    if (req.method === 'POST' && subPath === '/reset-password') {
      const body = await parseJsonBody<ResetPasswordBody>(req);
      if (!body.email?.trim()) {
        return jsonResponse({ error: 'Email is required' }, 400, origin);
      }
      const anon = createAnonClient();
      const { error } = await anon.auth.resetPasswordForEmail(body.email.trim());
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }
      return jsonResponse({ sent: true }, 200, origin);
    }

    return jsonResponse({ error: 'Not found' }, 404, origin);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const status = message.includes('Invalid JSON') ? 400 : 500;
    return jsonResponse({ error: message }, status, origin);
  }
}

if (import.meta.main) {
  Deno.serve(handleAuthRequest);
}
