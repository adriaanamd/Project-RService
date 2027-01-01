import { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.1';
import {
  buildCorsHeaders,
  getSubPath,
  jsonResponse,
  parseJsonBody,
} from '../_shared/cors.ts';
import {
  createServiceClient,
  createUserClient,
  requireAuthenticatedUser,
} from '../_shared/supabase.ts';

interface DirectChatBody {
  otherUserId?: string;
}

interface SendMessageBody {
  conversationId?: string;
  body?: string;
  clientCreatedAt?: string;
  marksAbsent?: boolean;
}

export function buildChatPayload(
  convs: Array<Record<string, unknown>>,
  msgs: Array<Record<string, unknown>>,
  currentUserId: string,
) {
  const groupedMsgs: Record<
    string,
    Array<{
      id: string;
      conversationId: string;
      senderId: string;
      senderName: string;
      body: string;
      createdAt: string;
    }>
  > = {};

  for (const m of msgs) {
    const cid = String(m['conversation_id']);
    const senderProf = m['profiles'] as { full_name?: string } | null;
    groupedMsgs[cid] = groupedMsgs[cid] ?? [];
    groupedMsgs[cid].push({
      id: String(m['id']),
      conversationId: cid,
      senderId: String(m['sender_id']),
      senderName: senderProf?.full_name ?? 'User',
      body: String(m['body']),
      createdAt: String(m['created_at']),
    });
  }

  const conversations = convs.map((c) => {
    const cid = String(c['id']);
    const list = groupedMsgs[cid] ?? [];
    const last = list[list.length - 1];
    const members = (c['conversation_members'] as Array<Record<string, unknown>>) ?? [];

    if (c['type'] === 'service_group') {
      return {
        id: cid,
        driverId: String(c['driver_id']),
        type: 'service_group',
        title: String(c['title'] ?? 'Service'),
        subtitle: 'Service Chat',
        lastMessage: last?.body,
        lastMessageAt: last?.createdAt,
        unreadCount: 0,
      };
    }

    const peer = members.find((m) => String(m['user_id']) !== currentUserId);
    const peerProf = peer?.['profiles'] as { full_name?: string; role?: string } | undefined;
    const prefix = peerProf?.role === 'driver' ? 'Driver: ' : '';
    return {
      id: cid,
      driverId: String(c['driver_id']),
      type: 'direct',
      title: `${prefix}${peerProf?.full_name ?? 'Member'}`,
      peerUserId: peer ? String(peer['user_id']) : undefined,
      lastMessage: last?.body,
      lastMessageAt: last?.createdAt,
      unreadCount: 0,
    };
  });

  return { conversations, messages: groupedMsgs };
}

async function fetchChats(userClient: SupabaseClient, userId: string) {
  const [{ data: convs, error: convErr }, { data: msgs, error: msgErr }] = await Promise.all([
    userClient
      .from('conversations')
      .select('id, driver_id, type, title, conversation_members(user_id, profiles(full_name, role))'),
    userClient
      .from('messages')
      .select('id, conversation_id, sender_id, body, created_at, profiles(full_name)')
      .order('created_at', { ascending: true }),
  ]);

  if (convErr) throw new Error(convErr.message);
  if (msgErr) throw new Error(msgErr.message);

  return buildChatPayload(
    (convs as Array<Record<string, unknown>>) ?? [],
    (msgs as Array<Record<string, unknown>>) ?? [],
    userId,
  );
}

export async function handleChatsRequest(req: Request): Promise<Response> {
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

    const subPath = getSubPath(req, 'chats');

    if (req.method === 'GET' && (subPath === '/' || subPath === '')) {
      const payload = await fetchChats(userClient, user.id);
      return jsonResponse(payload, 200, origin);
    }

    if (req.method === 'POST' && subPath === '/direct') {
      const body = await parseJsonBody<DirectChatBody>(req);
      if (!body.otherUserId) {
        return jsonResponse({ error: 'otherUserId is required' }, 400, origin);
      }
      const { data, error } = await userClient.rpc('ensure_direct_conversation', {
        p_other_user_id: body.otherUserId,
      });
      if (error || !data) {
        return jsonResponse({ error: error?.message ?? 'Could not open chat' }, 400, origin);
      }
      const payload = await fetchChats(userClient, user.id);
      return jsonResponse({ conversationId: String(data), ...payload }, 200, origin);
    }

    if (req.method === 'POST' && subPath === '/messages') {
      const body = await parseJsonBody<SendMessageBody>(req);
      const text = body.body?.trim();
      if (!body.conversationId || !text) {
        return jsonResponse({ error: 'conversationId and body are required' }, 400, origin);
      }

      const { error } = await userClient.from('messages').insert({
        conversation_id: body.conversationId,
        sender_id: user.id,
        body: text,
        ...(body.clientCreatedAt ? { client_created_at: body.clientCreatedAt } : {}),
      });
      if (error) {
        return jsonResponse({ error: error.message }, 400, origin);
      }

      let absentMarked = false;
      if (body.marksAbsent) {
        const { data: prof } = await userClient
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single();
        if (prof?.role === 'student') {
          const { error: absErr } = await userClient.rpc('mark_ride_event', {
            p_student_id: user.id,
            p_type: 'absent',
            p_note: 'Reported not riding via chat',
          });
          absentMarked = !absErr;
        }
      }

      const payload = await fetchChats(userClient, user.id);
      return jsonResponse({ sent: true, absentMarked, ...payload }, 201, origin);
    }

    return jsonResponse({ error: 'Not found' }, 404, origin);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const status = message.includes('Invalid JSON') ? 400 : 500;
    return jsonResponse({ error: message }, status, origin);
  }
}

if (import.meta.main) {
  Deno.serve(handleChatsRequest);
}
