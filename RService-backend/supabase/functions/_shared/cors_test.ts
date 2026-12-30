import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { buildCorsHeaders } from '../_shared/cors.ts';

Deno.test('buildCorsHeaders allows configured origin and rejects unknown origin to primary', () => {
  const allowed = buildCorsHeaders('http://localhost:4200');
  assertEquals(allowed['Access-Control-Allow-Origin'], 'http://localhost:4200');

  const unknown = buildCorsHeaders('https://evil.example.com');
  assertEquals(unknown['Access-Control-Allow-Origin'], 'http://localhost:4200');
});
