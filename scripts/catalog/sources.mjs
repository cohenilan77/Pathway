// The official registers the catalog is made from, one reader each. A reader
// saves what the register sent, unchanged, in the cache folder. All are public
// and read politely: few requests at once, and a refusal is final.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const UA = { 'User-Agent': 'catalog-check/1.0' };
const wait = ms => new Promise(done => setTimeout(done, ms));
export async function ask(url, { as = 'json', tries = 3, ms = 60000, ...options } = {}) {
  let failed;
  for (let i = 0; i < tries; i += 1) {
    try {
      const reply = await fetch(url, { ...options, headers: { ...UA, ...options.headers }, signal: AbortSignal.timeout(ms) });
      if (reply.ok) return as === 'json' ? await reply.json() : as === 'latin1' ? new TextDecoder('latin1').decode(await reply.arrayBuffer()) : as === 'reply' ? reply : await reply.text();
      failed = new Error(`${reply.status} from ${new URL(url).hostname}`);
      if ([401, 403, 404, 429].includes(reply.status)) break;
    } catch (error) { failed = error; }
    await wait(1500);
  }
  throw failed;
}
// Runs `work` over `items`, a few at a time, and keeps the order.
export async function each(items, atOnce, work) {
  const out = []; let next = 0;
  await Promise.all(Array.from({ length: atOnce }, async () => { while (next < items.length) { const at = next++; out[at] = await work(items[at], at); } }));
  return out;
}
const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, at) => from + at);
const text = value => String(value).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&([aeiouAEIOU])acute;/g, (_, l) => `${l}\u0301`.normalize('NFC')).replace(/&ntilde;/g, 'ñ').replace(/&Ntilde;/g, 'Ñ').replace(/&([uU])uml;/g, (_, l) => `${l}\u0308`.normalize('NFC')).replace(/&ccedil;/g, 'ç').replace(/&([aeiou])grave;/g, (_, l) => `${l}\u0300`.normalize('NFC')).replace(/&middot;/g, '·').replace(/&quot;/g, '"').replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim();

const COUNTRIES = 'us gb at be bg hr cy cz dk ee fi fr de gr hu ie it lv lt lu mt nl pl pt ro sk si es se'.split(' ');

