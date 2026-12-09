// Deterministic MBA school list, used only when the AI fails to return a valid
// list, so a candidate who asks for schools always gets schools.
//
// The programs are the ones already carried in lib/known-admit-rates.js
// (official published admit rates), with their location and full-time length.
// No test or GPA statistics are stated here; fit is calculated from the
// candidate's own score and each program's published selectivity.
import { normalizeProgramList } from './program-normalizer.js';
import { programMatchesRequestedFormat, requestedProgramFormat } from './program-format.js';
import { lookupAdmitRate } from './known-admit-rates.js';

const MBA_REFERENCE = [
  ['Harvard Business School', 'Boston, MA', 'USA', 2],
  ['Stanford Graduate School of Business', 'Stanford, CA', 'USA', 2],
  ['Wharton School MBA', 'Philadelphia, PA', 'USA', 2],
  ['Chicago Booth School of Business', 'Chicago, IL', 'USA', 2],
  ['Northwestern Kellogg School of Management', 'Evanston, IL', 'USA', 2],
  ['Columbia Business School', 'New York, NY', 'USA', 2],
  ['MIT Sloan School of Management', 'Cambridge, MA', 'USA', 2],
  ['Berkeley Haas School of Business', 'Berkeley, CA', 'USA', 2],
  ['Yale School of Management', 'New Haven, CT', 'USA', 2],
  ['Dartmouth Tuck School of Business', 'Hanover, NH', 'USA', 2],
  ['Michigan Ross School of Business', 'Ann Arbor, MI', 'USA', 2],
  ['Duke Fuqua School of Business', 'Durham, NC', 'USA', 2],
  ['Virginia Darden School of Business', 'Charlottesville, VA', 'USA', 2],
  ['NYU Stern School of Business', 'New York, NY', 'USA', 2],
  ['UCLA Anderson School of Management', 'Los Angeles, CA', 'USA', 2],
  ['USC Marshall School of Business', 'Los Angeles, CA', 'USA', 2],
  ['Carnegie Mellon Tepper School of Business', 'Pittsburgh, PA', 'USA', 2],
  ['London Business School', 'London, UK', 'UK', 2],
  ['IESE Business School', 'Barcelona, Spain', 'Europe', 2],
  ['INSEAD', 'Fontainebleau, France', 'Europe', 1],
  ['IE Business School', 'Madrid, Spain', 'Europe', 1],
  ['Oxford Said Business School', 'Oxford, UK', 'UK', 1],
  ['Cambridge Judge Business School', 'Cambridge, UK', 'UK', 1],
  ['Imperial Business School', 'London, UK', 'UK', 1],
];

const MIN_LIST = 5;

// Starting fit: the candidate's overall score, shifted by how selective the
// program is (its published admit rate). A 20% admit rate is the neutral
// point; more selective programs score lower, less selective ones higher.
function startingFit(overall, admitRate) {
  if (!Number.isFinite(overall) || !Number.isFinite(admitRate)) return null;
  return Math.max(15, Math.min(92, Math.round(overall - 28 + admitRate * 1.4)));
}

function wantedRegions(profile = {}) {
  const text = [profile.targetCountries, profile.destination, profile.candidateFacts?.targetCountries, profile.candidateFacts?.destination]
    .flat().filter(Boolean).join(' ').toLowerCase();
  if (!text || /global|anywhere|open|worldwide/.test(text)) return null;
  const regions = new Set();
  if (/\b(usa|us|u\.s\.|united states|america)\b/.test(text)) regions.add('USA');
  if (/\b(uk|u\.k\.|united kingdom|england|britain|london)\b/.test(text)) regions.add('UK');
  if (/europe|france|spain|germany|italy|netherlands|switzerland/.test(text)) { regions.add('Europe'); regions.add('UK'); }
  return regions.size ? regions : null;
}

export function mbaFallbackListMessage(count) {
  return `Here is your starting school list: ${count} MBA programs matched to your profile score and each program's published selectivity. Pick the ones you want to target, or tell me what to change (country, format, more ambitious, safer).`;
}

export function buildMbaFallbackPrograms({ profile = {}, scores = {}, messages = [] } = {}) {
  let rows = MBA_REFERENCE.map(([name, location, region, durationYears]) => ({
    name, location, region, programGroup: 'MBA', studyFormat: 'full-time', durationYears,
    programInfo: 'From the Pathway MBA reference set. Fit is calculated from your profile score and this program’s published selectivity. Ask the advisor for a detailed fit explanation.',
    notes: 'Reference-set match; confirm current class statistics on the school’s official site.',
    fallbackSource: 'mba_reference_set',
  }));
  const format = requestedProgramFormat(profile, messages);
  // Part-time and executive candidates are not served by this full-time set.
  if (format?.attendance && format.attendance !== 'full-time') return [];
  const byFormat = format ? rows.filter(row => programMatchesRequestedFormat(row, format)) : rows;
  if (byFormat.length >= MIN_LIST) rows = byFormat;
  const regions = wantedRegions(profile);
  if (regions) {
    const byRegion = rows.filter(row => regions.has(row.region));
    if (byRegion.length >= MIN_LIST) rows = byRegion;
  }
  const overall = Number(scores?.overall);
  rows = rows.map(row => ({ ...row, fit: startingFit(overall, lookupAdmitRate(row.name)?.admitRate) ?? 55 }));
  const calibration = { scores, overallScore: Number.isFinite(overall) ? overall : undefined };
  return normalizeProgramList(rows, calibration) || [];
}
