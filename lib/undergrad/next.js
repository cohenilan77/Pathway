// The school student's one next step. lib/next-step.js takes it from here and
// hands in its own requestLine, so the two files do not import each other.
import { essayNotes } from '../essay-notes.js';
import { isSent } from '../planner.js';
import { interviewDue, outcome, replyOf } from '../school-reply.js';
import { schoolProgress } from '../school-progress.js';
import { undergradGradeNumber, undergradInterestCluster } from '../undergrad-profile.js';
import { undergradFreeExhausted } from '../undergrad-free-tier.js';

const has = value => (Array.isArray(value) ? value.length > 0
  : value && typeof value === 'object' ? Object.keys(value).length > 0 : !!String(value ?? '').trim());
const step = (id, title, why, actionLabel, extra = {}) => ({ id, title, why, actionLabel, ...extra });

const SOON = 14 * 864e5;
const LIST_REQUEST = 'Show me a possible list of schools based on my profile.';
const openTasks = undergrad => (undergrad?.tasks || [])
  .filter(task => task?.title && !['done', 'completed', 'cancelled', 'dismissed'].includes(task.status))
  .sort((a, b) => (Date.parse(a.deadline) || Infinity) - (Date.parse(b.deadline) || Infinity));

export function undergradStep({ profile, programs, chosenSchools, essays, essayReviews, essayText, essaySchool, plan = 'free', planRequest, instantPlans, chat, undergrad, planner, interviews, requestLine, now = Date.now() }) {
  const grade = undergradGradeNumber(profile);
  const early = !!grade && grade <= 10;
  // Grades 9 and 10 save schools first, then build their profile.
  const build = early && has(chosenSchools) ? 3 : 2;
  const buy = () => (planRequest
    ? step('requested', 'Your plan request is sent', planRequest.createdAt && requestLine ? requestLine(planRequest) : 'Your plan is not active yet.', 'See plans', { tab: 'settings', at: build })
    : step('request', instantPlans ? 'Choose your plan' : 'Send your plan request', early ? 'Your plan and practice tests open with it.' : 'Your plan, tests and essays open with it.', instantPlans ? 'Choose AI plan' : 'Request AI plan', { request: 'ai', paidFeature: 'plans', at: build }));
  if (plan === 'free' && undergradFreeExhausted(chat, profile)) return buy();
  if (!has(programs)) {
    // Only grade and interests are needed. The list request makes the advisor ask.
    if (!grade) return step('intake', 'Tell me your grade', 'Your school list starts with it.', 'Answer', { message: LIST_REQUEST, at: 1 });
    if (!undergradInterestCluster(profile).length) return step('intake', 'What do you like studying?', 'Your school list is matched to it.', 'Answer', { message: LIST_REQUEST, at: 1 });
    return step('list', early ? 'See schools to explore' : 'Get your school list', 'They are matched to you.', 'Show schools', { message: LIST_REQUEST, at: early ? 2 : 3 });
  }
  if (!has(chosenSchools) && !(early && plan !== 'free')) return step('choose', early ? 'Save schools you like' : 'Choose your schools', 'Your plan is built around them.', 'Choose', { tab: 'schools', at: early ? 2 : 3 });
  if (plan === 'free') return buy();

  const [task] = openTasks(undergrad);
  const taskStep = () => step('task', task.title, 'Your next open task.', 'Open my plan', { tab: 'ugRoadmap', ref: task.id, at: grade === 12 ? 5 : early ? 3 : 2 });
  // Grades 9 and 10 have no essays, applications or interview.
  if (early) {
    if (task) return taskStep();
    if (!has(chosenSchools)) return step('choose', 'Save schools you like', 'Your plan is built around them.', 'Choose', { tab: 'schools', at: 2 });
    return null;
  }

  const invited = interviewDue(chosenSchools, planner, { interviews, chat });
  if (invited) return step('interview', `Practise your interview for ${invited}`, 'They invited you.', 'Practise', { tab: 'documents', doc: 'interview', school: invited, at: 5 });
  for (const [school, review] of Object.entries(essayReviews || {})) {
    if (isSent(planner, school)) continue;
    const notes = essayNotes(review, school === (essaySchool || '') && essayText ? essayText : essays?.[school]?.text);
    const open = notes.find(note => !note.done);
    if (open) return step('notes', `Fix note ${open.index + 1} of ${notes.length}`, 'Your essay feedback is waiting.', 'Open note', { school, note: open.index, at: 4 });
  }
  const written = Object.values(essays || {}).some(essay => has(essay?.text)) || has(essayText);
  const sent = chosenSchools.every(school => isSent(planner, school));
  // In grade 11 the personal statement starts in the summer.
  const essayTime = grade === 12 || (grade === 11 && [5, 6, 7].includes(new Date(now).getMonth()));
  if (essayTime && !written && !sent) return step('essays', 'Start your first essay', 'Begin with the school you like most.', 'Open essays', { tab: 'documents', doc: 'editor', at: 4 });
  const due = task && (!task.deadline || Date.parse(task.deadline) <= now + SOON);
  if (!sent && (grade === 12 ? due : task)) return taskStep();
  // Sending and interviews belong to grade 12.
  if (grade !== 12) return null;

  const rows = chosenSchools.map(school => schoolProgress(school, { planner, essays, essayText, essaySchool, essayReviews, profile, undergrad, chat }, now));
  const lacks = id => rows.find(row => !row.sent && !row.parts.find(part => part.id === id).done);
  const people = lacks('people');
  if (people) return step('recommenders', 'Ask your recommenders', `${people.school} needs them.`, 'Open school', { panel: people.school, school: people.school, at: 5 });
  const send = rows.find(row => !row.sent);
  if (send) return step('send', `Send your application to ${send.school}`, 'Tick it on the school once it is sent.', 'Open school', { panel: send.school, school: send.school, at: 5 });
  const result = outcome(chosenSchools, planner);
  if (result?.offers.length === 1) return step('offer', `Answer ${result.offers[0]}`, 'Check the date you must reply by.', 'Open school', { panel: result.offers[0], school: result.offers[0], at: 5 });
  if (result?.offers.length) return step('offer', 'Compare your offers', 'Check the date you must reply by.', 'Compare', { message: 'Compare my offers.', at: 5 });
  if (result) {
    // The built-in list covers one country, so no other is offered here.
    const spare = programs.some(program => !chosenSchools.includes(program?.name));
    return step('again', 'Choose more schools', 'These schools said no. Others may fit you better.', 'Choose', { ...(spare ? { change: true } : { message: LIST_REQUEST }), at: 5 });
  }
  // A school practice round leaves no score, so asking for one counts.
  const practised = has(interviews) || (chat || []).some(message => message?.role === 'user' && /mock interview/i.test(message.text || ''));
  if (!practised && !chosenSchools.some(school => replyOf(planner, school))) return step('interview', 'Practise your interview', 'Say your story out loud before it counts.', 'Practise', { tab: 'documents', doc: 'interview', school: chosenSchools[0], at: 5 });
  return step('waiting', 'Sent. Tell me when a school replies.', 'Nothing else is due now.', 'A school replied', { message: 'A school replied.', at: 5 });
}
