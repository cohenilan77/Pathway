// A subject in the student's words, as the keys the school data is counted by.
// The more exact key comes first: it is tried before the wider one.
const SUBJECTS = [
  ['environmental_engineering', 'environmental engineering', /environment\w* engineer/i],
  ['marine', 'marine and ocean science', /\b(?:marine|ocean\w*|sea life)\b/i],
  ['ecology', 'ecology (this includes marine biology)', /\bmarine biolog|ecolog/i],
  ['environment', 'environmental science', /environment|sustainab|climate|conservation|earth science|geolog/i],
  ['cs', 'computer science', /computer|coding|programming|software|\bcs\b|data science|artificial intelligence|\bai\b|machine learning|cyber/i],
  ['film', 'film and photography', /\bfilm|cinema|screenwriting/i],
  ['nursing', 'nursing', /nurs(?:e|ing)/i],
  ['architecture', 'architecture', /architect/i],
  ['psychology', 'psychology', /psycholog/i],
  ['economics', 'economics', /econom/i],
  ['math', 'math', /\bmath|statistic/i],
  ['physics', 'physics', /physics|astronom/i],
  ['chemistry', 'chemistry', /chemis/i],
  ['life_sciences', 'life sciences', /biolog|life science|pre-?med|medicine|neuroscience|biomedical|genetic|biochem/i],
  ['health', 'health', /\bhealth|physio|nutrition|pharmac/i],
  ['engineering', 'engineering', /engineer|robotic/i],
  ['business', 'business', /business|finance|management|entrepreneur|marketing|account/i],
  ['politics', 'politics', /politic|international relations|government|public policy/i],
  ['communications', 'media and communications', /journalis|communicat|\bmedia\b/i],
  ['education', 'education', /teach|education/i],
  ['social_work', 'social work', /social work/i],
  ['sports', 'sport science', /\bsports?\b|kinesiolog/i],
  ['arts', 'the arts', /\bart\b|arts|design|music|theat(?:er|re)|dance|fashion/i],
  ['humanities', 'humanities', /humanit|english|history|philosoph|literature|writing|language|social science/i],
];
export const subjectName = key => SUBJECTS.find(([known]) => known === key)?.[1] || '';

// "Environmental engineering and oceans" → ['environmental_engineering', 'marine'].
export function subjectsOf(text) {
  let rest = String(text || '');
  if (!rest || /^undecided$/i.test(rest)) return [];
  const found = [];
  for (const [key, , pattern] of SUBJECTS) {
    const all = new RegExp(pattern.source, 'gi');
    if (!all.test(rest)) continue;
    found.push(key);
    // What was read is used up, so the wider subject is not read from it again.
    rest = rest.replace(new RegExp(`(?:${pattern.source})\\w*`, 'gi'), ' ');
  }
  return found.slice(0, 3);
}

// UK and Dutch courses are kept under fewer keys.
export const WIDER = { environmental_engineering: ['environment'], marine: ['environment'], ecology: ['environment'], nursing: ['medicine_health'], health: ['medicine_health'],
  film: ['arts_film'], arts: ['arts_film'], politics: ['humanities', 'liberal_arts'], humanities: ['liberal_arts'], math: [], physics: [], chemistry: [] };

const GOALS = [
  ['sustainability', /climate|sustainab|environment|green|impact invest/i], ['energy', /energy|solar|oil|renewable/i],
  ['finance', /financ|bank|invest|private equity|venture capital|\bvc\b|fund\b/i], ['technology', /tech|product|software|\bai\b|data|digital/i],
  ['entrepreneurship', /my own|start(?:ing)?[ -]?up|start (?:a|my)|build (?:a|my)|found|entrepreneur|own company/i], ['consulting', /consult|strategy/i],
  ['healthcare', /health|pharma|biotech|medical/i], ['social_impact', /social|non-?profit|ngo|public sector|development/i], ['marketing', /marketing|brand/i], ['operations', /operations|supply chain|logistic/i],
];
export const GOAL_NAME = { sustainability: 'sustainability', energy: 'energy', finance: 'finance', technology: 'technology', entrepreneurship: 'starting a company', consulting: 'consulting', healthcare: 'healthcare', social_impact: 'social impact', marketing: 'marketing', operations: 'operations' };
export const goalsOf = text => GOALS.filter(([, pattern]) => pattern.test(String(text || ''))).map(([key]) => key).slice(0, 3);

// What is tried next in the US data when the exact subject is not taught.
export const NEAR = { marine: ['ecology'], ecology: ['marine'] };

// An engineering course that is close enough to stand in for an exact subject.
export const TITLE = { environmental_engineering: /environment|civil|water|climate|sustainab|energy/i };
// A wider group also holds other subjects, so the course has to name this one.
export const NAMED = { nursing: /nurs|midwif/i, film: /film|cinema|screen|photo|media|television/i, politics: /politic|international|govern|liberal|philosophy|public/i };
// Whether a course in a wider group is the subject itself or only close to it.
export const EXACT = { environmental_engineering: /environment\w* engineer|environmental \(?eng/i, marine: /marine|ocean/i, ecology: /ecolog/i };
export const SUBJECT_COUNT = SUBJECTS.length;
