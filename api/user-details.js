import { getUserIdByToken, updateUserDetails, publicUser } from '../lib/db.js';
import { userFieldError } from '../lib/safe-text.js';

function getToken(req) {
  const header = req.headers.authorization || '';
  if (header.toLowerCase().startsWith('bearer ')) return header.slice(7).trim();
  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const userId = await getUserIdByToken(getToken(req));
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized.' });
    return;
  }

  // A plan sent here is ignored: only an admin can change one
  // (api/admin-user-action.js).
  const { name, residency, age, phone, linkedin, oauthDetailsConfirmed } = req.body || {};
  const invalid = userFieldError({ name, residency, age, phone, linkedin });
  if (invalid) {
    res.status(400).json({ error: invalid });
    return;
  }
  const ageNumber = age === '' || age == null ? null : Number(age);
  if (!String(name || '').trim()) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  if (!String(residency || '').trim()) {
    res.status(400).json({ error: 'Country of residence is required.' });
    return;
  }
  if (!Number.isFinite(ageNumber) || ageNumber < 13 || ageNumber > 120) {
    res.status(400).json({ error: 'Enter a valid age.' });
    return;
  }

  const user = await updateUserDetails(userId, {
    name,
    residency,
    age: ageNumber,
    phone,
    linkedin,
    oauthDetailsConfirmed,
    firstLoginSetupComplete: true,
  });

  res.status(200).json({ user: publicUser(user) });
}
