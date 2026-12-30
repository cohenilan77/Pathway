import test from 'node:test';
import assert from 'node:assert/strict';
import { fixedReply, WHICH_SCHOOL } from '../fixed-turns.js';
import { parseOptions } from '../advisor-turn.js';
import { shortUndergradChat } from '../undergrad/advisor-output.js';
import { nextStep } from '../next-step.js';
import { schoolProgress, sentChange } from '../school-progress.js';
import { withPlanner } from '../planner.js';
import { replyOf } from '../school-reply.js';

const ai = text => ({ role: 'ai', text });
const LBS = 'London Business School';
const SAID = 'University of Oxford Saïd';
const kinds = [{ category: 'Graduate', degree: 'MBA' }, { category: 'Graduate', degree: 'LLM' }, { category: 'Postgraduate / Doctoral', degree: 'PhD' }, { category: 'Undergraduate', grade: '12', interests: ['engineering'] }];
const base = (profile, planner = { [`sent:${LBS}`]: '2026-12-01', [`sent:${SAID}`]: '2026-12-02' }) => ({
  profile, planner, plan: 'ai', chosenSchools: [LBS, SAID], programs: [{ name: LBS }, { name: SAID }], scores: { overall: 70 },
  cvText: 'cv', narrativeText: 'story', essays: { [LBS]: { text: 'x' }, [SAID]: { text: 'x' } }, chat: [],
});
const say = (state, asked, text) => fixedReply(text, asked ? [ai(asked)] : [], state);

for (const profile of kinds) {
  test(`${profile.degree || profile.category}: the reply is saved for the school that sent it`, () => {
    const state = base(profile);
    const which = say(state, '', 'A school replied.').reply;
    assert.deepEqual(parseOptions(which), { mainText: WHICH_SCHOOL, options: [LBS, SAID] });
    const what = say(state, which, SAID).reply;
    assert.match(what, /^What did University of Oxford Saïd say\? →/);
    const said = say(state, what, 'Interview');
    const planner = withPlanner(state.planner, said.planner);
    assert.equal(replyOf(planner, SAID), 'interview');
    assert.equal(replyOf(planner, LBS), '');
    assert.deepEqual(parseOptions(said.reply).options, [`I’d like to do my mock interview for ${SAID}`]);
    assert.equal(shortUndergradChat(said.reply), said.reply);
    const step = nextStep({ ...state, planner });
    assert.equal(step.title, `Practise your interview for ${SAID}`);
    assert.equal(step.school, SAID);
    // Practised: back to waiting for the rest.
    const after = nextStep({ ...state, planner, chat: [{ role: 'user', text: `I'd like to do my mock interview for ${SAID}.` }] });
    assert.equal(after.id, 'waiting');
  });

  test(`${profile.degree || profile.category}: final answers lead somewhere`, () => {
    const at = replies => nextStep({ ...base(profile), planner: { ...base(profile).planner, ...replies } });
    assert.equal(at({ [`reply:${LBS}`]: 'offer', [`reply:${SAID}`]: 'rejected' }).title, `Answer ${LBS}`);
    assert.equal(at({ [`reply:${LBS}`]: 'offer', [`reply:${SAID}`]: 'offer' }).title, 'Compare your offers');
    assert.equal(at({ [`reply:${LBS}`]: 'rejected', [`reply:${SAID}`]: 'rejected' }).title, 'Choose more schools');
    assert.equal(at({ [`reply:${LBS}`]: 'rejected', [`reply:${SAID}`]: 'waitlist' }).id, 'waiting');
  });
}

test('one open school is not asked about by name first, and a later answer replaces the earlier', () => {
  const state = base(kinds[0], { [`sent:${LBS}`]: '2026-12-01', [`sent:${SAID}`]: '2026-12-02', [`reply:${SAID}`]: 'rejected', [`reply:${LBS}`]: 'interview' });
  const what = say(state, '', 'A school replied').reply;
  assert.match(what, /^What did London Business School say\?/);
  assert.equal(replyOf(withPlanner(state.planner, say(state, what, 'Offer').planner), LBS), 'offer');
});

test('part of a name is enough when only one school has it', () => {
  const state = base(kinds[0]);
  assert.match(say(state, `${WHICH_SCHOOL} → a | b`, 'oxford').reply, /Saïd say\?/);
  assert.equal(say(state, `${WHICH_SCHOOL} → a | b`, 'Harvard'), null);
});

test('an answer marks the application as sent, and unticking sent removes the answer', () => {
  const state = base(kinds[0], {});
  const said = say(state, `What did ${LBS} say? → Interview | Offer | Waitlist | Rejected`, 'Waitlist');
  const planner = withPlanner({}, said.planner);
  assert.ok(planner[`sent:${LBS}`]);
  assert.equal(schoolProgress(LBS, { planner }).reply, 'waitlist');
  assert.deepEqual(withPlanner(planner, sentChange(LBS, false)), {});
});

test('after every school said no there is always a way on', () => {
  for (const profile of kinds) {
    const planner = { ...base(profile).planner, [`reply:${LBS}`]: 'rejected', [`reply:${SAID}`]: 'rejected' };
    const none = nextStep({ ...base(profile), planner });
    if (profile.category === 'Undergraduate') assert.match(none.message, /list of schools/);
    else assert.equal(none.ask, 'Which country should I search next?');
    assert.equal(nextStep({ ...base(profile), planner, programs: [{ name: LBS }, { name: SAID }, { name: 'Cambridge Judge' }] }).change, true);
  }
});

test('offers are compared by name', () => {
  const state = base(kinds[0], { [`reply:${LBS}`]: 'offer', [`reply:${SAID}`]: 'offer' });
  assert.match(say(state, '', 'Compare my offers.').reply, /^Put these side by side: London Business School, University of Oxford Saïd\./);
});

test('naming a country leads to a search there', () => {
  for (const profile of kinds.filter(kind => kind.category !== 'Undergraduate')) {
    const programs = [LBS, SAID].map(name => ({ name, location: 'London, United Kingdom' }));
    const state = { ...base({ ...profile, targetCountries: 'UK' }), programs, planner: { ...base(profile).planner, [`reply:${LBS}`]: 'rejected', [`reply:${SAID}`]: 'rejected' } };
    const { ask } = nextStep(state);
    assert.match(say(state, ask, 'UK').reply, /on your list already/);
    const said = say(state, ask, 'Canada');
    const step = nextStep({ ...state, profile: said.statePatch.profile });
    assert.equal(step.title, 'Search for schools in Canada');
    assert.equal(step.message, 'Regenerate my school list with schools in Canada only.');
  }
});
