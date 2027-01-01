import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { hasChangesSince, pickLatestTimestamp } from './index.ts';

Deno.test('pickLatestTimestamp picks most recent ISO timestamp', () => {
  const latest = pickLatestTimestamp([
    '2027-01-01T08:00:00Z',
    null,
    '2027-01-01T09:15:00Z',
    '2027-01-01T08:30:00Z',
  ]);
  assertEquals(latest, '2027-01-01T09:15:00Z');
});

Deno.test('hasChangesSince compares latestAt against client since cursor', () => {
  assertEquals(hasChangesSince('2027-01-01T09:15:00Z', '2027-01-01T09:00:00Z'), true);
  assertEquals(hasChangesSince('2027-01-01T09:15:00Z', '2027-01-01T09:15:00Z'), false);
  assertEquals(hasChangesSince(null, '2027-01-01T09:00:00Z'), false);
});
