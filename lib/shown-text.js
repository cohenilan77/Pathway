// How saved messages read in the new chat. What is stored and sent does not change.
import { isCvText } from './candidate-facts.js';

const SENT_AS = [
  [/^Regenerate my school list with schools in (.+) only\.$/, 'Search for schools in $1'],
  [/^Recommend my portfolio$/, 'Show schools'],
  [/^Generate my complete school list now\..*/, 'Generate my school list'],
  [/^Please finish your last answer\.$/, 'Ask for the rest'],
  [/^Please review these selected documents and tell me what to improve:[\s\S]*$/, 'What should I improve?'],
  [/^Help me with this step: (.+)\. Give me one small thing I can do first\.$/, 'Help me with: $1'],
];

export function shownFromStudent(text, fileName) {
  const said = String(text || '');
  if (isCvText(said)) return fileName || 'My CV';
  const match = SENT_AS.find(([pattern]) => pattern.test(said));
  return match ? said.replace(match[0], match[1]) : said;
}

// The school card says what was saved and matched.
export const shownFromAdvisor = text => String(text || '')
  // What the list does not cover is never left out with the rest.
  .replace(/^(Saved: [^.]+\.\s+)?Based on grade [\s\S]*?here's an? (?:early exploratory )?starting list:[\s\S]*$/, (all, saved) => [...(saved ? [saved.trim()] : []), 'Here are schools to start with. Add the ones you like.',
    ...(all.match(/These are all in the US\.|I compared \d+ [^.]+ fits? what you asked for\.|\d+ on this list (?:has|have) no price I could compare yet\.|\d+ costs? more than your budget and only works? with aid\.|\d+ more costs? more than your budget\.|The lowest price is [^.]+(?:\.[^.\s][^.]*)* at [^.]+(?:\. [A-Z][^.]*)?\.(?=\s|$)|I cannot check yet which schools give aid to students from abroad\.|Nothing I hold in [^.]+ fits\.|Add this first, it counts most: [^.]+\.|Your grades and test score set the levels(?: for US colleges)?\.|I could not compare your grades, so [^.]+\.|To see your level at the schools I hold scores for, add: [^.]+\.|The rest of your profile helped set the order\.|To sort your list better, tell me about: [^.]+\. Then ask for a new list\.|I hold no entry figures for these, so [^.]+\.|Where a program says what grades it asks for, I show them\.|That is the least they want, so meeting it sets no level\.|I do not have checked schools in [^.]+ yet\.|I cannot sort schools by [^.]+ yet, so check each one teaches it\./g) || [])].join(' '))
  .replace(' (region, size, track team)', '')
  .replace(/^Your (?:target schools are saved|targets are(?: already)? locked in)\.\s*/, '')
  .replace(/Your matched schools are ready\.\s*/, '');
