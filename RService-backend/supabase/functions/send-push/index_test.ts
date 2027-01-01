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

Deno.test('buildFcmMessage routes safety_sos alerts to the emergency SOS channel', () => {
  const msg = buildFcmMessage('admin-tok-999', {
    recipient_ids: ['admin-1'],
    title: 'SOS: Collision Suspected',
    body: '17 occupants at risk on SCTEX corridor.',
    event_type: 'safety_sos',
    data: { incident_id: 'inc-1', severity: 'sos' },
  });

  assertEquals(msg.message.android.notification.channel_id, 'rservice_emergency_sos');
  assertEquals(msg.message.android.notification.sound, 'alarm');
  assertEquals(msg.message.data.event_type, 'safety_sos');
});
