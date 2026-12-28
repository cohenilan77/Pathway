import test from 'node:test';
import assert from 'node:assert/strict';
import { asksStoryChange, isStoryMessage, short, storyFromText, storyReadyMessage, storyView } from '../story-card.js';
import { nextStep } from '../next-step.js';
import { NarrativeCoachAgent } from '../agents/NarrativeCoachAgent.js';

const strategy = {
  memoryTag: 'The payments lead who wants to fix access', admissionsProposition: 'You built payment products. An MBA turns that into strategy.',
  transition: { from: 'Product manager', type: 'adjacent', archetype: 'Function shift' }, goals: { shortTerm: 'Consultant', longTerm: 'Lead a bank' },
  educationLogic: { whyDegree: 'Strategy training.', whyNow: 'You have reached the ceiling.' },
  proofInventory: ['a', 'b', 'c', 'd'].map(title => ({ title, evidence: `${title} happened` })),
  riskRegister: [{ risk: 'No test score', mitigation: 'Book it' }],
};
const DRAFT = `## NARRATIVE & STRATEGY DRAFT

### Admissions Proposition
A payments leader who opened access in four countries and now needs the tools to do it at market scale. The evidence is strong.

### Goals
- **Short-term goal:** Strategy consultant
- **Long-term goal:** Lead a financial inclusion company

### Proof Inventory
1. **Leadership:** Led a team of 8
2. **Impact:** Grew revenue 30%

### Risk Register
| Risk | Mitigation |
|------|------------|
| Generic goal | Name two client problems |

### Alternatives Rejected
- **Stay in product:** does not justify the degree

Does this feel true? What is missing or wrong?`;

test('a saved strategy becomes a short card, with the rest set aside', () => {
  const view = storyView(strategy);
  assert.deepEqual(view.path.map(item => item.label), ['Today', 'Next', 'Later']);
  assert.equal(view.proof.length, 3);
  assert.equal(view.moreProof.length, 1);
  assert.deepEqual(view.risks[0], { title: 'No test score', detail: 'Book it' });
  assert.equal(storyView(null), null);
  assert.equal(storyView({}), null);
});

test('a draft written out as text is read into the same card', () => {
  const view = storyFromText(DRAFT);
  assert.match(view.pitch, /^A payments leader/);
  assert.deepEqual(view.path.map(item => item.text), ['Strategy consultant', 'Lead a financial inclusion company']);
  assert.deepEqual(view.proof[0], { title: 'Leadership', detail: 'Led a team of 8' });
  assert.deepEqual(view.risks, [{ title: 'Generic goal', detail: 'Name two client problems' }]);
  assert.equal(view.others.length, 1);
  assert.doesNotMatch(JSON.stringify({ ...view, full: '' }), /##|\*\*|Does this feel true/);
});

test('ordinary messages are left as they are', () => {
  assert.equal(storyFromText('What moment convinced you this is the right path?'), null);
  assert.equal(storyFromText(`### Week 1\n${'Study. '.repeat(40)}\n### Week 2\nMore.\n### Week 3\nMore.`), null);
});

test('text is cut at a sentence or a word, never inside one', () => {
  assert.equal(short('One two three. Four five six seven.', 20), 'One two three.');
  assert.equal(short('Onetwothree fourfive sixseven', 18), 'Onetwothree…');
});

test('an unconfirmed story is the next step until it is confirmed', () => {
  const saved = { plan: 'ai', profile: { category: 'Graduate', degree: 'MBA' }, scores: { a: 1 }, programs: [{}], chosenSchools: ['A'], cvText: 'cv' };
  assert.equal(nextStep({ ...saved, strategy }).id, 'storyCheck');
  assert.equal(nextStep({ ...saved, chat: [{ role: 'ai', text: DRAFT }] }).id, 'storyCheck');
  assert.notEqual(nextStep({ ...saved, narrativeText: 'x', strategy: { ...strategy, confirmationStatus: 'confirmed' } }).id, 'storyCheck');
});

function coach(replies) {
  const agent = new NarrativeCoachAgent();
  const calls = [];
  agent.execute = async (_, options) => { calls.push(options.toolChoice?.name || 'free'); const content = replies.shift(); return { text: typeof content === 'string' ? content : '', toolUses: typeof content === 'string' ? [] : [content], stopReason: typeof content === 'string' ? 'end_turn' : 'tool_use', raw: { content: [] } }; };
  return { agent, calls };
}
const saveUse = { type: 'tool_use', id: 's', name: 'save_strategy_draft', input: { strategy } };

test('saving the story ends the turn with the card, with no second reply to wait for', async () => {
  const { agent, calls } = coach([saveUse]);
  const turn = await agent.handle('c', 'Start', { candidateState: {} });
  assert.ok(isStoryMessage(turn.message));
  assert.equal(turn.statePatch.strategy.memoryTag, strategy.memoryTag);
  assert.deepEqual(calls, ['free']);
});

test('a story written out as text is saved as a card, and kept readable if that fails', async () => {
  const saved = coach([DRAFT, saveUse]);
  assert.ok(isStoryMessage((await saved.agent.handle('c', 'Start', { candidateState: {} })).message));
  assert.deepEqual(saved.calls, ['free', 'save_strategy_draft']);
  const kept = coach([DRAFT, 'no']);
  assert.ok(storyFromText((await kept.agent.handle('c', 'Start', { candidateState: {} })).message));
});

test('the confirm button confirms a complete story without asking the AI again', async () => {
  const { agent, calls } = coach([]);
  const turn = await agent.handle('c', 'This feels true. I confirm this story.', { candidateState: { strategy: { ...strategy, version: 1 } }, confirm: true });
  assert.equal(turn.statePatch.strategy.confirmationStatus, 'confirmed');
  assert.equal(turn.statePatch.narrativeText, strategy.admissionsProposition);
  assert.deepEqual(calls, []);
});

test('each new version is told apart, and a change is recognised', () => {
  assert.notEqual(storyReadyMessage(2), storyReadyMessage(3));
  assert.ok(isStoryMessage(storyReadyMessage(3)));
  assert.ok(asksStoryChange('Change this in my story: the goal'));
  assert.ok(!asksStoryChange('Tell me more'));
});

test('the story is asked for in the language the student chose', async () => {
  for (const [language, pattern] of [['Spanish', /every strategy field in Spanish/], ['English', /^$/], [undefined, /^$/]]) {
    const { agent } = coach([saveUse]);
    const run = agent.execute;
    let note;
    agent.execute = (messages, options) => { note = options.systemNote; return run(messages, options); };
    await agent.handle('c', 'Start', { candidateState: {}, language });
    assert.match(note, pattern);
  }
});
