import test from 'node:test';
import assert from 'node:assert/strict';
import { onlyFiller, replyIdeas, shortLabel, withoutEmoji } from '../reply-ideas.js';
import { storyQuestions } from '../story.js';

test('a question that names its answers offers exactly those', () => {
  assert.deepEqual(replyIdeas('Should we focus first on academics, testing, or the project?'), ['Academics', 'Testing', 'Project']);
  assert.deepEqual(replyIdeas('Do you prefer a big city or a small campus?'), ['Big city', 'Small campus']);
});

test('the kind of question decides the answers', () => {
  assert.deepEqual(replyIdeas('What grade are you in?'), ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12']);
  assert.equal(replyIdeas('Which countries would you like to study in?')[0], 'US');
  assert.deepEqual(replyIdeas('When do you want to apply?'), ['This year', 'Next year', 'Not sure yet']);
  assert.equal(replyIdeas('Have you taken the SAT?').length, 3);
  assert.deepEqual(replyIdeas('Would you like me to find schools for you?'), ['Yes, please', 'Not now']);
  assert.deepEqual(replyIdeas('Do you lead anyone at work?'), ['Yes', 'No']);
  assert.ok(replyIdeas('What should we work on next?', { undergrad: true }).includes('My activities'));
  assert.ok(replyIdeas('What should we work on next?').includes('My story'));
});

test('a question that only looks like one of these gets no wrong answers', () => {
  const none = ['What grade did you get in maths?', 'Which school year did you join the club?', 'Where do you live?', 'Where do you go to school?', 'What country are you from?', 'Which country were you born in?', 'When did you start robotics?',
    'Do you do this with a team or on your own?', 'Do you want a big university or a small one?', 'Is there a school in the US or UK you love?', 'Have you heard back, or are you still waiting?',
    'Is there a teacher you could ask for a reference, or a coach?', 'What do you want to study first?', 'What was your first job?', 'Is it ok if we talk about tests or essays?'];
  for (const question of none) assert.deepEqual(replyIdeas(question), [], question);
  assert.deepEqual(replyIdeas('Do you want to work in the US after your degree?'), ['Yes', 'No']);
  assert.deepEqual(replyIdeas('Tests or essays first?'), ['Tests', 'Essays']);
  assert.deepEqual(replyIdeas('Should we work on activities, tests, or schools next?'), ['Activities', 'Tests', 'Schools']);
  assert.equal(replyIdeas('Where would you like to study?')[0], 'US');
});

test('personal questions are left to their own words', () => {
  const personal = ['Why do you want an MBA?', 'What made you start the club?', 'Can you tell me about a time you failed?', 'What do you do outside class?', 'Tell me more.', 'How did your team react?',
    ...storyQuestions({ degree: 'MBA' }), ...storyQuestions({})];
  for (const question of personal) assert.deepEqual(replyIdeas(question), [], question);
});

test('labels are short, plain and without emoji', () => {
  assert.equal(shortLabel('Goodbye 👋'), 'That’s all for now');
  assert.equal(shortLabel('👋 Goodbye'), 'That’s all for now');
  assert.equal(shortLabel('Let\'s work on my essays'), 'Work on my essays');
  assert.equal(shortLabel('MBA'), 'MBA');
  assert.equal(withoutEmoji('See you soon, Maya. 👋'), 'See you soon, Maya.');
  assert.equal(withoutEmoji('A → B | C'), 'A → B | C');
  assert.ok(onlyFiller(['Tell me more', 'Not sure', 'Skip for now']));
  assert.ok(!onlyFiller(['Tell me more', 'My tests']));
});
