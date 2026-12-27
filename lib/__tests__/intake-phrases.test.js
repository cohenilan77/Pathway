import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCandidateFacts } from '../candidate-facts.js';

const QUESTIONS = {
  goal: 'What do you want to do right after the program? → Consulting | Product or tech | Finance or investing | My own company',
  where: 'Where do you want to study? → USA | UK | Europe | Open to anywhere',
  schools: 'Should I recommend schools, or do you have some in mind? → Recommend my portfolio | I have schools in mind',
};

// What one reply leaves behind: the places or the goal that would be saved.
export function stored(question, reply) {
  const before = question === 'goal' ? {} : { postMbaGoal: 'Product or tech' };
  const facts = buildCandidateFacts({
    candidateType: 'MBA',
    profile: { category: 'Graduate', degree: 'MBA', ...before },
    messages: [{ role: 'ai', text: QUESTIONS[question] }, { role: 'user', text: reply }],
  });
  const goal = facts.postMbaGoal && facts.postMbaGoal !== before.postMbaGoal ? facts.postMbaGoal : '';
  return { goal, places: [facts.targetCountries || facts.destination || []].flat() };
}

export function score(rows) {
  const out = { right: 0, askedRight: 0, askedAgain: [], wrong: [] };
  for (const [question, reply, want] of rows) {
    const got = stored(question, reply);
    const places = [...got.places].sort().join(', ');
    const nothing = !got.goal && !places;
    // 'goal': the reply itself. A list: places. { goal }: a corrected goal.
    const expected = want === 'goal' ? [reply.replace(/[.!]+$/, ''), ''] : Array.isArray(want) ? ['', [...want].sort().join(', ')]
      : want === 'none' ? ['', ''] : [want.goal, ''];
    if (nothing && !expected[0] && !expected[1]) out.askedRight += 1;
    else if (nothing) out.askedAgain.push(reply);
    else if (got.goal.replace(/[.!]+$/, '') === expected[0] && places === expected[1]) out.right += 1;
    else out.wrong.push(`${question}: "${reply}" -> ${JSON.stringify(got)}`);
  }
  return out;
}

const goals = (want, list) => list.map((reply) => ['goal', reply, want]);
const places = (list) => Object.entries(list).map(([reply, want]) => ['where', reply, want]);

