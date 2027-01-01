import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { buildChatPayload } from './index.ts';

Deno.test('buildChatPayload maps service group and direct chat titles and last messages', () => {
  const result = buildChatPayload(
    [
      {
        id: 'c-group',
        driver_id: 'drv-1',
        type: 'service_group',
        title: 'Service',
        conversation_members: [],
      },
      {
        id: 'c-direct',
        driver_id: 'drv-1',
        type: 'direct',
        title: null,
        conversation_members: [
          { user_id: 'stu-1', profiles: { full_name: 'John Andrei King', role: 'student' } },
          { user_id: 'drv-1', profiles: { full_name: 'Juan Dela Cruz', role: 'driver' } },
        ],
      },
    ],
    [
      {
        id: 'm-1',
        conversation_id: 'c-direct',
        sender_id: 'stu-1',
        body: 'ETA?',
        created_at: '2027-01-01T00:00:00Z',
        profiles: { full_name: 'John Andrei King' },
      },
    ],
    'stu-1',
  );

  assertEquals(result.conversations[0].subtitle, 'Service Chat');
  assertEquals(result.conversations[1].title, 'Driver: Juan Dela Cruz');
  assertEquals(result.conversations[1].lastMessage, 'ETA?');
  assertEquals(result.messages['c-direct'].length, 1);
});
