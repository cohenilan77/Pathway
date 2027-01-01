import { getStore } from '../../store.js';
import { getUserData } from '../../db.js';
import { languageName, schoolsWith } from '../../catalog/data.js';
import { fieldsOf } from '../../catalog/fields.js';
import { placeOf } from '../../exclusions.js';

// Searches the one school file every pathway uses. What it does not hold, such as
// a price or a test score for a program, is left out and never guessed.
const KINDS = [[/undergrad|bachelor|\bb\.?[as]c?\b/i, 'b'], [/executive|\bemba\b/i, 'ae'], [/mba/i, 'ae'], [/ll\.?m/i, 'l'], [/\bj\.?d\b/i, 'j'], [/mpp|mpa|public (?:policy|admin)/i, 'pm'], [/\bm\.?d\b|medicine/i, 'db'], [/ph\.?\s?d|doctor/i, 'r']];
export async function searchPrograms({ keywords = [], country, degree, limit = 10 } = {}) {
  const kinds = degree ? KINDS.find(([pattern]) => pattern.test(degree))?.[1] || 'mpl' : 'bmaeljpdr';
  const words = (Array.isArray(keywords) ? keywords : [keywords]).map(word => String(word).toLowerCase().trim()).filter(Boolean);
  const fields = fieldsOf(words.join(' '), 3);
  const found = [];
  for (const school of schoolsWith(kinds)) {
    if (country && placeOf({ location: school.location }, [country]) !== 'inside') continue;
    const named = words.some(word => school.name.toLowerCase().includes(word));
    const best = school.programs.map(program => ({ program, points: !words.length || named ? 1 : (words.some(word => program.title.toLowerCase().includes(word)) ? 2 : 0) + (program.fields.some(field => fields.includes(field)) ? 1 : 0) }))
      .filter(item => item.points).sort((a, b) => b.points - a.points || (b.program.lang === 'en') - (a.program.lang === 'en')).slice(0, named ? 6 : 1);
    for (const { program, points } of best) found.push({ name: program.title, school: school.name, degree: program.degree, location: school.location, country: school.country, language: languageName(program.lang) || 'not given', years: program.years, page: program.url || school.url, points, rank: school.rank || 9999 });
  }
  const most = Math.min(30, Math.max(1, Number(limit) || 10));
  return found.sort((a, b) => b.points - a.points || a.rank - b.rank).slice(0, most).map(({ points, rank, ...item }) => item);
}

export async function getCandidateProfile(candidateId) {
  const store = getStore();
  // The candidate's actual journey data (category, grade, intendedMajor,
  // pathwayType, candidateFacts, scores, chosenSchools, etc.) lives in
  // userdata:<id> — written by the advisor conversation via
  // persistStatePatch/setUserData — not on the raw account record at
  // user:<id>, which only ever has account fields (name/email/residency/
  // age/plan). Reading user:<id> alone left every consumer of this function
  // (ChatAgent, SimulationAgent, InterviewAgent, SettingsAgent,
  // CommunityAgent, NaggerAgent, MatchingAgent) with an effectively empty
  // profile regardless of how much the candidate had actually shared.
  const [user, data] = await Promise.all([
    store.get(`user:${candidateId}`),
    getUserData(candidateId).catch(() => null),
  ]);
  if (!user && !data) return null;

  const profile = data?.profile || {};
  const chosenSchools = Array.isArray(data?.chosenSchools) ? data.chosenSchools : [];
  return {
    id: user?.id || candidateId,
    name: user?.name,
    email: user?.email,
    residency: user?.residency,
    age: user?.age,
    plan: user?.plan,
    // Full real profile first, so category/degree/grade/intendedMajor/
    // destination/pathwayType/candidateFacts/whyMBA/etc. are all present.
    ...profile,
    // Backward-compatible aliases the existing callers above already read.
    gmat: profile.gmat ?? null,
    gpa: profile.gpa ?? null,
    workExperience: profile.workYears ?? profile.workExperience ?? null,
    targetPrograms: chosenSchools.length ? chosenSchools : (profile.targetSchools || []),
    journeyType: profile.category || profile.degree || null,
    scores: data?.scores || null,
  };
}

export async function searchCommunityMembers({ journeyType, targetSchool, limit = 20 } = {}) {
  const store = getStore();
  const allKeys = await store.keys('user:*');
  const users = await Promise.all(
    allKeys
      .filter(k => !k.includes(':') || k.split(':').length === 2)
      .map(k => store.get(k))
  );
  let members = users.filter(u => u && u.role === 'candidate' && u.communityOptIn);

  if (journeyType) members = members.filter(u => u.journeyType === journeyType);
  if (targetSchool) {
    members = members.filter(u =>
      u.targetPrograms?.some(p => p.toLowerCase().includes(targetSchool.toLowerCase()))
    );
  }

  return members.slice(0, limit).map(u => ({
    id: u.id,
    name: u.name,
    journeyType: u.journeyType,
    targetPrograms: u.targetPrograms,
    residency: u.residency,
  }));
}
