// One-off: report accounts sharing a local part, and optionally delete a
// specific stub account by id. REPORT ONLY by default — deletion requires
// passing the id explicitly.
//
//   node scripts/cleanup-duplicate-users.js                → report
//   node scripts/cleanup-duplicate-users.js --delete <id>  → delete that user
//   node scripts/cleanup-duplicate-users.js --backfill     → backfill local-part index
import { getAllUserIds, getUserById, deleteUser } from '../lib/db.js';
import { emailLocalPart } from '../lib/auth.js';

const args = process.argv.slice(2);
const deleteIdx = args.indexOf('--delete');

if (args.includes('--backfill')) {
  const { getStore } = await import('../lib/store.js');
  const store = getStore();
  for (const id of await getAllUserIds()) {
    const u = await getUserById(id);
    const lp = emailLocalPart(u?.email);
    if (lp) await store.sadd(`user:byLocalPart:${lp}`, id);
  }
  console.log('Backfilled local-part index.');
  process.exit(0);
}

if (deleteIdx !== -1 && args[deleteIdx + 1]) {
  const id = args[deleteIdx + 1];
  const user = await getUserById(id);
  if (!user) { console.error('No such user:', id); process.exit(1); }
  console.log(`Deleting: ${user.name} <${user.email}> (id ${id})`);
  await deleteUser(id);   // purges sessions, usage, chat, byEmail index — verified
  console.log('Deleted.');
  process.exit(0);
}

// Report mode
const ids = await getAllUserIds();
const byLocal = new Map();
for (const id of ids) {
  const u = await getUserById(id);
  if (!u?.email) continue;
  const lp = emailLocalPart(u.email);
  if (!byLocal.has(lp)) byLocal.set(lp, []);
  byLocal.get(lp).push({ id: u.id, name: u.name, email: u.email, createdAt: new Date(u.createdAt).toISOString() });
}
for (const [lp, users] of byLocal) {
  if (users.length > 1) {
    console.log(`\n"${lp}" — ${users.length} accounts:`);
    users.forEach(u => console.log(`  ${u.id}  ${u.email}  (${u.name}, created ${u.createdAt})`));
  }
}
