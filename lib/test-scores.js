// Test scores: which test, whether the number is possible, and the scale it is on.
const RANGES = { GMAT: [200, 805], GRE: [260, 340], SAT: [400, 1600], ACT: [1, 36], LSAT: [120, 180], MCAT: [472, 528], EA: [100, 200], IELTS: [1, 9], TOEFL: [1, 120] };
const NAMES = 'GMAT|GRE|SAT|ACT|LSAT|MCAT|IELTS|TOEFL|EA';

export const possibleScore = (type, score) => {
  const range = RANGES[String(type || '').toUpperCase()];
  return Number.isFinite(score) && (!range || (score >= range[0] && score <= range[1]));
};

// GMAT Exam (Focus) totals on the older 10th Edition scale, from GMAC's
// "GMAT Score Concordance Table", August 2026:
// https://go.gmac.com/hubfs/07.Assessments/GMAT%20Exam/GMAT_Total_Concordance_Aug2026.pdf
// Where GMAC gives a range, its lower end is used.
const FOCUS = [
  [805, 790], [795, 790], [785, 780], [775, 780], [765, 780], [755, 770], [745, 770], [735, 760], [725, 760], [715, 750], [705, 750],
  [695, 740], [685, 730], [675, 720], [665, 710], [655, 700], [645, 690], [635, 680], [625, 680], [615, 650], [605, 650], [595, 640],
  [585, 620], [575, 610], [565, 600], [555, 580], [545, 570], [535, 560], [525, 550], [515, 530], [505, 530], [495, 500], [485, 490],
  [475, 470], [465, 460], [455, 450], [445, 440], [435, 410], [425, 400], [415, 380], [405, 370], [395, 350], [385, 350], [375, 320],
  [365, 310], [355, 300], [345, 280], [335, 250],
];
// Focus totals always end in 5 and older ones in 0.
export const isFocus = (score, named = false) => named || (Number(score) >= 205 && Number(score) <= 805 && Number(score) % 10 === 5);
export function onOlderGmatScale(score, named = false) {
  if (!isFocus(score, named)) return score;
  return FOCUS.find(([focus]) => score >= focus)?.[1] ?? 200;
}

// The number a score is compared by; the score itself is shown as written.
export const comparableScore = ({ testType, testScore, testFocus } = {}) => (
  testScore == null ? null : testType === 'GMAT' ? onOlderGmatScale(testScore, testFocus) : testScore
);

const numbers = text => (String(text).replace(/(\d)[.,](\d{3})(?!\d)/g, '$1$2').match(/\d+(?:\.\d+)?/g) || []).map(Number);

