// Turns EssayAgent.review()'s reply into what AI Insights shows, or null when
// there is nothing readable in it.
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const list = (value) => (Array.isArray(value) ? value : value ? [value] : []);
const score = (value) => {
  const number = parseFloat(value);
  return Number.isFinite(number) && number >= 0 && number <= 10 ? number : null;
};

export function parseEssayReview(raw) {
  const source = String(raw || '');
  let parsed;
  try { parsed = JSON.parse(source.slice(source.indexOf('{'), source.lastIndexOf('}') + 1)); } catch { return null; }
  const review = {
    scores: Object.fromEntries(['structure', 'storytelling', 'authenticity', 'promptFit']
      .map((key) => [key, score(parsed?.scores?.[key])]).filter(([, value]) => value !== null)),
    overallScore: score(parsed?.overallScore),
    strengths: list(parsed?.strengths).map(text).filter(Boolean),
    weaknesses: list(parsed?.weaknesses).map(text).filter(Boolean),
    specificFeedback: list(parsed?.specificFeedback).map((item) => (typeof item === 'string'
      ? { line: '', issue: item.trim(), suggestion: '' }
      : {
        line: text(item?.line), issue: text(item?.issue), suggestion: text(item?.suggestion),
        // Why an admissions reader would care, when the reviewer says.
        ...(text(item?.why) ? { why: text(item.why) } : {}),
        // New text for the passage, only when the reviewer gave some.
        ...(text(item?.replacement) && text(item?.replacement) !== text(item?.line) ? { replacement: text(item.replacement) } : {}),
      }))
      .filter((item) => item.issue || item.suggestion),
    verdict: text(parsed?.verdict),
  };
  return Object.keys(review.scores).length || review.verdict || review.specificFeedback.length ? review : null;
}
