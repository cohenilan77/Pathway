// Grades as written, read onto the usual 4.0 scale only where that is fair.
// The conversions for IB, A-levels, letters and UK classes are this app's own
// judgement, so they are marked as estimates. A mark out of 20, or a
// lower one out of 100, differs too much between countries to convert, and is
// kept as it was written. From 85 of 100 a mark is a good one everywhere.
const LETTERS = { 'A+': 4, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, D: 1 };
const A_LEVEL = { 'A*': 4, A: 3.8, B: 3.3, C: 2.8, D: 2.3, E: 2 };
const round = value => Math.round(value * 100) / 100;
const estimate = (gpa, written) => ({ gpa: round(gpa), gpaScale: 4, gpaEstimated: true, gpaWritten: written });
const kept = (written, scale = null) => ({ gpa: null, gpaScale: scale, gpaEstimated: false, gpaWritten: written });

const fromHundred = value => (value >= 95 ? 3.9 : value >= 90 ? 3.75 : value >= 87 ? 3.55 : 3.4);
function fromNumber(value, scale, written, weighted) {
  if (value < 0) return null;
  if (value >= 85 && value <= 100 && (!scale || scale === 100)) return estimate(fromHundred(value), written);
  if (scale && ![4, 4.3, 4.5, 5, 10].includes(scale)) return kept(written, scale);
  if (value > 10) return kept(written, scale);
  // Above 4 on a 4-point scale means extra points for hard courses.
  if (weighted || (value > 4 && (scale === 4 || (!scale && value <= 5)))) return estimate(Math.min(4, value), written);
  if (scale && value > scale) return kept(written, scale);
  const on = scale || (value <= 4 ? 4 : 10);
  return { gpa: on === 4 ? value : round((value / on) * 4), gpaScale: on, gpaEstimated: false, gpaWritten: written };
}

function aLevels(text) {
  const named = /\ba[- ]?levels?\b/i.test(text);
  const body = text.replace(/\ba[- ]?levels?\b/ig, ' ');
  const found = body.match(/(?:^|[^A-Za-z*])((?:(?:A\*|[A-E])[\s,/]*){3,5})(?![A-Za-z*])/)?.[1];
  const marks = found?.match(/A\*|[A-E]/g);
  if (!marks || !(named || found.includes('*') || found.trim() === text.trim())) return null;
  return marks.reduce((sum, mark) => sum + A_LEVEL[mark], 0) / marks.length;
}

