export const OPENING_PATH_OPTIONS = ['Undergraduate', 'Graduate', 'PhD', 'Personal Development'];

export function resolveOpeningPathChoice(value) {
  const text = String(value || '').trim();
  const normalized = text.toLowerCase().replace(/[.]/g, '');

  if (/^(undergrad(?:uate)?|bachelor)$/.test(normalized)) {
    return { category: 'Undergraduate', degree: 'Undergraduate' };
  }
  if (/^(phd|doctoral|doctorate|postgraduate(?:\s*\/\s*doctoral)?)$/.test(normalized)) {
    return { category: 'Postgraduate / Doctoral', degree: 'PhD' };
  }
  if (/^personal development$/.test(normalized)) {
    return { category: 'Personal Development', degree: 'Personal Development' };
  }
  if (/^(grad(?:uate)?|mba|masters?|master's)$/.test(normalized)) {
    return { category: 'Graduate', degree: 'Graduate' };
  }
  return null;
}

// The application type is the student's to choose: a model's PROFILE never
// changes the category, or a degree they have already named.
export function keptType(profile, chosen = {}) {
  if (!profile || !chosen?.category) return profile;
  const named = chosen.degree && !/^(?:graduate|other)$/i.test(chosen.degree);
  return { ...profile, category: chosen.category, ...(named ? { degree: chosen.degree } : {}) };
}

export function keepChosenType(raw, chosen = {}) {
  if (!chosen?.category) return raw;
  return String(raw || '').replace(/<PROFILE>([\s\S]*?)<\/PROFILE>/g, (block, json) => {
    try { return `<PROFILE>${JSON.stringify(keptType(JSON.parse(json), chosen))}</PROFILE>`; } catch { return block; }
  });
}

// After a new candidate picks a track, show the confirm-details step before
// chat. Gated on firstLoginSetupComplete (which nothing auto-flips) rather than
// oauthDetailsConfirmed (auto-flipped by getUserById/verifyCredentials once
// name+residency+age are present). OAuth users are excluded — they confirm via
// the existing Settings-tab flow (requiresOAuthDetails).
export function needsCandidateDetailsConfirm(user = null, profile = null) {
  if (!user) return false;
  if (user.firstLoginSetupComplete !== false) return false;
  if (user.oauthProvider) return false;
  // The sign-up form already asked for all three; do not ask twice.
  if (user.name && user.residency && user.age) return false;
  return !!String(profile?.category || '').trim();
}

export function responseAttemptsScoring(response = {}) {
  const raw = String(response.raw || response.message || '');
  const patch = response.statePatch || {};
  return /<(?:SCORES|PROGRAMS)>/i.test(raw)
    || !!patch.scores
    || (Array.isArray(patch.programs) && patch.programs.length > 0);
}
