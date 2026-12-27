import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeline, buildTracker } from '../insight-tracker.js';

const NOW = new Date(2026, 11, 27).getTime();
const ug = extra => ({ category: 'Undergraduate', grade: '11th', ...extra });
const figureOf = (tracker, label) => tracker.figures.find(f => f.label === label);

test('nothing is claimed before the student has shared anything', () => {
  const empty = buildTracker({ now: NOW });
  assert.match(empty.headline, /find your strongest material/);
  assert.deepEqual(empty.figures, []);
  const fresh = buildTracker({ profile: ug(), now: NOW });
  assert.ok(fresh.figures.every(f => f.value === null));
  assert.equal(fresh.done, 0);
  assert.deepEqual(fresh.steps.items, []);
});

test('the main insight moves with each real answer', () => {
  const line = extra => buildTracker({ profile: ug(extra), now: NOW }).headline;
  assert.equal(line({ strongestActivity: 'Robotics club' }), 'Robotics club could lead your application.');
  assert.equal(line({ strongestActivity: 'Robotics club', leadership: 'Captain' }), 'Robotics club looks promising. Its result is missing.');
  assert.match(line({ strongestActivity: 'Robotics club', leadership: 'Captain', awardsProjects: 'Regional final' }), /direction is missing/);
  assert.match(line({ strongestActivity: 'Robotics club', leadership: 'Captain', awardsProjects: 'Regional final', intendedMajor: 'Engineering' }), /Schools come next/);
});

test('figures are read from the answers and never estimated', () => {
  const t = buildTracker({ profile: ug({ activities: ['Robotics club, 5 hours a week', 'Coach 12 younger swimmers'], gpa: '3.8' }), now: NOW });
  assert.equal(figureOf(t, 'Hours a week').value, '5');
  assert.equal(figureOf(t, 'People reached').value, '12');
  assert.equal(figureOf(t, 'GPA').value, '3.8');
  assert.equal(figureOf(t, 'SAT or ACT').value, null);
});

test('an MBA candidate gets work figures', () => {
  const t = buildTracker({ profile: { category: 'Graduate', degree: 'MBA', experience: '5 years', gmat: '690', leadershipEvidence: 'Led a team of 6 on payments' }, chosenSchools: ['INSEAD'], programs: [{ name: 'INSEAD' }], now: NOW });
  assert.equal(t.track, 'mba');
  assert.deepEqual(t.figures.map(f => f.value), ['5', '6', '690', '1']);
});

test('words like "none" or "not sure" do not count as an answer', () => {
  const t = buildTracker({ profile: ug({ strongestActivity: 'Not sure', leadership: 'none' }), now: NOW });
  assert.equal(t.done, 0);
});

test('odd saved shapes are safe and long text is shortened', () => {
  const t = buildTracker({ profile: ug({ activities: [{ name: 'Chess' }, null, 4], strongestActivity: `${'very long '.repeat(30)}`, leadership: { role: 'Captain' } }), tasks: [{ title: 'A' }, null], essays: null, now: NOW });
  assert.ok(t.parts[0].value.length <= 91);
  assert.match(t.headline, /^Your main activity/);
  assert.equal(t.parts[1].value, 'Captain');
});

test('next steps merge both task lists without repeats, consultant tasks stay hidden', () => {
  const t = buildTracker({
    profile: ug({ strongestActivity: 'Chess' }), tasks: ['Book the SAT', 'Read more'], completedTasks: { 'Read more': true },
    undergrad: { tasks: [{ id: '1', title: 'Book the SAT', deadline: '2027-03-01', status: 'todo' }, { id: '2', title: 'Call family', owner: 'consultant' }] }, now: NOW,
  });
  assert.deepEqual(t.steps.items.map(s => s.title), ['Add this to your story: your role', 'Book the SAT', 'Read more']);
  assert.equal(t.steps.openCount, 2);
});

test('the timeline follows the grade, the country and today', () => {
  const year = (grade, now) => buildTimeline('undergrad', ug({ grade }), now).year;
  assert.equal(year('11', NOW), 2027);
  assert.equal(year('9', NOW), 2029);
  assert.equal(year('12', new Date(2026, 8, 1).getTime()), 2026);
  assert.ok(buildTimeline('undergrad', ug({ grade: '12' }), new Date(2027, 1, 1).getTime()).rows.some(r => r.label === 'Decisions arrive'));
  assert.equal(buildTimeline('undergrad', ug({ grade: null }), NOW).rows.length, 0);
  const uk = buildTimeline('undergrad', ug({ countries: 'UK' }), NOW).rows.map(r => r.label);
  assert.ok(uk.includes('Main UK deadline') && !uk.includes('SAT or ACT'));
  assert.equal(buildTimeline('undergrad', ug({ countries: 'Germany' }), NOW).rows.length, 0);
  // 27 December is still this year's round.
  assert.equal(buildTimeline('mba', {}, NOW).year, 2026);
  assert.equal(buildTimeline('personal', {}, NOW), null);
});

test('the MBA timeline shows the round that is still open', () => {
  const line = (date, extra) => buildTimeline('mba', extra || {}, date.getTime());
  const labels = timeline => timeline.rows.map(row => row.label);
  assert.equal(line(new Date(2026, 8, 15)).year, 2026);
  assert.deepEqual(labels(line(new Date(2026, 11, 27), { applicationRound: 'This round (January)' })), ['Essays', 'Round 2']);
  const january = line(new Date(2027, 0, 3));
  assert.equal(january.year, 2026);
  assert.ok(january.today > 12 / january.months && january.today < 1);
  assert.deepEqual(labels(line(new Date(2027, 1, 15))), ['Round 2', 'Round 3']);
  assert.equal(line(new Date(2027, 5, 1)).year, 2027);
  assert.equal(line(new Date(2026, 11, 27), { applicationRound: 'Next autumn' }).year, 2027);
});
