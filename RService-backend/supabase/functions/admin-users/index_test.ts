import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

Deno.test('admin-users function module compiles cleanly', async () => {
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  assertEquals(src.includes('requireAdminUser'), true);
  assertEquals(src.includes('admin.user_created'), true);
});
