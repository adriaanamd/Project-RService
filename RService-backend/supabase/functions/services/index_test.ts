import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handleServicesRequest } from './index.ts';

Deno.test('handleServicesRequest responds to CORS preflight', async () => {
  const res = await handleServicesRequest(
    new Request('http://localhost/functions/v1/services/lookup?code=2023-LPt6u-d', {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:4200' },
    }),
  );
  assertEquals(res.status, 200);
});
