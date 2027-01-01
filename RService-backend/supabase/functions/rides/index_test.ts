import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { mapRideEventRows } from './index.ts';

Deno.test('mapRideEventRows maps nested student name and ride fields', () => {
  const mapped = mapRideEventRows([
    {
      id: 're-1',
      student_id: 'stu-1',
      driver_id: 'drv-1',
      type: 'pickup',
      note: 'Rizal Hwy Stop',
      created_at: '2027-01-01T07:00:00Z',
      students: { profiles: { full_name: 'John Andrei King' } },
    },
  ]);

  assertEquals(mapped[0].studentName, 'John Andrei King');
  assertEquals(mapped[0].type, 'pickup');
});