// Words or a number, or null when it says nothing about grades. `inSchool`: a
// school student has no degree class, so their "2.1" is a plain average.
export function readGrades(value, explicitScale, inSchool = false) {
  if (typeof value === 'number') return Number.isFinite(value) ? fromNumber(value, Number.parseFloat(explicitScale) || null, String(value), false) : null;
  const text = String(value ?? '').trim();
  if (!text || text.length > 4000) return null;
  const short = text.length <= 60;
  const written = short ? text : null;
  const ib = text.match(/\b(?:IB|international baccalaureate)\b\D{0,30}?\b(2[4-9]|3\d|4[0-5])\b/i) || text.match(/\b(2[4-9]|3\d|4[0-5])\b(?:\s*\/\s*45)?\D{0,20}\b(?:IB|international baccalaureate)\b/i);
  if (ib) {
    const points = Number(ib[1]);
    return estimate(points >= 38 ? 3.9 : points >= 35 ? 3.7 : points >= 32 ? 3.5 : points >= 28 ? 3.2 : 2.9, written || `IB ${points}`);
  }
  const levels = aLevels(text);
  if (levels != null && short) return estimate(levels, written);
  if (/\bfirst[- ]class\b|^(?:a )?first$/i.test(text)) return estimate(3.8, written || 'First class');
  const classed = mark => (inSchool || /\bGPA\b/i.test(text) ? new RegExp(`\\b2:${mark}\\b`) : new RegExp(`\\b2[:.]${mark}\\b(?!\\d)`)).test(text);
  if (classed(1) || /\bupper second\b/i.test(text)) return estimate(3.5, written || '2:1');
  if (classed(2) || /\blower second\b/i.test(text)) return estimate(3, written || '2:2');
  if (/\bthird[- ]class\b/i.test(text)) return estimate(2.5, written || 'Third class');
  if (/\b(?:with|grade:?) distinction\b|^distinction$/i.test(text)) return estimate(3.8, written || 'Distinction');
  if (/\bwith merit\b|^merit$/i.test(text)) return estimate(3.5, written || 'Merit');
  if (/\b(?:mostly|mainly|straight|all)\s+a(?:['’]?s)?\b/i.test(text)) return estimate(3.8, written || 'Mostly A');
  if (/\ba(?:['’]?s)? and b(?:['’]?s)?\b/i.test(text)) return estimate(3.5, written || 'A and B');
  if (/\b(?:mostly|mainly)\s+b(?:['’]?s)?\b/i.test(text)) return estimate(3, written || 'Mostly B or lower');
  if (!short) return null;
  const letter = text.toUpperCase().match(/^([A-D][+-]?)(?:\s+(?:AVERAGE|GRADES?))?$/)?.[1];
  if (letter && LETTERS[letter]) return estimate(LETTERS[letter], text);
  const number = text.replace(/,(?=\d{1,2}\b)/g, '.').match(/(\d+(?:\.\d+)?)\s*(?:(?:\/|out of)\s*(\d+(?:\.\d+)?))?\s*(%)?/i);
  if (!number) return null;
  const scale = number[2] ? Number(number[2]) : number[3] ? 100 : Number.parseFloat(explicitScale) || null;
  return fromNumber(Number(number[1]), scale, text, /\bweighted\b/i.test(text) && !/\bunweighted\b/i.test(text));
}

// The GPA a text states, as written. When a weighted and an unweighted one are
// both there, the unweighted one is the student's grade. `loose` allows other
// words between "GPA" and the figure, as a file has.
const FILLER = String.raw`(?:(?:is|was|of|score|around|about|approximately|cumulative|overall|current|unweighted|un-weighted|weighted)\b|\((?:out of|on an?)[^)\n]{1,16}\)|[\s:=(),–—-])*`;
const FIGURE = String.raw`(\d{1,3}(?:[.,]\d{1,3})?)(?!\d|[.,]\d)(?:\s*(?:\/|out of)\s*(\d{1,3}(?:\.\d+)?)|\s*(%))?`;
export function gpaIn(text, loose = false) {
  const said = String(text ?? '');
  const pattern = new RegExp(String.raw`(\bun-?weighted\s+|\bweighted\s+)?(?:(?:cumulative|overall|current|high school)\s+)*\bC?GPA\b(${FILLER}${loose ? String.raw`|[^\d\n]{0,25}` : ''})${FIGURE}(?=([^\n]{0,40}))`, 'gi');
  const all = [...said.matchAll(pattern)].map((match) => {
    // "3.7 (unweighted)", but not the start of the next one: "3.7 / Weighted GPA".
    const after = match[6].match(/^\s*\(?\s*(un-?weighted|weighted)\b(?!\s*(?:\w+\s+)?C?GPA)/i)?.[1] || '';
    const label = `${match[1] || ''} ${match[2]} ${after}`;
    const unweighted = /\bun-?weighted\b/i.test(label);
    return { figure: match[3], scale: match[4] || (match[5] ? '100' : ''), unweighted, weighted: !unweighted && /\bweighted\b/i.test(label) };
  });
  const other = said.match(/\bGPA\b[^\n]{0,60}?(\d(?:[.,]\d{1,3})?)(?:\s*\/\s*(\d{1,3}(?:\.\d+)?))?\s*\(?\s*un-?weighted\b(?!\s*(?:\w+\s+)?C?GPA)/i);
  if (other) all.push({ figure: other[1], scale: other[2] || '', unweighted: true, weighted: false });
  const best = all.find(item => item.unweighted) || all.find(item => !item.weighted) || all[0];
  if (!best) return null;
  const value = best.figure.replace(',', '.');
  return { value: Number(value), scale: best.scale ? Number(best.scale) : null, written: `${value}${best.scale ? `/${best.scale}` : ''}`, weighted: best.weighted, unweighted: best.unweighted };
}

// Three A-level grades, such as an offer of AAB, on the same scale.
export const marksOf = (grades) => {
  const marks = String(grades || '').match(/A\*|[A-E]/g) || [];
  return marks.length ? round(marks.reduce((sum, mark) => sum + A_LEVEL[mark], 0) / marks.length) : null;
};
// The average of A-level grades given as such, and a UK degree class given as
// one: 3 first, 2 upper second, 1 lower second, 0 third. Anything else is null,
// because a converted GPA cannot be held against what a UK page asks for.
export function ukGrades({ gpaWritten, gpaEstimated } = {}) {
  const written = gpaEstimated ? String(gpaWritten || '') : '';
  const levels = aLevels(written);
  const at = [/\bthird[- ]class\b/i, /\b2[:.]2\b|\blower second\b/i, /\b2[:.]1\b|\bupper second\b/i, /\bfirst[- ]class\b|^(?:a )?first$/i].findLastIndex(pattern => pattern.test(written));
  return { aLevels: levels == null ? null : round(levels), ukClass: levels != null || at < 0 ? null : at, predicted: /\bpredict/i.test(written) };
}

// The first of several places grades may be written that gives a figure, and
// otherwise the first that is at least a record.
export function gradesOf(profile = {}, raw = {}) {
  const scale = profile.gpaScale ?? profile.academics?.gpaScale;
  const usual = profile.usualGrades === 'Skip' ? null : profile.usualGrades;
  const inSchool = profile.category === 'Undergraduate';
  const places = [profile.gpa, profile.GPA, profile.academics?.gpa, raw.gpa].map(value => readGrades(value, scale, inSchool));
  const words = [usual, profile.grades, profile.transcriptStrength, profile.academics?.transcriptStrength, profile.academic, profile.academicRecord]
    .flat().filter(value => typeof value === 'string')
    // A sentence with a year or a course number in it is not a figure.
    .map(value => (/^[^\d]*\d{4}\b/.test(value) ? null : readGrades(value, null, inSchool)));
  const all = [...places, ...words].filter(Boolean);
  return all.find(item => item.gpa != null) || all[0] || { gpa: null, gpaScale: Number.parseFloat(scale) || null, gpaEstimated: false, gpaWritten: null };
}
