import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createUserClient, extractBearerToken, getDefaultApiKey } from './supabase.ts';

Deno.test('getDefaultApiKey reads the default key from Supabase key maps', () => {
  assertEquals(getDefaultApiKey('{"default":"sb_secret_test","worker":"sb_secret_worker"}', 'keys'), 'sb_secret_test');
  assertEquals(getDefaultApiKey(undefined, 'keys'), null);
});

Deno.test('extractBearerToken extracts token and rejects malformed Authorization headers', () => {
  const validReq = new Request('http://localhost/test', {
    headers: { Authorization: 'Bearer abc.def.ghi' },
  });
  assertEquals(extractBearerToken(validReq), 'abc.def.ghi');

  const missingReq = new Request('http://localhost/test');
  assertEquals(extractBearerToken(missingReq), null);

  const emptyReq = new Request('http://localhost/test', {
    headers: { Authorization: 'Bearer   ' },
  });
  assertEquals(extractBearerToken(emptyReq), null);
});

Deno.test('createUserClient returns null without bearer token', () => {
  const req = new Request('http://localhost/test');
  assertEquals(createUserClient(req), null);
});
