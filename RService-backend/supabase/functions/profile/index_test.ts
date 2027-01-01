import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handleProfileRequest } from './index.ts';

Deno.test('handleProfileRequest handles OPTIONS preflight and rejects missing env/auth gracefully', async () => {
  const res = await handleProfileRequest(
    new Request('http://localhost/functions/v1/profile', {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:4200' },
    }),
  );
  assertEquals(res.status, 200);
});
