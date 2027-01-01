import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { mapAssignedStudents, mapParentChildren } from './profile.ts';

Deno.test('mapAssignedStudents maps snake_case student rows to camelCase DTOs', () => {
  const mapped = mapAssignedStudents([
    {
      user_id: 'stu-1',
      grade_section: 'Grade 12 - STEM A',
      user_code: 'LPt6uzEFCAW',
      is_sharing_location: true,
      is_absent_today: false,
      profiles: { full_name: 'John Andrei King' },
    },
  ]);

  assertEquals(mapped, [
    {
      userId: 'stu-1',
      fullName: 'John Andrei King',
      gradeSection: 'Grade 12 - STEM A',
      userCode: 'LPt6uzEFCAW',
      isSharingLocation: true,
      isAbsentToday: false,
    },
  ]);
});

Deno.test('mapParentChildren maps get_my_children RPC rows cleanly', () => {
  const mapped = mapParentChildren(
    [
      {
        link_id: 'pl-1',
        student_id: 'stu-1',
        full_name: 'John Andrei King',
        grade_section: 'Grade 12 - STEM A',
        user_code: 'LPt6uzEFCAW',
        status: 'approved',
        is_sharing_location: true,
        is_absent_today: false,
        driver_id: 'drv-1',
        driver_name: 'Juan Dela Cruz',
        driver_plate: 'NAA 4821',
        driver_body: 'RS-03',
      },
    ],
    'par-1',
  );

  assertEquals(mapped[0].parentId, 'par-1');
  assertEquals(mapped[0].driverPlate, 'NAA 4821');
  assertEquals(mapped[0].status, 'approved');
});
