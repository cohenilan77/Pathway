// Updates data/catalog.json, the one file every pathway matches schools from.
//   npm run catalog                 read every source again and rebuild (about an hour)
//   npm run catalog -- nl it es     read only these registers again
//   npm run catalog -- sites gb ie  read only these countries' university sites again
//   npm run catalog -- entry        read what UK programs ask for (several hours)
//   npm run catalog -- build        rebuild from what was read before
// What a source sent is kept in .catalog-cache. A source that fails, or a country
// that comes back much smaller, never removes what the file already holds.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCES, saver } from './catalog/sources.mjs';
import { readSites } from './catalog/sites.mjs';
import { unpack, write } from './catalog/build.mjs';
import { readEntry } from './catalog/entry.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const cache = process.env.CATALOG_CACHE || path.join(root, '.catalog-cache');
const out = process.env.CATALOG_OUT || path.join(root, 'data', 'catalog.json');
const asked = process.argv.slice(2); const save = saver(cache);
const sitesAsked = asked.indexOf('sites');
const registers = asked.length ? (sitesAsked < 0 ? asked : asked.slice(0, sitesAsked)).filter(name => !['build', 'entry', 'again'].includes(name)) : Object.keys(SOURCES);
const unknown = registers.filter(name => !SOURCES[name]);
if (unknown.length) { console.error(`No source called ${unknown.join(', ')}. There are: ${Object.keys(SOURCES).join(', ')}, sites, entry, build.`); process.exit(1); }

const failed = [];
for (const name of registers) {
  const start = Date.now();
  try { await SOURCES[name](save); console.log(`${name}: read in ${Math.round((Date.now() - start) / 1000)}s`); }
  catch (error) { failed.push(`${name}: ${error.message}`); console.log(`${name}: not read (${error.message}); what was there stays`); }
}
if (!asked.length || sitesAsked >= 0) await readSites(save, cache, { ...(sitesAsked >= 0 && asked[sitesAsked + 1] ? { countries: asked.slice(sitesAsked + 1) } : {}), again: true, say: console.log });
if (asked.includes('entry')) await readEntry(save, cache, unpack(JSON.parse(readFileSync(out, 'utf8'))), { again: asked.includes('again'), say: console.log });

const { count, before, kept, size } = write(cache, out);
console.table(Object.fromEntries(Object.entries(count).map(([country, now]) => [country, { schools: now.schools, programs: now.programs, change: now.programs - (before[country]?.programs || 0) }])));
for (const line of [...kept, ...failed]) console.log(line);
console.log(`${path.relative(root, out)}: ${Object.values(count).reduce((sum, item) => sum + item.programs, 0)} programs, ${(size / 1e6).toFixed(1)} MB`);
