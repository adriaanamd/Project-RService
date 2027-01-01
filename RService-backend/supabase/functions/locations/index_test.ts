import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { computeInitials, mapLocationRows } from './index.ts';

Deno.test('computeInitials matches frontend initials formatting', () => {
  assertEquals(computeInitials('Juan Dela Cruz'), 'JDC');
  assertEquals(computeInitials('John Andrei King'), 'JAK');
  assertEquals(computeInitials('Admin'), 'AD');
});

Deno.test('mapLocationRows hides student self pin while keeping driver pin', () => {
  const mapped = mapLocationRows(
    [
      {
        user_id: 'stu-1',
        lat: 14.82,
        lng: 120.31,
        accuracy: 10,
        is_active: true,
        updated_at: '2027-01-01T00:00:00Z',
        profiles: { full_name: 'John Andrei King', role: 'student' },
      },
      {
        user_id: 'drv-1',
        lat: 14.83,
        lng: 120.32,
        accuracy: 8,
        is_active: true,
        updated_at: '2027-01-01T00:00:00Z',
        profiles: { full_name: 'Juan Dela Cruz', role: 'driver' },
      },
    ],
    'stu-1',
    'student',
  );

  assertEquals(mapped.length, 1);
  assertEquals(mapped[0].initials, 'JDC');
});
