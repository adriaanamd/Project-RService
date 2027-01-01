import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { mapFeedbackRows } from './index.ts';

Deno.test('mapFeedbackRows maps student full name and numeric rating', () => {
  const mapped = mapFeedbackRows([
    {
      id: 'fb-1',
      student_id: 'stu-1',
      driver_id: 'drv-1',
      comment: 'Smooth ride!',
      rating: 5,
      created_at: '2027-01-01T08:00:00Z',
      students: { profiles: { full_name: 'John Andrei King' } },
    },
  ]);

  assertEquals(mapped[0].studentName, 'John Andrei King');
  assertEquals(mapped[0].rating, 5);
});
