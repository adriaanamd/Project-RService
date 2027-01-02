import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? 'https://vnftizxdjclywqqxfodl.supabase.co';
const secretKeysJson = Deno.env.get('SUPABASE_SECRET_KEYS');
const secretKeys = secretKeysJson ? (JSON.parse(secretKeysJson) as Record<string, string>) : {};
const SERVICE_ROLE_KEY = secretKeys.default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

if (!SERVICE_ROLE_KEY) {
  console.error('Set SUPABASE_SECRET_KEYS or SUPABASE_SERVICE_ROLE_KEY before running seed-remote.ts');
  Deno.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const password = 'RService2026!';

async function ensureUser(email: string, fullName: string): Promise<string> {
  const { data: list } = await supabase.auth.admin.listUsers();
  const existing = list?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (existing) return existing.id;

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error || !data.user) {
    throw new Error(`Failed creating ${email}: ${error?.message}`);
  }
  return data.user.id;
}

const adminId = await ensureUser('admin@rservice.rshs3.edu.ph', 'RService Coordinator');
const driverId = await ensureUser('juan.delacruz@rservice.rshs3.edu.ph', 'Juan Dela Cruz');
const student1Id = await ensureUser('john.king@rservice.rshs3.edu.ph', 'John Andrei King');
const student2Id = await ensureUser('marianne.sylvia@rservice.rshs3.edu.ph', 'Marianne Sylvia');
const parentId = await ensureUser('parent.king@rservice.rshs3.edu.ph', 'Elena King');

await supabase.from('profiles').upsert([
  { id: adminId, role: 'admin', full_name: 'RService Coordinator', phone: '+63 917 000 0001' },
  { id: driverId, role: 'driver', full_name: 'Juan Dela Cruz', phone: '+63 917 555 0102' },
  { id: student1Id, role: 'student', full_name: 'John Andrei King', phone: '+63 917 555 0103' },
  { id: student2Id, role: 'student', full_name: 'Marianne Sylvia', phone: '+63 917 555 0104' },
  { id: parentId, role: 'parent', full_name: 'Elena King', phone: '+63 917 555 0105' },
]);

await supabase.from('drivers').upsert({
  user_id: driverId,
  service_code: '2023-LPt6u-d',
  max_students: 7,
  plate_number: 'NAA 4821',
  body_number: 'RS-03',
  is_sharing_location: true,
});

await supabase.from('students').upsert([
  {
    user_id: student1Id,
    driver_id: driverId,
    grade_section: 'Grade 12 - STEM A',
    user_code: 'LPt6uzEFCAW',
    anon_id: 'RSHS-JAK01',
    is_sharing_location: true,
  },
  {
    user_id: student2Id,
    driver_id: driverId,
    grade_section: 'Grade 11 - STEM B',
    user_code: 'MNS842KLQ9P',
    anon_id: 'RSHS-MNS02',
    is_sharing_location: true,
  },
]);

await supabase.from('parent_links').upsert(
  { student_id: student1Id, parent_id: parentId, status: 'approved' },
  { onConflict: 'student_id,parent_id' },
);

await supabase.from('locations').upsert([
  { user_id: driverId, lat: 14.8289, lng: 120.3147, accuracy: 8.5, is_active: true },
  { user_id: student1Id, lat: 14.8264, lng: 120.3095, accuracy: 12.0, is_active: true },
  { user_id: student2Id, lat: 14.8312, lng: 120.3018, accuracy: 10.0, is_active: true },
]);

const { data: groupConv } = await supabase
  .from('conversations')
  .select('id')
  .eq('driver_id', driverId)
  .eq('type', 'service_group')
  .single();

if (groupConv) {
  await supabase.from('conversation_members').upsert([
    { conversation_id: groupConv.id, user_id: driverId },
    { conversation_id: groupConv.id, user_id: student1Id },
    { conversation_id: groupConv.id, user_id: student2Id },
  ]);
  const { count } = await supabase
    .from('messages')
    .select('*', { count: 'exact', head: true })
    .eq('conversation_id', groupConv.id);
  if (!count) {
    await supabase.from('messages').insert({
      conversation_id: groupConv.id,
      sender_id: driverId,
      body: 'Good morning everyone! Departing Kalayaan gate in 10 minutes.',
    });
  }
}

const { data: existingDirect } = await supabase
  .from('conversations')
  .select('id')
  .eq('driver_id', driverId)
  .eq('type', 'direct')
  .limit(1)
  .maybeSingle();

let directId = existingDirect?.id;
if (!directId) {
  const { data: createdDirect } = await supabase
    .from('conversations')
    .insert({ driver_id: driverId, type: 'direct' })
    .select('id')
    .single();
  directId = createdDirect?.id;
}

if (directId) {
  await supabase.from('conversation_members').upsert([
    { conversation_id: directId, user_id: driverId },
    { conversation_id: directId, user_id: student1Id },
  ]);
  const { count } = await supabase
    .from('messages')
    .select('*', { count: 'exact', head: true })
    .eq('conversation_id', directId);
  if (!count) {
    await supabase.from('messages').insert([
      {
        conversation_id: directId,
        sender_id: student1Id,
        body: '🙅 I will not be riding today.',
        created_at: '2023-06-20T16:02:00+08:00',
      },
      {
        conversation_id: directId,
        sender_id: student1Id,
        body: '⌚ ETA?',
        created_at: '2023-06-20T16:02:10+08:00',
      },
    ]);
  }
}

const { count: evtCount } = await supabase
  .from('ride_events')
  .select('*', { count: 'exact', head: true });
if (!evtCount) {
  await supabase.from('ride_events').insert([
    { student_id: student1Id, driver_id: driverId, type: 'pickup', note: 'Picked up at Rizal Hwy Stop' },
    { student_id: student1Id, driver_id: driverId, type: 'drop', note: 'Dropped off at RSHS III Gate' },
    { student_id: student2Id, driver_id: driverId, type: 'pickup', note: 'Picked up at Binictican' },
  ]);
}

const { count: fbCount } = await supabase
  .from('feedback')
  .select('*', { count: 'exact', head: true });
if (!fbCount) {
  await supabase.from('feedback').insert({
    student_id: student1Id,
    driver_id: driverId,
    comment: 'The drive is fine and smooth, I was able to sleep during the drive.',
    rating: 5,
  });
}

console.log('Seeded 5 GoTrue users and RSHS III Capstone data successfully!');
