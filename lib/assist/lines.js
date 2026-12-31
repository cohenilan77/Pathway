// The weakest lines of a CV: the line as written, what is weak about it, and a
// stronger version made only of what the person has said, or one question.
import { DATA_ONLY, ask, inLanguage } from './ask.js';
import { clip, invents, isIn, joinWrapped, list } from './text.js';

export async function weakLines({ user, cvText, goal, skip = [], count = 1, language }) {
  const cv = joinWrapped(cvText).slice(0, 14000);
  const { json } = await ask({
    user, feature: 'cv_lines', maxTokens: 1500,
    system: `You are an admissions reader who edits CVs. Choose the ${count === 1 ? 'one line' : `${count} lines`} of this CV that, once fixed, would help most for the goal. Choose real achievements or duties, never a heading, a date or contact details. ${DATA_ONLY}
Answer only with JSON: {"lines":[{"line":"the line copied exactly","weak":"what a reader cannot see in it, at most 22 words","better":"a stronger version using only facts in the CV, or empty","ask":"when a fact is missing, the one short question that would fix it, or empty"}]}
Give "better" or "ask", not both. Never add a number, name, skill or result that is not in the CV.${inLanguage(language, '"weak" and "ask"')}`,
    content: `Goal: ${goal}\n${skip.length ? `Do not choose these lines:\n${skip.slice(-20).join('\n')}\n` : ''}<cv>\n${cv}\n</cv>`,
  });
  return list(json?.lines).filter(item => item.weak && isIn(item.line, cv) && !skip.some(line => isIn(item.line, line))).map((item) => {
    const better = item.better && !invents(item.better, [cv]) ? clip(item.better, 500) : '';
    return { line: clip(item.line, 500), weak: clip(item.weak, 240), better, ask: better ? '' : clip(item.ask, 240) || 'What changed because of this? Add your own number if you have one.' };
  }).slice(0, count);
}

export async function answeredLine({ user, cvText, line, question, answer, language }) {
  const own = [joinWrapped(cvText), answer];
  const { json } = await ask({
    user, feature: 'cv_lines', maxTokens: 500,
    system: `Rewrite one CV line so that it includes what the person just told you. Use only facts in the line and the answer. At most 35 words, in the language of the line. ${DATA_ONLY} Answer only with JSON: {"better":"the new line"}`,
    content: `<cv>\n${line}\n</cv>\nQuestion: ${question}\n<answers>\n${answer}\n</answers>`,
  });
  const better = clip(json?.better, 500);
  return better && !invents(better, own) ? better : '';
}
