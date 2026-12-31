// Career: three roles from the person's own background, real openings for one of
// them, and an application they check and send themselves.
import { DATA_ONLY, FINDER, ask, inLanguage, searched } from './ask.js';
import { JOB_DOMAINS, openJobs } from './boards.js';
import { linkedInJobs, webJobs } from './web-jobs.js';
import { borrows, clip, invents, unearned, isIn, joinWrapped, list } from './text.js';

const MAX_CV = 14000;
const FACTS = ['currentRole', 'currentCompany', 'workYears', 'workSummary', 'achievementsImpact', 'leadershipEvidence', 'industry', 'education', 'degreeSubject', 'languages', 'careerDirection'];

export const background = ({ cvText, profile } = {}) => ({
  cv: joinWrapped(cvText).slice(0, MAX_CV),
  answers: FACTS.map(key => [key, profile?.[key]]).filter(([, value]) => value && value !== 'To decide').map(([key, value]) => `${key}: ${[value].flat().join('; ')}`).join('\n').slice(0, 4000),
});
const shown = own => `<cv>\n${own.cv || 'No CV'}\n</cv>\n<answers>\n${own.answers || 'None'}\n</answers>`;

export async function suggestRoles({ user, own, want, place, refused = [], language }) {
  const { json } = await ask({
    user, feature: 'career_roles', maxTokens: 1500,
    system: `You are a senior career adviser. Suggest exactly three job titles that employers really advertise and that this person could be interviewed for now. Be specific: "Enterprise Account Executive", not "Sales". Make the three clearly different. ${DATA_ONLY}
Answer only with JSON: {"roles":[{"title":"English job title, at most 6 words","quote":"the one line of their CV or answers that best supports it, copied exactly, at most 160 characters","why":"one short sentence, at most 20 words, on why that line fits this job","gap":"one short sentence, at most 16 words, on the main thing an employer would miss"}]}
Never mention schools or degrees unless the job legally needs one.${inLanguage(language, '"why" and "gap"')}`,
    content: `They want: ${want}. Place: ${place}.${refused.length ? ` Already turned down: ${refused.slice(-12).join('; ')}.` : ''}\n${shown(own)}`,
  });
  return list(json?.roles).map(role => ({ title: clip(role.title, 80), quote: clip(role.quote, 260), why: clip(role.why, 220), gap: clip(role.gap, 200) }))
    .filter(role => role.title && role.why && isIn(role.quote.replace(/…$/, ''), `${own.cv}\n${own.answers}`)).slice(0, 3);
}

// Only the role and the place are searched for, never anything about the person.
// The place goes in the words of the search: the tool's own country setting
// refuses many countries, and then nothing is searched at all.
async function boardJobsFound({ user, role, place, skip, get }) {
  const { blocks } = await ask({
    user, feature: 'career_search', model: FINDER, maxTokens: 700,
    system: 'You look for current job openings with the web_search tool. Make up to 2 different short searches: the title with the place, then a close, more common title with the place. Do not describe the results. When done, answer only: done',
    content: `Job title: ${role}\nPlace: ${place}`,
    tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 2, allowed_domains: JOB_DOMAINS }],
  });
  return openJobs([...new Set(searched(blocks).map(item => item.url))], { role, skip, get });
}

const SEARCH_MS = 115_000;
const within = (ms, work) => {
  let timer;
  return Promise.race([work, new Promise((_, stop) => { timer = setTimeout(() => stop(new Error('search timeout')), ms); })]).finally(() => clearTimeout(timer));
};
const sameJob = job => `${job.title}|${job.company}`.toLowerCase().replace(/[^\p{L}\p{N}|]+/gu, ' ');

// { items, links, partial? }: jobs that were read and are open, and pages to look at
// themselves. One search that fails does not take the others down.
export async function findJobs({ user, own, role, place, skip = [], language, get }) {
  const [boards, web, linkedIn] = await Promise.allSettled([
    within(SEARCH_MS, boardJobsFound({ user, role, place, skip, get })),
    within(SEARCH_MS, webJobs({ user, role, place, skip })),
    within(SEARCH_MS, linkedInJobs({ user, role, place })),
  ]);
  const failed = [boards, web, linkedIn].filter(result => result.status === 'rejected');
  failed.forEach(result => console.error('[assist] job search:', result.reason?.message));
  const open = [...new Map([...(web.value?.jobs || []), ...(boards.value || [])].map(job => [sameJob(job), job])).values()].slice(0, 14);
  const links = [...(linkedIn.value || []), ...(web.value?.links || [])].slice(0, 6);
  let items = [];
  let unmatched = false;
  if (open.length) {
    items = await bestJobs({ user, own, role, place, open, language }).catch(() => bestJobs({ user, own, role, place, open, language })).catch((error) => {
      if (!links.length) throw error;
      unmatched = true;
      return [];
    });
  }
  // Nothing found is only said when every search did run.
  if (!items.length && !links.length && failed.length) throw new Error('search unavailable');
  return { items, links, ...(failed.length || unmatched ? { partial: true } : {}) };
}

