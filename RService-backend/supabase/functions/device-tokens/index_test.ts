import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handleDeviceTokensRequest } from './index.ts';

Deno.test('handleDeviceTokensRequest handles OPTIONS and rejects GET with 405', async () => {
  const opt = await handleDeviceTokensRequest(
    new Request('http://localhost/functions/v1/device-tokens', {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:4200' },
    }),
  );
  assertEquals(opt.status, 200);

  const getRes = await handleDeviceTokensRequest(
    new Request('http://localhost/functions/v1/device-tokens', { method: 'GET' }),
  );
  assertEquals(getRes.status, 405);
});
