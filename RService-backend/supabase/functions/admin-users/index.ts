import { buildCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createServiceClient, requireAdminUser } from '../_shared/supabase.ts';

interface CreateUserBody {
  email: string;
  password: string;
  full_name: string;
  role: 'student' | 'driver' | 'parent' | 'admin';
  grade_section?: string;
  plate_number?: string;
  body_number?: string;
  max_students?: number;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(origin) });
  }

  try {
    const supabase = createServiceClient();
    const admin = await requireAdminUser(req, supabase);
    if (!admin) {
      return jsonResponse({ error: 'Forbidden: admin access required' }, 403, origin);
    }

    if (req.method === 'GET') {
      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('id, role, full_name, phone, created_at, drivers(service_code, max_students, plate_number, body_number, is_sharing_location), students(driver_id, grade_section, user_code, anon_id, is_absent_today)')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('admin-users GET failed', error);
        return jsonResponse({ error: 'Unable to fetch users' }, 500, origin);
      }
      return jsonResponse({ users: profiles }, 200, origin);
    }

    if (req.method === 'POST') {
      const body = (await req.json()) as CreateUserBody;
      if (!body.email || !body.password || !body.full_name || !body.role) {
        return jsonResponse({ error: 'Missing required fields' }, 400, origin);
      }

      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email: body.email,
        password: body.password,
        email_confirm: true,
        user_metadata: { full_name: body.full_name },
      });

      if (createErr || !created.user) {
        console.error('admin-users createUser failed', createErr);
        return jsonResponse({ error: 'Could not create user account' }, 400, origin);
      }

      const uid = created.user.id;
      const { error: profErr } = await supabase.from('profiles').insert({
        id: uid,
        role: body.role,
        full_name: body.full_name.trim(),
      });
      if (profErr) {
        await supabase.auth.admin.deleteUser(uid);
        return jsonResponse({ error: profErr.message }, 400, origin);
      }

      if (body.role === 'driver') {
        const { error: drvErr } = await supabase.from('drivers').insert({
          user_id: uid,
          plate_number: body.plate_number ?? null,
          body_number: body.body_number ?? null,
          max_students: body.max_students ?? 7,
        });
        if (drvErr) {
          await supabase.auth.admin.deleteUser(uid);
          return jsonResponse({ error: drvErr.message }, 400, origin);
        }
      } else if (body.role === 'student') {
        const { error: stuErr } = await supabase.from('students').insert({
          user_id: uid,
          grade_section: body.grade_section ?? '',
        });
        if (stuErr) {
          await supabase.auth.admin.deleteUser(uid);
          return jsonResponse({ error: stuErr.message }, 400, origin);
        }
      }

      await supabase.from('audit_logs').insert({
        actor_id: admin.id,
        action: 'admin.user_created',
        target_id: uid,
        metadata: { role: body.role },
      });

      return jsonResponse({ id: uid, role: body.role }, 201, origin);
    }

    if (req.method === 'PATCH') {
      const body = (await req.json()) as {
        user_id: string;
        full_name?: string;
        phone?: string;
        grade_section?: string;
        plate_number?: string;
        body_number?: string;
      };
      if (!body.user_id) {
        return jsonResponse({ error: 'user_id is required' }, 400, origin);
      }

      if (body.full_name || body.phone !== undefined) {
        await supabase
          .from('profiles')
          .update({
            ...(body.full_name ? { full_name: body.full_name.trim() } : {}),
            ...(body.phone !== undefined ? { phone: body.phone } : {}),
          })
          .eq('id', body.user_id);
      }

      if (body.grade_section !== undefined) {
        await supabase
          .from('students')
          .update({ grade_section: body.grade_section })
          .eq('user_id', body.user_id);
      }

      if (body.plate_number !== undefined || body.body_number !== undefined) {
        await supabase
          .from('drivers')
          .update({
            ...(body.plate_number !== undefined ? { plate_number: body.plate_number } : {}),
            ...(body.body_number !== undefined ? { body_number: body.body_number } : {}),
          })
          .eq('user_id', body.user_id);
      }

      await supabase.from('audit_logs').insert({
        actor_id: admin.id,
        action: 'admin.user_updated',
        target_id: body.user_id,
      });

      return jsonResponse({ updated: true }, 200, origin);
    }

    if (req.method === 'DELETE') {
      const url = new URL(req.url);
      const targetId = url.searchParams.get('user_id');
      if (!targetId) {
        return jsonResponse({ error: 'user_id query parameter is required' }, 400, origin);
      }
      if (targetId === admin.id) {
        return jsonResponse({ error: 'Cannot delete active admin account' }, 400, origin);
      }

      const { error: delErr } = await supabase.auth.admin.deleteUser(targetId);
      if (delErr) {
        console.error('admin-users delete failed', delErr);
        return jsonResponse({ error: 'Unable to delete user' }, 400, origin);
      }

      await supabase.from('audit_logs').insert({
        actor_id: admin.id,
        action: 'admin.user_deleted',
        target_id: targetId,
      });

      return jsonResponse({ deleted: true }, 200, origin);
    }

    return jsonResponse({ error: 'Method not allowed' }, 405, origin);
  } catch (err) {
    console.error('admin-users error', err);
    return jsonResponse({ error: 'Internal server error' }, 500, origin);
  }
});