export const SOURCES = {
  // Universities of each country, by how often their research is cited.
  async openalex(save) {
    await each(COUNTRIES, 2, async (cc) => {
      save(`openalex/${cc}.json`, await ask(`https://api.openalex.org/institutions?filter=country_code:${cc},type:education&sort=cited_by_count:desc&per-page=200&select=id,display_name,display_name_alternatives,display_name_acronyms,ror,homepage_url,works_count,cited_by_count,geo,type,lineage`));
    });
  },
  // US Department of Education. Without a key of its own it is rate limited, so
  // pages that were refused keep what the cache already had.
  async scorecard(save) {
    const key = process.env.SCORECARD_API_KEY || 'DEMO_KEY';
    const fields = 'id school.name school.alias school.city school.state school.locale school.ownership school.school_url latest.student.size latest.admissions.admission_rate.overall latest.programs.cip_4_digit.code latest.programs.cip_4_digit.title latest.programs.cip_4_digit.credential.level latest.programs.cip_4_digit.counts.ipeds_awards1 latest.programs.cip_4_digit.counts.ipeds_awards2'.split(' ').join(',');
    for (const page of range(0, 16)) save(`scorecard/p${page}.json`, await ask(`https://api.data.gov/ed/collegescorecard/v1/schools.json?api_key=${key}&school.degrees_awarded.predominant=3,4&school.ownership=1,2&school.operating=1&sort=latest.student.size:desc&per_page=100&page=${page}&fields=${fields}`));
  },
  async nl(save) {
    const rows = [];
    for (let offset = 0; ; offset += 5000) {
      const part = (await ask(`https://onderwijsdata.duo.nl/api/3/action/datastore_search?resource_id=ffffa7ad-e6a2-4ba7-9fc2-a09df4128555&limit=5000&offset=${offset}`)).result.records;
      rows.push(...part); if (part.length < 5000) break;
    }
    save('registers/nl.json', rows, 3000);
  },
  async it(save) {
    const rows = [];
    for (const language of ['EN', 'IT']) {
      const page = n => ask(`https://universitaly-backend.cineca.it/api/offerta-formativa/cerca-corsi?searchType=u&page=${n}&lingua=${language}`);
      const first = await page(1); rows.push(...first.corsi);
      rows.push(...(await each(range(2, first.totalPages + 1), 4, async n => (await page(n)).corsi)).flat());
    }
    save('registers/it.json', rows, 3000);
  },
  async pl(save) {
    const all = async (kind, filter, shape) => {
      const rows = []; let token = '';
      do {
        const part = await ask(`https://radon.nauka.gov.pl/opendata/polon/${kind}?resultNumbers=100&${filter}${token ? `&token=${encodeURIComponent(token)}` : ''}`);
        rows.push(...part.results.map(shape)); token = part.results.length ? part.pagination?.token : '';
      } while (token);
      return rows;
    };
    const pick = (row, keys) => Object.fromEntries(keys.map(name => [name, row[name]]));
    save('registers/pl_inst.json', await all('institutions', 'statusCode=1', row => pick(row, ['name', 'www'])), 200);
    save('registers/pl.json', await all('courses', 'currentStatusCode=3', row => ({ ...pick(row, ['courseName', 'iscedCode', 'levelName', 'mainInstitutionName', 'leadingInstitutionName']), inst: row.courseInstances.map(item => pick(item, ['courseName', 'titleName', 'languageCode', 'numberOfSemesters', 'statusName'])) })), 5000);
  },
  async fi(save) {
    const all = async (type, more = '') => {
      const rows = [];
      for (let page = 1; ; page += 1) {
        const part = await ask(`https://opintopolku.fi/konfo-backend/external/search/toteutukset-koulutuksittain?koulutustyyppi=${type}&size=100&page=${page}&lng=en${more}`);
        rows.push(...part.hits); if (page * 100 >= part.total || !part.hits.length) return rows;
      }
    };
    const rows = []; const english = new Set();
    for (const type of ['yo', 'amk', 'amk-ylempi', 'kandi', 'maisteri', 'tohtori', 'kandi-ja-maisteri']) {
      rows.push(...(await all(type)).map(({ oid, nimi, toteutukset }) => ({ oid, nimi, toteutukset, _t: type })));
      for (const row of await all(type, '&opetuskieli=oppilaitoksenopetuskieli_4')) english.add(row.oid);
    }
    save('registers/fi.json', rows, 1500); save('registers/fi_en.json', [...english].sort(), 200);
  },
  async se(save) {
    const base = 'https://api.skolverket.se/susa-navet/emil3/';
    const first = await ask(`${base}educationInfos?schoolType=HS&page=0&size=500`);
    const last = Number(first.links.find(link => link.rel === 'last')?.href.match(/page=(\d+)/)?.[1] || 0);
    const rest = await each(range(1, last + 1), 4, page => ask(`${base}educationInfos?schoolType=HS&page=${page}&size=500`));
    const rows = [first, ...rest].flatMap(part => part.educationInfos).filter(row => row.status === 'ACTIVE' && row.content.configuration?.code === 'program')
      .map(({ content }) => ({ id: content.identifier, conf: 'program', title: content.title, level: content.educationLevels, url: content.url, credits: content.credits }));
    save('registers/se.json', rows, 5000);
    save('registers/se_prov.json', await ask(`${base}educationProviders?schoolType=HS&page=0&size=500`));
  },
  async fr(save) {
    const base = 'https://data.enseignementsup-recherche.gouv.fr/api/explore/v2.1/catalog/datasets/';
    const records = (set, query) => ask(`${base}${set}/records?${new URLSearchParams(query)}`).then(part => part.results);
    const pages = async (set, where, count, select) => (await each(range(0, Math.ceil(count / 100)), 1, n => records(set, { select, where, limit: 100, offset: n * 100 }))).flat();
    const quote = value => String(value).replace(/"/g, '\\"');
    const session = (await records('fr-esr-mon_master', { select: 'session', group_by: 'session', limit: 20 })).map(row => row.session).sort().at(-1);
    const schools = await records('fr-esr-mon_master', { select: 'eta_nom,count(*)', group_by: 'eta_nom', where: `session="${session}"`, limit: 300 });
    save('registers/fr_master.json', (await each(schools, 3, row => pages('fr-esr-mon_master', `session="${session}" and eta_nom="${quote(row.eta_nom)}"`, row['count(*)'], 'eta_nom,mention,parcours,secteur_disci_lib,session'))).flat(), 4000);
    const set = 'fr-esr-cartographie_formations_parcoursup';
    const year = (await records(set, { select: 'annee', group_by: 'annee', limit: 20 })).map(row => String(row.annee).slice(0, 4)).sort().at(-1);
    const rows = [];
    for (const type of ['Licence', 'Licence sélective', "Formations des écoles d'ingénieurs", 'Formations des écoles de commerce et de management', "Sciences Po - Instituts d'études politiques", 'BUT']) {
      const regions = (await records(set, { select: 'region,count(*)', group_by: 'region', where: `annee="${year}" and tf="${type}"`, limit: 60 })).filter(row => row.region);
      rows.push(...(await each(regions, 3, row => pages(set, `annee="${year}" and tf="${type}" and region="${quote(row.region)}"`, row['count(*)'], 'etab_nom,tf,nm,fl,fiche,etab_url'))).flat());
    }
    save('registers/fr_bach.json', rows, 3000);
  },
  // Spain's register of official degrees. Degrees that are being closed are left out.
  async es(save) {
    const base = 'https://www.educacion.gob.es/ruct/';
    const start = await ask(`${base}consultaestudios?actual=estudios`, { as: 'reply' });
    const names = [...new TextDecoder('latin1').decode(await start.arrayBuffer()).matchAll(/<option value="(\d{3})"[^>]*>([^<]+)</g)].map(([, code, name]) => [code, text(name)]).filter(([, name]) => !/^Centros|^Otros/.test(name));
    const jobs = names.flatMap(([code, name]) => ['G', 'M', 'D'].map(type => ({ code, name, type })));
    const rows = (await each(jobs, 6, async ({ code, name, type }) => {
      // The register keeps one search per visit, so every search is its own visit.
      const visit = await ask(`${base}consultaestudios?actual=estudios`, { as: 'reply' }); await visit.arrayBuffer();
      const cookie = visit.headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
      const out = [];
      for (let page = 1; page < 40; page += 1) {
        const query = new URLSearchParams({ actual: 'estudios', consulta: '1', codigoUniversidad: code, codigoTipo: type, codigoSubTipo: '', codigoRama: '', ambito: '', codigoEstado: '', situacion: '', buscarHistorico: 'N', descripcionEstudio: '', codigoEstudio: '', 'd-1335801-p': String(page) });
        const html = await ask(`${base}listaestudios?${query}&action:listaestudios=Consultar`, { as: 'latin1', headers: { cookie } });
        for (const [, kind, row] of html.matchAll(/<tr class="(?:odd|even)([^"]*)">([\s\S]*?)<\/tr>/g)) {
          const link = row.match(/<a href="([^"]*estudio\.action[^"]*)"[^>]*>([\s\S]*?)<\/a>/);
          if (link && !/extingui/.test(kind)) out.push({ university: name, type, title: text(link[2]), code: link[1].match(/CodigoEstudio=(\d+)/i)?.[1] || '', state: text(row.match(/<\/a>[\s\S]*$/)?.[0] || '').slice(0, 200) });
        }
        const total = Number(html.match(/([\d.,]+) registros encontrados/)?.[1].replace(/\D/g, '') || 0);
        if (page * 25 >= total) break;
      }
      return out;
    })).flat();
    save('registers/es.json', rows, 3000);
  },
};

// Saves a reader's answer. A register that suddenly sends far less than usual is
// an error, not news that its universities closed.
export const saver = cache => (name, data, least = 0) => {
  if (Array.isArray(data) && data.length < least) throw new Error(`${name}: only ${data.length} rows, at least ${least} expected`);
  const file = path.join(cache, name); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(data));
};