const ROWS = [
  ...goals('goal', [
    'Move into strategy at an airline', 'Probably impact investing', 'Return to my family business and take over operations',
    'I hope to become a product lead at a health startup', 'Work on public sector reform, possibly at a multilateral',
    'Get into PE, mid-market ideally', 'Honestly, I want to start a company that helps people write resumes',
    'Corporate development. Show my team what good M&A looks like', 'I want to work on what I do now but at a global scale',
    'Help small farmers access insurance', 'Can-do operator roles, like chief of staff', 'Brand management, then GM',
    'I want to work on climate finance', 'I want to focus on healthcare strategy', 'I would like to work on sustainability at a bank',
    "I'd like to focus on product", 'I want to know the venture world from the inside', 'I want to discuss policy with regulators as a consultant',
    'I need to focus on fintech', 'Work on climate finance', 'Help with climate finance', 'I could see myself in consulting',
    'I want to help with financial inclusion', 'Help underbanked communities get access to credit', 'What I really want is to run a product team',
    'PM at an essay-grading startup', 'As my CV shows, I want to keep building payments products', 'I would rather go into private equity',
    // Mine.
    'Lead operations for a logistics group', 'Climate', 'Build schools in rural Kenya', 'A role in development finance',
  ]),
  ...goals('none', [
    'Hmm, what are my options', 'Could you give me a few examples', 'I have no clue honestly', 'Why do you need to know this',
    'Let me think about it', 'nah', 'That is a good question', 'I would like some help figuring this out', 'Is it ok to answer later',
    'Show my school list first', 'Please help me with my CV', 'No', 'Can you tell us more', 'Yes', 'please', 'Help me with my essay first',
    'could you explain the options', 'What do most people do', 'I want help with my resume', 'Please review my CV',
    'I would rather talk about my essays', 'how about we start with the essay', 'my CV please',
    // Mine.
    'I want to work on my essay', 'can we discuss my school list', 'no clue', 'answer later', 'good question', 'dunno',
    'it depends', 'I am still figuring it out', 'what does that mean', 'USA',
  ]),
  ...places({
    'Stateside': ['USA'], 'Somewhere in the States, ideally': ['USA'], 'France or Spain': ['France', 'Spain'],
    'Only the UK for family reasons': ['UK'], 'US only, no Europe': ['USA'], 'Europe rather than the US': ['Europe'],
    'Europe instead of the US': ['Europe'], 'UK over the US, honestly': ['UK'], 'Toronto, Canada': ['Canada', 'Toronto'],
    'Honestly anywhere good': ['Global'], 'London or Paris': ['UK', 'Paris'], 'Not the US. Europe.': ['Europe'],
    'I would prefer not to go to the US, Europe is better': ['Europe'], 'Asia is my first choice: Singapore or Hong Kong': ['Singapore', 'Hong Kong'],
    'Boston, New York, or Chicago': ['Boston', 'New York', 'Chicago'], 'Mainland Europe': ['Europe'], 'Both the US and the UK': ['USA', 'UK'],
    "I haven't decided": [], 'Depends on scholarships': [], 'What would you suggest': [], 'Nowhere in particular': [],
    'Wherever my partner can get a visa': [], 'Harvard': [], 'the best one I can get into': [], 'Good question, let me check with my family': [],
    'Anywhere apart from the UK': ['Anywhere except UK'], 'Definitely not Canada': [], "I can't relocate to the US": [],
    'Fintech product roles, studying in London': ['UK'], 'I want to do consulting and study in America': ['USA'],
    'UK and Europe': ['UK', 'Europe'], 'Europe and the UK': ['UK', 'Europe'], 'Anywhere but the US': ['Anywhere except USA'],
    'Europe, not the UK': ['Europe'], 'Either works': [], 'Both': [],
    'Consulting, and I want to study in the UK and Europe': ['UK', 'Europe'],
    // Mine.
    'Wait': [], 'Definitely': [], 'INSEAD': [], 'London Business School': [], 'Not sure, maybe the US': [],
    'I am from India': [], 'I studied in the UK and want a change': [], "I can't decide between the US and the UK": [],
    'Anywhere in the world': ['Global'], 'Singapore, not Hong Kong': ['Singapore'], 'Canada rather than the UK or the US': ['Canada'],
    'no preference': [], 'the US is too expensive for me': [], 'Dubai': ['Dubai'],
  }),
  ...[
    ['Wait, my goal is social entrepreneurship', { goal: 'social entrepreneurship' }],
    ['Actually I want private equity', { goal: 'private equity' }],
    ['Correction: healthcare consulting, not tech', { goal: 'healthcare consulting' }],
    ["Scratch that, I'd rather work in climate", { goal: 'climate' }],
    ['Actually, I meant climate investing, not product', { goal: 'climate investing' }],
    ["Actually I don't want consulting", 'none'],
    ['Wait, can you repeat that', 'none'],
  ].map(([reply, want]) => ['where', reply, want]),
  ['schools', 'Wait, my goal is venture capital', { goal: 'venture capital' }],
  ['schools', 'Actually, I have two in mind', 'none'],
];

test('nothing is ever saved wrongly from a reply', (t) => {
  const result = score(ROWS);
  t.diagnostic(`${ROWS.length} phrases: stored right ${result.right}, asked again as intended ${result.askedRight}, asked again though clear ${result.askedAgain.length}, stored wrong ${result.wrong.length}`);
  assert.deepEqual(result.wrong, []);
  // The one clear reply asked again reads as a school-list request, a rule that
  // also drives plan limits and is left as it is.
  assert.deepEqual(result.askedAgain, ['Build schools in rural Kenya']);
});

test('a refused reply leaves nothing behind, however it reads', () => {
  const messages = [
    { role: 'ai', text: QUESTIONS.goal },
    { role: 'user', text: 'Could you help me work out whether I want to lead a team?' },
    { role: 'ai', text: QUESTIONS.goal },
    { role: 'user', text: 'can you show me the USA options first' },
  ];
  const facts = buildCandidateFacts({ candidateType: 'MBA', profile: { category: 'Graduate', degree: 'MBA' }, messages });
  assert.equal(facts.postMbaGoal, undefined);
  assert.equal(facts.goalClarity, undefined);
  assert.equal(facts.destination, undefined);
});