async function bestJobs({ user, own, role, place, open, language }) {
  const { json } = await ask({
    user, feature: 'career_match', maxTokens: 2500,
    system: `You choose the openings worth this person's time. Keep at most five, best first. Keep a job only when its place suits what they asked for and they could be interviewed for it. The title may differ when the work is close to what they want. When none fits, return an empty list. ${DATA_ONLY}
Answer only with JSON: {"jobs":[{"n":1,"quote":"the one line of their CV or answers that matters most for this job, copied exactly, at most 160 characters","why":"one short sentence, at most 20 words, on why it fits","missing":"one requirement copied exactly from the ad, at most 140 characters, that their CV does not show, or empty"}]}${inLanguage(language, '"why"')}`,
    content: `They want: ${role}. Place: ${place}.\n${shown(own)}\n<jobs>\n${open.map((job, index) => `${index + 1}. ${job.title}, ${job.company}, ${job.place || 'place not given'}\n${job.text.slice(0, 2600)}`).join('\n\n')}\n</jobs>`,
  });
  if (!json) throw new Error('no answer');
  const used = new Set();
  return list(json.jobs).flatMap((pick) => {
    const job = open[Number(pick.n) - 1];
    if (!job || used.has(job.key) || !isIn(pick.quote, `${own.cv}\n${own.answers}`)) return [];
    used.add(job.key);
    const { text: _text, ...rest } = job;
    return [{ ...rest, quote: clip(pick.quote, 260), why: clip(pick.why, 220), missing: isIn(pick.missing, job.text) ? clip(pick.missing, 220) : '' }];
  }).slice(0, 5);
}

// `job` carries the text of the ad: from its board, or as the person pasted it.
export async function prepareApplication({ user, own, job, name, language }) {
  const mine = [own.cv, own.answers, name || ''];
  const run = problem => ask({
    user, feature: 'career_application', maxTokens: 3000,
    system: `You prepare a job application that the person checks and sends. Use only facts in their CV and answers. Never add a skill, tool, employer, number or result they did not write, even when the ad asks for it. ${DATA_ONLY}
Answer only with JSON: {"title":"job title in the ad","company":"employer in the ad","lines":[{"before":"a line of their CV copied exactly","after":"the same fact, sharper and closer to this job, at most 30 words"}],"note":"a note to the employer, 90 to 130 words, first person, plain and specific, no flattery, no invented enthusiasm","questions":[{"q":"a likely interview question","tip":"which of their own experiences to use, at most 20 words"}],"missing":["a requirement copied exactly from the ad that their CV does not show"]}
Give up to 3 lines, exactly 3 questions and up to 3 missing. Write "after" and "note" in the language of the ad.${inLanguage(language, '"q" and "tip"')}`,
    content: `${shown(own)}\nName: ${name || 'not given'}\n<ad>\n${job.title ? `${job.title}, ${job.company}, ${job.place || ''}\n` : ''}${job.text}\n</ad>${problem ? `\nYour last note was refused: it had a number, name or skill that is not in their CV. Leave it out.` : ''}`,
  });
  let json = null;
  let note = '';
  for (let turn = 0; turn < 2 && !note; turn += 1) {
    json = (await run(turn > 0)).json || json;
    const written = String(json?.note || '').trim().slice(0, 1600);
    const named = [job.title || (isIn(json?.title, job.text) ? json.title : ''), job.company || (isIn(json?.company, job.text) ? json.company : '')];
    const known = [...mine, ...named];
    const loose = (written.match(/[^.!?\n]+[.!?]*/g) || []).filter(part => invents(part, known) || unearned(part, mine, job.text).length);
    if (!loose.length && !invents(written, known)) note = written;
    // Second time round, the sentences they could not stand behind are taken out.
    else if (turn) note = loose.reduce((text, part) => text.replace(part, ''), written).replace(/ {2,}/g, ' ').trim();
  }
  if (!json) return null;
  const lines = list(json.lines).filter(line => line.after && isIn(line.before, own.cv) && !invents(line.after, mine) && !borrows(line.after, mine, job.text))
    .map(line => ({ before: clip(line.before, 400), after: clip(line.after, 400) })).slice(0, 3);
  if (!note && !lines.length) return null;
  return {
    title: job.title || (isIn(json.title, job.text) ? clip(json.title, 160) : ''), company: job.company || (isIn(json.company, job.text) ? clip(json.company, 100) : ''),
    lines, note, questions: list(json.questions).filter(item => item.q).map(item => ({ q: clip(item.q, 240), tip: clip(item.tip, 220) })).slice(0, 3),
    missing: (Array.isArray(json.missing) ? json.missing : []).filter(item => isIn(item, job.text) && !isIn(item, own.cv)).map(item => clip(item, 220)).slice(0, 3),
  };
}
