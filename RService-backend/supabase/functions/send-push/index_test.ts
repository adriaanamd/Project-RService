import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { buildFcmMessage } from './index.ts';

Deno.test('buildFcmMessage formats Android high-priority FCM v1 payload', () => {
  const msg = buildFcmMessage('device-tok-123', {
    recipient_ids: ['u1'],
    title: 'RService Pick Up',
    body: 'John Andrei King was picked up.',
    event_type: 'pickup',
    data: { student_id: 'u1' },
  });

  assertEquals(msg.message.token, 'device-tok-123');
  assertEquals(msg.message.notification.title, 'RService Pick Up');
  assertEquals(msg.message.data.event_type, 'pickup');
  assertEquals(msg.message.android.priority, 'HIGH');
});
