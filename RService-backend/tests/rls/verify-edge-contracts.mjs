import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const functionsDir = path.resolve('supabase/functions');
const expectedFunctions = [
  'auth',
  'profile',
  'services',
  'parent-links',
  'locations',
  'chats',
  'rides',
  'feedback',
  'device-tokens',
  'sync',
  'admin-dashboard',
  'admin-users',
  'delete-account',
  'send-push',
  'routing',
  'incidents',
];

for (const fn of expectedFunctions) {
  const entry = path.join(functionsDir, fn, 'index.ts');
  assert.ok(fs.existsSync(entry), `Missing Edge Function entrypoint: ${fn}/index.ts`);
}

const configToml = fs.readFileSync(path.resolve('supabase/config.toml'), 'utf8');
assert.match(configToml, /\[functions\.auth\]\s*verify_jwt\s*=\s*false/i, 'auth function must disable gateway verify_jwt for signin/signup');

const frontendSrc = path.resolve('..', 'RService-frontend', 'src');
function walkTs(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkTs(full));
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      files.push(full);
    }
  }
  return files;
}

const tsFiles = walkTs(frontendSrc);
const forbiddenPatterns = [
  /@supabase\/supabase-js/,
  /\.from\(['"`]/,
  /\.rpc\(['"`]/,
  /functions\.invoke\(/,
];

for (const file of tsFiles) {
  const content = fs.readFileSync(file, 'utf8');
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(
      content,
      pattern,
      `Forbidden direct Supabase query pattern ${pattern} found in ${path.relative(frontendSrc, file)}`,
    );
  }
}

console.log(
  `Verified ${expectedFunctions.length} Edge Functions and confirmed 0 direct Supabase queries across ${tsFiles.length} frontend TypeScript files.`,
);
