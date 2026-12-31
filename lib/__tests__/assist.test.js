import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlToText, openJobs, readJobKey, readJobUrl } from '../assist/boards.js';
import { borrows, invents, isIn, joinWrapped, unearned } from '../assist/text.js';
import { aboutSchool, checkedFacts, dateIn, isOfficial } from '../assist/facts.js';
import { readJobs } from '../assist/web-jobs.js';
import { getPlan, planFeatures } from '../plan-catalog.js';
import { goalState } from '../goal.js';
import { PLACE_QUESTION, ROLES_START, WANT_QUESTION, careerNext, linkedInSearch, startsWork } from '../career-path.js';
import { careerReply } from '../candidate-facts.js';

const answer = (status, body) => ({ ok: status < 400, status, json: async () => body });

test('only addresses on the known job boards are read', () => {
  assert.deepEqual(readJobUrl('https://job-boards.greenhouse.io/acme/jobs/123?gh_src=x'), { board: 'greenhouse', site: 'acme', id: '123' });
  assert.equal(readJobUrl('https://jobs.ashbyhq.com/Acme-Co/c78f8e4c-3247-49bf-9eca-45e142dcbb18').id, 'c78f8e4c-3247-49bf-9eca-45e142dcbb18');
  for (const bad of ['http://jobs.lever.co/acme', 'https://jobs.lever.co.example.com/acme', 'https://example.com/acme/jobs/1', 'nonsense', 'https://jobs.lever.co/..%2Fx/1']) assert.equal(readJobUrl(bad), null, bad);
  for (const bad of ['greenhouse:..:1', 'other:acme:1', 'lever:a/b:1', 'ashby:acme:../x', '']) assert.equal(readJobKey(bad), null, bad);
});

test('a closed job is never shown, and a board page leads to its matching jobs', async () => {
  const asked = [];
  const get = async (url) => {
    asked.push(url);
    if (url.endsWith('/acme/jobs/1')) return answer(200, { id: 1, title: 'Sales Director', absolute_url: 'https://job-boards.greenhouse.io/acme/jobs/1', location: { name: 'London' }, content: '&lt;p&gt;You need Spanish &amp;amp; patience.&lt;/p&gt;', first_published: '2026-12-01T00:00:00Z' });
    if (url.endsWith('/acme/jobs/2')) return answer(404, {});
    if (url.endsWith('/broken/jobs/9')) throw new Error('down');
    if (url.endsWith('/boardco/jobs')) return answer(200, { jobs: [{ id: 5, title: 'Sales Director, EMEA' }, { id: 6, title: 'Director of Engineering' }] });
    if (url.endsWith('/boardco/jobs/5')) return answer(200, { id: 5, title: 'Sales Director, EMEA', absolute_url: 'https://job-boards.greenhouse.io/boardco/jobs/5', location: { name: 'Remote' }, content: 'x' });
    return answer(500, {});
  };
  const open = await openJobs(['https://job-boards.greenhouse.io/acme/jobs/1', 'https://boards.greenhouse.io/acme/jobs/1', 'https://job-boards.greenhouse.io/acme/jobs/2', 'https://boards.greenhouse.io/broken/jobs/9', 'https://boards.greenhouse.io/boardco'], { role: 'Sales Director', get });
  assert.deepEqual(open.map(job => job.key).sort(), ['greenhouse:acme:1', 'greenhouse:boardco:5']);
  assert.equal(open.find(job => job.key.endsWith(':1')).text, 'You need Spanish & patience.');
  assert.ok(!asked.some(url => url.endsWith('/6')), 'an engineering job is not a sales job');
  assert.deepEqual(await openJobs(['https://job-boards.greenhouse.io/acme/jobs/1'], { skip: ['greenhouse:acme:1'], get }), []);
});

test('html is read as text', () => assert.equal(htmlToText('<ul><li>One</li><li>Two &#39;x&#39;</li></ul>'), "One\nTwo 'x'"));

test('a quote must stand in the source and never be cut inside a word', () => {
  assert.ok(isIn('“Led a team of 8”', '• Led a  team\nof 8 people'));
  assert.ok(!isIn('Led a team of 80', 'Led a team of 8'));
  assert.ok(!isIn('ed a team', 'Led a team of 8'));
});

test('lines wrapped by a PDF are joined, separate ones are not', () => {
  assert.equal(joinWrapped('• Increased revenue by leading a\nteam of 8 across\nEurope\n• Promoted in 2021\nEDUCATION'), '• Increased revenue by leading a team of 8 across\nEurope\n• Promoted in 2021\nEDUCATION');
  assert.equal(joinWrapped('Managed budgets for\nNorthwind Payments'), 'Managed budgets for Northwind Payments');
});