// A practice test is not the test.
const TESTS = '(?:SAT|ACT|GMAT|GRE|LSAT|MCAT|IELTS|TOEFL)';
const PRACTICE = new RegExp(String.raw`\b(?:P[- ]?SAT|pre-?\s?ACT)\b(?:\s?\/\s?NMSQT)?[^A-Za-z\d\n]*(?:\d[\d.,]*)?|\b(?:practice|mock|diagnostic|target|goal)\s+${TESTS}\b(?:\s+(?:score|test|exam|is|was|of))*[^A-Za-z\d\n]*(?:\d[\d.,]*)?|\b${TESTS}\s+(?:practice|mock|diagnostic|target|goal)\b[^\d\n]{0,12}(?:\d[\d.,]*)?|\b${TESTS}\b[^A-Za-z\n]{0,12}\d[\d.,]*\s*\(\s*(?:practice|mock|target|goal|predicted)[^)]*\)`, 'gi');
// A number that counts time, attempts, age or a school year is not a score.
const COUNTED = /\b\d+(?:[.,]\d+)?\s*[- ]?(?:st|nd|rd|th|months?|weeks?|days?|years?|yrs?|hours?|minutes?|times?|tries|attempts?)\b|\b(?:grade|year|age|aged|i am|i['’]?m)\s*\d+|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d+|\b20[2-4]\d\b/gi;
// A score someone hopes for, or had in practice, is not theirs yet.
const HOPED = /\b(?:aim(?:ing)?|hop(?:e|ing)|target(?:ing)?|goals?|want|need|expect(?:ing|ed)?|predict(?:ed|ing)?|practi[cs]e|mock|diagnostic|would like|plan(?:ning)? (?:for|on)|to get)\b/i;
const AHEAD = /\b(?:will|going to|gonna|plan(?:ning)?|booked|registered|signed up|studying|preparing|next|soon|tomorrow|upcoming|haven['’]?t|have not|didn['’]?t|not taken|taking (?:it|the))\b|\b(?:i['’]ll|take) (?:it|the|my)\b/i;
const parts = text => String(text ?? '').split(/[;!\n]+|\.(?!\d)|,(?!\d)|\b(?:but|and|then)\b/i).filter(part => part.trim());
// "I take it in 2 months", "PSAT 1200": there is no score yet.
export const notTakenYet = (answer) => {
  const said = String(answer ?? '');
  return AHEAD.test(said) || HOPED.test(said) || said.search(PRACTICE) >= 0 || (/\d/.test(said) && !/\d/.test(said.replace(COUNTED, ' ')));
};

// Every score named in a text, by test. "impact 3 days" names none.
export function scoresIn(text) {
  const found = {};
  const said = String(text ?? '').replace(PRACTICE, ' ');
  const pattern = new RegExp(`(^|[^A-Za-z])(${NAMES})(?![A-Za-z])([^A-Za-z\\d]*(?:(?:focus|edition|exam|ibt|score|total|is|was|of|academic|superscore|composite|around|about|approximately|roughly|nearly|verbal|quant)\\b[^A-Za-z\\d]*|[VQ](?=\\s?\\d))*)(\\d[\\d.,\\sQVqv+&/-]*)`, 'gi');
  for (const match of said.matchAll(pattern)) {
    const type = match[2].toUpperCase();
    // "act 3" in a sentence is a verb; the test is written in capitals.
    if ((type === 'ACT' || type === 'SAT' || type === 'EA') && match[2] !== type && said.trim().toLowerCase().indexOf(match[2].toLowerCase()) !== 0) continue;
    const values = numbers(match[4]);
    let score = values.find(value => possibleScore(type, value));
    if (score == null && type === 'GRE' && values.length >= 2 && values.slice(0, 2).every(value => value >= 130 && value <= 170)) score = values[0] + values[1];
    if (score != null && !found[type]) found[type] = { testType: type, testScore: score, testFocus: type === 'GMAT' && isFocus(score, /focus/i.test(match[3])) };
  }
  return found;
}

// The score in an answer, given the tests this degree is asked for. Each part of
// a sentence is read alone: "710, taking it again next month" is a 710.
export function scoreFromAnswer(answer, tests = []) {
  const text = String(answer ?? '').replace(/(\d),(\d)(?!\d)/g, '$1.$2');
  // "160 verbal, 168 quant" is one GRE score in two halves.
  const halves = tests.includes('GRE') && /\bverbal\b/i.test(text) && /\bquant/i.test(text) && !HOPED.test(text) ? numbers(text).filter(value => value >= 130 && value <= 170) : [];
  if (halves.length === 2) return { testType: 'GRE', testScore: halves[0] + halves[1], testFocus: false };
  const real = parts(text).filter(part => !HOPED.test(part)).map(part => part.replace(PRACTICE, ' ').replace(COUNTED, ' '));
  for (const part of real) { const named = Object.values(scoresIn(part)); if (named.length) return named[0]; }
  // Verbal and quant on their own sides of a comma.
  const whole = parts(text).some(part => HOPED.test(part)) ? [] : Object.values(scoresIn(text.replace(COUNTED, ' ')));
  if (whole.length) return whole[0];
  for (const part of real.filter(item => !AHEAD.test(item))) {
    const value = numbers(part.replace(/[A-Za-z]\d+/g, ' '))[0];
    const type = value == null ? null : tests.find(test => possibleScore(test, value) && (test === 'IELTS' ? value >= 3 : Number.isInteger(value)) && (test !== 'ACT' || value >= 10)
      // Alone, 331 is a GRE score; almost nobody has a GMAT that low.
      && (test !== 'GMAT' || value > 340 || !tests.includes('GRE')));
    if (type) return { testType: type, testScore: value, testFocus: type === 'GMAT' && isFocus(value) };
  }
  return null;
}

const ADMISSION = ['GMAT', 'GRE', 'SAT', 'ACT', 'LSAT', 'MCAT', 'EA'];
const FIELDS = { GMAT: ['gmat', 'gmatScore'], GRE: ['gre', 'greScore'], SAT: ['sat', 'satScore'], ACT: ['act', 'actScore'], LSAT: ['lsat', 'lsatScore'], MCAT: ['mcat', 'mcatScore'], IELTS: ['ielts', 'ieltsScore'], TOEFL: ['toefl', 'toeflScore'] };

const numberOf = (type, value) => {
  if (value == null || typeof value === 'object' || String(value).trim() === '') return null;
  const values = numbers(value);
  if (type === 'GRE' && values.length >= 2 && !possibleScore('GRE', values[0])) return scoresIn(`GRE ${value}`).GRE?.testScore ?? null;
  return values.find(number => possibleScore(type, number)) ?? null;
};

// Everything on file, by test, whichever field or spelling it was saved in.
export function allScores(profile = {}, scores = {}) {
  const out = {};
  const put = (type, value, named = false) => {
    if (out[type]) return;
    const score = numberOf(type, value);
    if (score != null) out[type] = { testType: type, testScore: score, testFocus: type === 'GMAT' && isFocus(score, named || /focus/i.test(String(value))) };
  };
  const { tests } = profile;
  for (const [type, fields] of Object.entries(FIELDS)) {
    for (const field of fields) put(type, profile[field]);
    if (tests && typeof tests === 'object' && !Array.isArray(tests)) {
      for (const [key, value] of Object.entries(tests)) if (key.toUpperCase() === type) put(type, value?.score ?? value);
    }
    for (const field of fields) put(type, scores?.[field]);
  }
  for (const item of [profile.testScore, tests].flat()) {
    if (item && typeof item === 'object') {
      const type = String(item.type || item.name || item.test || '').toUpperCase();
      if (FIELDS[type] || type === 'EA') put(type, item.score ?? item.value);
      continue;
    }
    for (const [type, found] of Object.entries(scoresIn(item))) if (!out[type]) out[type] = found;
  }
  return out;
}

export const admissionTest = (all, order = ADMISSION) => order.map(type => all[type]).find(Boolean) || null;
