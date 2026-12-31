// The one description of each plan. The home page, Settings, Live Chat, the
// upgrade prompts and the server's messages all read from here, so what is
// promised stays in step with what lib/plans.js and PLAN_ACCESS unlock.
// Browser-safe: do not import server modules here.
const FREE_JOBS = 'Looking for work: one job search and one prepared application';
const AI_JOBS = 'Open jobs checked on the day, and applications prepared for you to send';
const AI_WRITING = 'CV and essay feedback and rewrites';

export const PLAN_CATALOG = [
  {
    key: 'free',
    name: 'Free',
    kicker: 'Try it first',
    summary: 'See where you stand before you pay.',
    price: '$0',
    period: 'No payment needed',
    features: [
      'A profile built from your CV or a short chat',
      'One AI analysis of your strengths and gaps',
      'Your first school list',
      FREE_JOBS,
    ],
    limit: 'AI guidance stops after your free analysis. Essays, practice tests, Community and Live Chat need a paid plan.',
    next: 'AI adds essay help, practice tests and Community.',
    cta: 'Start free',
  },
  {
    key: 'ai',
    name: 'AI',
    kicker: 'Do it yourself',
    summary: 'AI help from your first plan to your applications.',
    price: '$150',
    priceSuffix: 'one-time',
    period: '3 months of access',
    features: [
      'Everything in Free',
      'AI guidance after your analysis',
      AI_WRITING,
      AI_JOBS,
      'Practice questions for admission tests',
      'Scholarship suggestions',
      'Community with others applying to your schools',
    ],
    limit: 'AI help only. A strategist and Live Chat are not included.',
    next: 'AI + Strategy adds your own strategist and Live Chat.',
    cta: 'Create account',
    ctaNote: 'Create a free account, then choose this plan in Settings.',
  },
  {
    key: 'ai_strategy',
    name: 'AI + Strategy',
    kicker: 'AI and a person',
    summary: 'AI does the groundwork. A strategist helps with the big decisions.',
    price: '$1,500',
    priceSuffix: 'total',
    period: '3 months, one admission cycle',
    features: [
      'Everything in AI',
      'Your own strategist',
      'Live Chat with your strategist',
      'Essay and profile editing by a person',
      'Practice interviews with an expert',
      'Advice on offers and scholarships',
    ],
    next: 'You have every feature, including your strategist and Live Chat.',
    cta: 'Create account',
    ctaNote: 'Create a free account, then choose this plan in Settings.',
  },
];

const byKey = new Map(PLAN_CATALOG.map((plan) => [plan.key, plan]));

// The lines that apply to this person: a school student is not looking for a job,
// and has no essays before grade 11.
export const planFeatures = (plan, { undergrad = false, early = false } = {}) => plan.features
  .filter(line => !(undergrad && (line === FREE_JOBS || line === AI_JOBS)) && !(early && line === AI_WRITING));

export const getPlan = (key) => byKey.get(key) || byKey.get('free');
export const planName = (key) => getPlan(key).name;

export const planRequiredMessage = (needed, feature = 'This feature') =>
  `${feature} is part of the ${planName(needed)} plan. You can request it in Settings.`;

// The same, where choosing a plan opens it at once.
export const planChooseMessage = (needed, feature = 'This feature') =>
  `${feature} is part of the ${planName(needed)} plan. Choose it here to open it.`;

// For a locked page whose plan has been asked for but is not on yet.
export const planWaitingMessage = (plan, feature = 'This feature') =>
  `${feature} opens when your ${planName(plan)} plan is switched on. Your request is sent.`;

export const PLAN_UPGRADE_MESSAGE =
  'Your free analysis is complete, and your work is saved. To continue with essays, practice tests and your next steps, choose a plan. → See plans';
