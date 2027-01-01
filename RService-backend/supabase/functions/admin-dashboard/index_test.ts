import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handleAdminDashboardRequest, mapAdminUsers } from './index.ts';

Deno.test('mapAdminUsers flattens driver and student relations and attaches auth emails', () => {
  const mapped = mapAdminUsers(
    [
      {
        id: 'drv-1',
        role: 'driver',
        full_name: 'Juan Dela Cruz',
        phone: '+63 917 555 0102',
        created_at: '2027-01-01T00:00:00Z',
        drivers: {
          service_code: '2023-LPt6u-d',
          max_students: 7,
          plate_number: 'NAA 4821',
          body_number: 'RS-03',
          is_sharing_location: true,
        },
        students: null,
      },
    ],
    { 'drv-1': 'juan.delacruz@rservice.rshs3.edu.ph' },
  );

  assertEquals(mapped[0].email, 'juan.delacruz@rservice.rshs3.edu.ph');
  assertEquals(mapped[0].serviceCode, '2023-LPt6u-d');
  assertEquals(mapped[0].isSharingLocation, true);
});

Deno.test('handleAdminDashboardRequest responds to CORS preflight', async () => {
  const res = await handleAdminDashboardRequest(
    new Request('http://localhost/functions/v1/admin-dashboard', {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:4200' },
    }),
  );
  assertEquals(res.status, 200);
});
