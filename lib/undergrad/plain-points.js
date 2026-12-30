// What the scoring engine records, as a student would say it. Shown only.
const POINTS = [
  [/^Your grades are (.+)\.$/, 'Your grades: $1'], [/^You take the hardest classes/, 'You take the hardest classes'], [/^You take (?:some|several) of the harder/, 'You take some hard classes'],
  [/^You take regular classes/, 'Try one harder class'], [/^Harder classes are not offered/, 'Your school has no harder classes'], [/^We do not know yet how hard/, 'Say how hard your classes are'],
  [/^You have no activity yet/, 'Find one activity you enjoy'], [/^You have not led anything/, 'Lead one small thing'], [/^An adult who knows/, 'An adult knows your work well'],
  [/^A teacher can recommend/, 'Help a teacher get to know your work'], [/^Someone can recommend/, 'Find someone who knows your work well'], [/^Nobody can recommend/, 'Get to know one teacher well'],
  [/^We do not know yet who/, 'Say who could recommend you'], [/^Your service or awards/, 'Your awards or service stand out'], [/^You have some service/, 'You have service or an award'],
  [/^No service or award/, 'Try one regular way to help others'], [/^We do not know yet about service/, 'Add any volunteering or awards'],
  [/strong academic foundation/, 'Your grades are strong'], [/(?:developing|early-stage) academic foundation/, 'Your grades can grow'],
  [/^Academic record is recorded|^Transcript strength is recorded/, 'Add your full transcript'], [/^Grades (?:have not|or transcript)/, 'Add your grades'],
  [/^GPA ([\d.]+)/, 'Your GPA is $1'], [/^A clear cluster of interests/, 'Your interests fit together'], [/^At least one genuine interest/, 'You have found something you like'],
  [/^Interests are still open/, 'Try a few subjects'], [/^Multiple activities show|^Activities show sustained/, 'You stick with your activities'],
  [/^At least one activity/, 'You have tried an activity'], [/^Activities are present/, 'Go deeper in one activity'], [/^No activities recorded|^Activity evidence/, 'Try a club, sport or project'],
  [/^Ownership and initiative/, 'You start things and finish them'], [/^Early initiative/, 'You take the lead'], [/^Leadership ownership/, 'You lead others'],
  [/^Some leadership signal/, 'Say what you led, and who'], [/^No initiative|^Leadership evidence has not/, 'Lead one small thing'],
  [/^A possible direction|^A specific major/, 'You know what you want to study'], [/^Direction is still open|^A major direction is forming/, 'Test the major you have in mind'],
  [/^Direction has not|^A major or subject/, 'Compare a few majors'], [/^There is early awareness/, 'You have thought about tests'],
  [/^No testing plan yet|^A testing score/, 'Make a test plan'], [/^(.{2,12}) (\d+) (?:is recorded but has no|falls in the deterministic testing)/, 'Your $1 score is $2'],
  [/^Early story material|^Essay themes/, 'Your story is taking shape'], [/^No narrative seeds|^Personal story themes/, 'Note moments that mattered to you'], [/^Some narrative material/, 'Build on one good story'],
  [/^Most baseline|^A good share of baseline/, 'You have told us about yourself'], [/^Baseline profile fields/, 'Tell us more about you'],
  [/^A university list with/, 'Your school list is on its way'], [/^A university list has started/, 'Add a few more schools'], [/^A university list has not/, 'Start a school list'],
  [/^Documents and deadlines/, 'You keep track of your dates'], [/^Some execution/, 'Add your missing dates'], [/^Deadlines and required/, 'Add your due dates'],
  [/^A baseline profile is available|^More (?:verified )?evidence/, ''],
];

export function plainPoint(text) {
  const said = String(text || '').trim();
  for (const [pattern, words] of POINTS) {
    const match = said.match(pattern);
    if (match) return words.replace(/\$(\d)/g, (_, index) => match[index] || '');
  }
  return said.split(' — ')[0].replace(/\.$/, '');
}
