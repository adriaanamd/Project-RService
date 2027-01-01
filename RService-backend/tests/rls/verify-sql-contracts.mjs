import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const migrationsDir = path.resolve('supabase/migrations');
const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();

assert.ok(files.length >= 16, `Expected at least 16 migrations, got ${files.length}`);

const combinedSql = files.map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8')).join('\n');

const expectedTables = [
  'profiles',
  'drivers',
  'students',
  'parent_links',
  'locations',
  'ride_events',
  'conversations',
  'conversation_members',
  'messages',
  'feedback',
  'device_tokens',
  'consents',
  'audit_logs',
  'code_lookup_attempts',
  'safety_incidents',
  'telemetry_ring_samples',
  'safety_incident_events',
  'safety_checkins',
  'safety_alerts',
];

for (const tbl of expectedTables) {
  const rlsPattern = new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY`, 'i');
  assert.match(combinedSql, rlsPattern, `Missing RLS enablement for ${tbl}`);
}

assert.match(combinedSql, /Admin role cannot be self-assigned/i, 'complete_signup must block admin');
assert.match(combinedSql, /FOR UPDATE/i, 'Service capacity joins must use FOR UPDATE row lock');
assert.match(combinedSql, /CREATE OR REPLACE FUNCTION public\.can_view_location/i, 'Missing can_view_location RLS helper');
assert.match(combinedSql, /terms_of_service/i, 'Missing terms_of_service consent tracking');
assert.match(combinedSql, /ALTER PUBLICATION supabase_realtime ADD TABLE public\.locations/i, 'Missing Realtime publication');
assert.match(combinedSql, /chk_safety_braking_never_auto_sos/i, 'Missing sudden braking warning-only constraint');
assert.match(combinedSql, /ALTER PUBLICATION supabase_realtime ADD TABLE public\.safety_incidents/i, 'Missing safety_incidents Realtime publication');
assert.match(combinedSql, /ALTER PUBLICATION supabase_realtime ADD TABLE public\.safety_alerts/i, 'Missing safety_alerts Realtime publication');
assert.match(combinedSql, /purge_expired_telemetry_samples/i, 'Missing ephemeral telemetry retention purge RPC');

console.log(`Verified ${files.length} SQL migrations and all ${expectedTables.length} RLS-protected tables.`);