test('a rewrite may not add a number, a name or a skill from the ad', () => {
  const cv = ['Led a team of 8 at Northwind'];
  assert.ok(invents('Led a team of 8 and grew sales 40%', cv));
  assert.ok(invents('Led a team of 8 at Google', cv, ['We are Northwind']));
  assert.ok(!invents('I led a team of 8 and would like to join Acme', cv, ['Acme is hiring']));
  assert.ok(borrows('Led a team of 8 in forecasting', cv, 'You are good at forecasting'));
  assert.ok(!borrows('Led a team of 8 people', cv, 'You lead teams'));
});

test('a school fact needs an official page about that school with those words on it', () => {
  assert.ok(isOfficial('https://www.london.edu/x') && isOfficial('https://www.ox.ac.uk/a') && isOfficial('https://ethz.ch/en'));
  assert.ok(!isOfficial('https://london.edu.example.com') && !isOfficial('https://mbacrystalball.com') && !isOfficial('http://www.london.edu'));
  assert.ok(!aboutSchool('Tuck MBA', { url: 'https://www.london.edu', title: 'LBS', text: 'London' }));
  const page = { url: 'https://www.tuck.dartmouth.edu/apply', title: 'Tuck', text: 'Round 1: January 5, 2027. Why Tuck? (300 words). Application fee $250.' };
  const other = { url: 'https://blog.example.com', title: 'Tuck', text: 'Round 2: March 1, 2027' };
  const facts = checkedFacts({
    deadlines: [{ label: 'Round 1', date: '2027-01-05', quote: 'Round 1: January 5, 2027' }, { label: 'Round 2', date: '2027-03-01', quote: 'Round 2: March 1, 2027' }, { label: 'Wrong', date: '2027-01-01', quote: 'Round 1: January 5, 2027' }],
    essays: [{ quote: 'Why Tuck?', words: '300 words' }, { quote: 'Why now?', words: '' }], tests: [{ quote: 'GMAT needed' }], fee: [{ quote: 'Application fee $250' }],
  }, [page, other], 'Tuck MBA');
  assert.deepEqual(facts.deadlines.map(item => [item.date, item.sure]), [['2027-01-05', true]]);
  assert.deepEqual(facts.essays.map(item => [item.text, item.words]), [['Why Tuck?', '300 words']]);
  assert.equal(facts.tests.length, 0);
  assert.equal(facts.fee[0].url, page.url);
});

test('a date is only as sure as its words', () => {
  assert.deepEqual(dateIn('2027-09-09', '9 September'), { date: '2027-09-09', year: false });
  assert.deepEqual(dateIn('2027-01-05', 'January 5, 2026'), { date: '2026-01-05', year: true });
  assert.deepEqual(dateIn('2026-09-10', 'MBA Class of 2029 Round 1: September 10'), { date: '2026-09-10', year: false });
  assert.deepEqual(dateIn('2026-09-10', 'For Fall 2027 entry, September 10, 2026'), { date: '2026-09-10', year: true });
  assert.deepEqual(dateIn('2027-01-05', '2027-01-05'), { date: '2027-01-05', year: true });
  assert.equal(dateIn('2027-13-40', 'x'), null);
});

test('the career path asks one thing at a time and ends in an application', () => {
  let profile = { category: 'Personal Development' };
  assert.equal(careerNext({ profile }).ask, WANT_QUESTION);
  const want = careerReply(WANT_QUESTION, 'A step up', profile);
  assert.equal(want.reply, PLACE_QUESTION);
  profile = { ...profile, ...want.patch };
  const place = careerReply(PLACE_QUESTION, 'Tel Aviv', profile);
  assert.equal(place.reply, ROLES_START);
  assert.deepEqual(startsWork(place.reply), { action: 'roles' });
  assert.deepEqual(startsWork(careerReply('Which job title do you want? Type one.', 'Key Account Manager', profile).reply), { action: 'jobs', role: 'Key Account Manager' });
  profile = { ...profile, ...place.patch };
  const planner = { 'career:roles': { at: 1, items: [{}] } };
  assert.equal(careerNext({ profile, planner }).id, 'jobs');
  planner['career:jobs'] = { at: 2, items: [], links: [{}] };
  assert.deepEqual(careerNext({ profile, planner }).card, ['jobs', 2]);
  planner['career:jobs'] = { at: 2, items: [{}] };
  assert.equal(careerNext({ profile, planner }).id, 'apply');
  planner['job-app:x'] = { at: 3, company: 'Acme' };
  assert.equal(careerNext({ profile, planner }).id, 'send');
  planner['job-app:x'].applied = 4;
  assert.equal(careerNext({ profile, planner }).id, 'jobs');
  assert.equal(careerReply('anything', 'I want to study instead', profile).patch.category, 'Graduate');
  assert.equal(careerNext({ profile: { careerDirection: 'Design' } }).id, 'place');
});

