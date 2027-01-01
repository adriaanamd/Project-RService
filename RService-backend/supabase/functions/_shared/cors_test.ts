import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { buildCorsHeaders, getSubPath } from '../_shared/cors.ts';

Deno.test('buildCorsHeaders allows configured origin and rejects unknown origin to primary', () => {
  const allowed = buildCorsHeaders('http://localhost:4200');
  assertEquals(allowed['Access-Control-Allow-Origin'], 'http://localhost:4200');

  const loopback = buildCorsHeaders('http://127.0.0.1:4200');
  assertEquals(loopback['Access-Control-Allow-Origin'], 'http://127.0.0.1:4200');

  const unknown = buildCorsHeaders('https://evil.example.com');
  assertEquals(unknown['Access-Control-Allow-Origin'], 'http://localhost:4200');
});

Deno.test('getSubPath normalizes local and hosted Edge Function paths', () => {
  const req1 = new Request('https://example.supabase.co/functions/v1/auth/signin');
  assertEquals(getSubPath(req1, 'auth'), '/signin');

  const req2 = new Request('http://127.0.0.1:54321/functions/v1/locations/');
  assertEquals(getSubPath(req2, 'locations'), '/');
});
