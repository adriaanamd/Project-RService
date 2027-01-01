import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handleAuthRequest, validateSignupInput } from './index.ts';

Deno.test('validateSignupInput blocks admin role self-assignment and checks fields', () => {
  assertEquals(
    validateSignupInput({ role: 'admin', email: 'a@b.c', fullName: 'Admin', password: 'secret' }),
    'Admin role cannot be self-assigned',
  );
  assertEquals(
    validateSignupInput({ role: 'student', email: '', fullName: 'Test', password: 'secret' }),
    'Email, full name, and password are required',
  );
  assertEquals(
    validateSignupInput({ role: 'student', email: 'a@b.c', fullName: 'Test', password: '123' }),
    'Password must be at least 6 characters',
  );
  assertEquals(
    validateSignupInput({ role: 'student', email: 'a@b.c', fullName: 'Test', password: 'password123' }),
    null,
  );
});

Deno.test('handleAuthRequest responds to CORS preflight and rejects admin signup with 403', async () => {
  const preflight = await handleAuthRequest(
    new Request('http://localhost/functions/v1/auth/signin', {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:4200' },
    }),
  );
  assertEquals(preflight.status, 200);

  const adminSignup = await handleAuthRequest(
    new Request('http://localhost/functions/v1/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'admin',
        email: 'evil@rshs3.edu.ph',
        fullName: 'Evil User',
        password: 'password123',
      }),
    }),
  );
  assertEquals(adminSignup.status, 403);
});