test('the LinkedIn link is a plain search the person opens', () => {
  const url = new URL(linkedInSearch('Head of Sales & Growth', 'UK'));
  assert.equal(url.hostname, 'www.linkedin.com');
  assert.equal(url.searchParams.get('keywords'), 'Head of Sales & Growth');
  assert.equal(url.searchParams.get('location'), 'United Kingdom');
  assert.equal(new URL(linkedInSearch('PM', 'Remote')).searchParams.get('f_WT'), '2');
});

test('a page of another school is not taken for this one', () => {
  const page = (title, text = '') => ({ url: 'https://www.example.edu/apply', title, text });
  assert.ok(!aboutSchool('MIT Sloan MBA', page('Stanford', 'Submit your form')));
  assert.ok(!aboutSchool('Boston University', page('Boston College', 'Apply to Boston College')));
  assert.ok(aboutSchool('Boston University', page('Admissions | Boston University')));
  assert.ok(aboutSchool('MIT Sloan MBA', page('MBA | MIT Sloan')));
  assert.ok(aboutSchool('Stanford GSB', { url: 'https://www.gsb.stanford.edu/x', title: 'Deadlines', text: '' }));
});

test('a word limit is the page’s own, not part of a longer number', () => {
  const pages = [{ url: 'https://www.tuck.dartmouth.edu/a', title: 'Tuck', text: 'Why Tuck? Up to 1500 words.' }];
  assert.equal(checkedFacts({ essays: [{ quote: 'Why Tuck?', words: '500 words' }] }, pages, 'Tuck MBA').essays[0].words, '');
});

test('a note may name the job but not claim what only the ad asks for', () => {
  const ad = 'You speak fluent Spanish and sell to banks.';
  assert.equal(unearned('I speak fluent Spanish. I led a team of 8. I would like to discuss Spanish banks.', ['Led a team of 8'], ad).length, 1);
});

test('a web page counts as an open job only when it reads as one', () => {
  const url = 'https://a.example.com/1';
  const now = Date.parse('2026-12-31');
  const base = `Sales Lead at Acme in Haifa. ${'You will sell to large companies. '.repeat(12)}`;
  const run = (text, extra = {}, at = url) => readJobs({ jobs: [{ url: at, title: 'Sales Lead', company: 'Acme', place: 'Haifa', ...extra }] }, new Map([[url, text]]), now).length;
  assert.equal(run(base), 1);
  assert.equal(run(`${base} This position has been filled.`), 0);
  assert.equal(run(`${base} We are no longer accepting applications.`), 0);
  assert.equal(run(`${base} Apply by 1 October 2026.`, { closes: { date: '2026-10-01', quote: 'Apply by 1 October 2026' } }), 0);
  assert.equal(run(`${base} Posted 3 March 2025.`, { posted: { date: '2025-03-03', quote: 'Posted 3 March 2025' } }), 0);
  assert.equal(run(`${base} Apply by 20 January 2027.`, { closes: { date: '2027-01-20', quote: 'Apply by 20 January 2027' } }), 1);
  assert.equal(run(base, { title: 'Chief Pilot' }), 0);
  assert.equal(run(base, {}, 'https://a.example.com/other'), 0);
});

test('a plan lists only what applies to the person reading it', () => {
  const lines = who => planFeatures(getPlan('ai'), who).join(' ');
  assert.match(lines(), /Open jobs.*|essay feedback/);
  assert.match(lines({ undergrad: true }), /essay feedback/);
  assert.doesNotMatch(lines({ undergrad: true }), /jobs/);
  assert.doesNotMatch(lines({ undergrad: true, early: true }), /jobs|essay/);
});

test('in grade 9 the bar and its list name the same step', () => {
  const saved = { profile: { category: 'Undergraduate', grade: 9, interests: ['Robotics'] }, programs: [{ name: 'MIT' }], plan: 'free' };
  assert.equal(goalState(saved).steps.find(step => step.current).label, 'Choose schools');
  const after = goalState({ ...saved, chosenSchools: ['MIT'] });
  assert.equal(after.steps.find(step => step.current).label, 'Build your profile');
  assert.match(after.now, /step 3 of 3/);
  assert.equal(after.steps.find(step => step.label === 'Choose schools').done, true);
});
