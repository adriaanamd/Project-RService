import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handleParentLinksRequest } from './index.ts';

Deno.test('handleParentLinksRequest handles OPTIONS preflight', async () => {
  const res = await handleParentLinksRequest(
    new Request('http://localhost/functions/v1/parent-links/request', {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:4200' },
    }),
  );
  assertEquals(res.status, 200);
});
