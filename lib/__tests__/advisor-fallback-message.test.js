import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { buildAdvisorFallbackMessage, isCvSubmissionMessage } from '../advisor-fallback-message.js';

test('no failure message claims that something was saved or done', () => {
  for (const errorName of ['AbortError', 'Error']) {
    for (const flags of [{}, { isCvSubmission: true }, { isSchoolListPhase: true }, { requestedProgramList: true }]) {
      const message = buildAdvisorFallbackMessage({ errorName, ...flags });
      assert.doesNotMatch(message, /\bsaved\b|next step/i);
      assert.match(message, /again/i);
    }
  }
});

test('a message written for the candidate, such as a plan limit, is shown as is', () => {
  assert.equal(buildAdvisorFallbackMessage({ userMessage: 'Please sign in to continue.' }), 'Please sign in to continue.');
});

test('detects hidden CV submission messages used by the chat UI', () => {
  assert.equal(isCvSubmissionMessage('Here is my CV/resume text: Tal'), true);
  assert.equal(isCvSubmissionMessage('Tell me about schools'), false);
});

test('App error handling passes the defined school-list timeout phase to fallback messaging', () => {
  const app = fs.readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /isSchoolListPhase: isSchoolListTimeoutPhase/);
  assert.doesNotMatch(app, /\n\s*isSchoolListPhase,\n/);
});

test('a CV gets the long browser wait, not the 90-second chat limit', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8');
  assert.match(source, /const allowsLongWait = isSchoolListTimeoutPhase \|\| isCvSubmission;/);
  assert.match(source, /allowsLongWait \? SCHOOL_LIST_TIMEOUT_MS : ADVISOR_TIMEOUT_MS/);
});
