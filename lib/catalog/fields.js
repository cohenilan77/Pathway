// What a program is about, read from its title in the languages the sources use.
// The same reading is used for what a person says they want to study, so the two
// can be compared. The more exact field comes first.
const FIELDS = [
  ['environmental_engineering', 'environmental engineering', /environment\w* (?:and \w+ )?engineer|ingegneria (?:per l.)?ambient|ingenier[ií]a ambiental|umwelt(?:technik|ingenieur)|inżynieria środowiska|milieutechn/i],
  ['aerospace', 'aerospace engineering', /aerospace|aeronaut|astronautic|aviation|luft- und raumfahrt|lotnictw/i],
  ['biomedical', 'biomedical engineering', /biomedical (?:\w+ )?(?:engineer|tech)|bio-?engineering|medizintechnik|inżynieria biomedyczna|biomédical|technical medicine/i],
  ['ai', 'artificial intelligence', /artificial intelligence|intelligenza artificiale|intelligence artificielle|inteligencia artificial|machine learning|künstliche intelligenz|\bai\b|robotic|robotique/i],
  ['data', 'data science', /data (?:science|scientist|analy|engineer)|science des données|scienza dei dati|statisti|big data|analityka danych|\banalytics\b/i],
  ['cyber', 'cyber security', /cyber|information security|cybersécurité/i],
  ['cs', 'computer science', /computer|comput(?:ing|ación|ational(?! (?:\w+ )?(?:biolog|chem|neuro|linguist|social|physic|financ|medic|mechanic|life|genom)))|(?<!bio|geo|medizin)informati(?:k|ca|que|cs|cienza|cienze)|informatyka|informática|software|tietojenk|tietotek|datateknik|datavetenskap|programming|\bcs\b|coding/i],
  ['electrical', 'electrical engineering', /electric(?! (?:bass|guitar))|electron(?!ic music)|elektro|elettr|électr|eléctr|telecommunic|automati[ck]|automatyk|mechatroni|energie ?technik/i],
  ['mechanical', 'mechanical engineering', /mechanical|maschinenbau|meccanic|mécani|mecánic|mechanik|werktuigbouw|automotive|fahrzeug|production engineering|manufactur/i],
  ['civil', 'civil engineering', /civil engineer|bauingenieur|ingegneria civile|génie civil|ingenier[ií]a civil|budownictwo|civiele|construction|structural engineer|bouwkunde/i],
  ['chemical', 'chemical engineering', /chemical (?:and \w+ )?engineer|process engineer|verfahrenstechnik|génie des procédés|ingegneria chimica|ingenier[ií]a química|materials? (?:science|engineer)|scienza dei materiali|matériaux|werkstoff/i],
  ['energy', 'energy', /\benerg(?:y|ie|ia|ía|etic\w*)\b|renewable|petroleum|nuclear|energetyk/i],
  ['finance', 'finance', /financ|finanz|banking|banque|invest(?:ment|ing)|actuar|insurance|fintech|rachunkowo/i],
  ['accounting', 'accounting', /account|audit|comptab|contabil|taxation|\btax\b|controlling/i],
  ['marketing', 'marketing', /marketing|\bbrand|advertis|digital business|sales|vente/i],
  ['tourism', 'tourism and hospitality', /touris|turism|hospitality|hotel|gastronom|event management|matkailu|turysty/i],
  ['hr', 'human resources', /human resource|ressources humaines|personal(?:management|wesen)|risorse umane|organi[sz]ational|recursos humanos/i],
  ['supply_chain', 'supply chain and operations', /supply chain|logisti|logisty|operations management|transport/i],
  ['law', 'law', /\blaws?\b|\bllm\b|\bllb\b|\blegal\b|jurisprud|\bdroits?\b|juridi|giurisprud|diritto|derecho|direito|\brecht\w*|rechts\w*|\bprawo\b|administracja i prawo|juridisk|juridik|oikeus|kryminolog/i],
  ['international_relations', 'international relations', /international (?:relation|stud|affair|politic|development|secur)|relations internationales|relazioni internazionali|relaciones internacionales|diploma[ct]|global (?:stud|affair|politic)|european stud|stosunki międzynarodowe|security|bezpieczeństw|strategic stud|war stud|peace|conflict/i],
  ['public_policy', 'public policy', /public (?:polic|admin|manage|affair|service)|policy|administration publique|amministrazione|administración pública|verwaltung|bestuurskunde|governance|administracja/i],
  ['politics', 'politics', /politi|political|government|staatswissenschaft|valtio|politolog|europeistyka/i],
  ['economics', 'economics', /econom|volkswirt|économi|wirtschaftswissen|ekonomi|taloustiet/i],
  ['business', 'business', /business|\bmba\b|management|managment|betriebswirt|\bbwl\b|gestion|gestión|gestão|gestione|commerce|entrepreneur|innovation|bedrijfskunde|zarządzanie|empresa|aziendal|handel|kauppa|liiketalou|företagsek|\bstrategy\b|consult/i],
  ['nursing', 'nursing', /nurs(?:e|ing)|midwif|infermier|infirmi|enfermer|enfermagem|pielęgniar|pflege|verpleegkunde|sairaanhoit|hoitotied|sjuksköt|położnictwo|hebamm/i],
  ['dentistry', 'dentistry', /dent(?:al|ist)|odont|zahn|stomatolog|lekarsko-dentyst|tandheel|tandlæ/i],
  ['veterinary', 'veterinary medicine', /veterin|tiermedizin|weteryn|diergenees/i],
  ['pharmacy', 'pharmacy', /pharma|farmac|farmacj/i],
  ['public_health', 'public health', /public health|santé publique|sanità pubblica|global health|epidemiolog|salud pública|zdrowie publiczne|health (?:polic|manage|care|admin|service|econom)/i],
  ['medicine', 'medicine', /\bmedicin|\bmedical\b|\bmedic\b|médecine|medizin|lekarsk|geneeskunde|lääke|läkar|surgery|clinical|\bmbbs\b|\bmbchb\b/i],
  ['health', 'health', /health|therap|rehabilit|nutrition|dietet|gesundheit|santé|salute|salud|fizjo|radiog|optometr|speech|audiolog|paramedic|occupational|kinesi|ergo|zdrow|terveys|terapi|ratownictwo|kosmetolog|logoped|hygien|techniques|osteopat|podiatr|dietist|prosthes|orthop/i],
  ['neuroscience', 'neuroscience', /neuro|cognitive|brain/i],
  ['psychology', 'psychology', /psycholog|psicolog|psychotherap|counsel|psychologie|psykolog|behaviou?ral/i],
  ['biology', 'biology', /biolog|biomedic|biotech|biochem|genetic|genom|microbio|life science|bioscience|biosystem|biomedizin|immunolog|bioinform|zoolog|botan|plant science/i],
  ['marine', 'marine and ocean science', /\b(?:marine|ocean\w*|maritime|aquacultur\w*|naval|nautical)\b/i],
  ['environment', 'environment and sustainability', /environment|sustainab|climate|ecolog|écolog|umwelt|ambient|medio ?ambiente|conservation|nachhaltig|geolog|geoscience|earth|water|środowisk|milieu|miljö|hållbar|forest|leśnictw|ympäristö|aquatic|natural science|wildlife|natural resource|geofizyk/i],
  ['agriculture', 'agriculture and food', /agri|agro|food|horticult|animal science|viticult|enolog|ogrodnict|rolnictwo|zootech|lebensmittel|alimentar|wine|crop/i],
  ['mathematics', 'mathematics', /mathemat|matemat|mathémat|\bmaths?\b|matematyka|wiskunde/i],
  ['physics', 'physics', /physics|physik|(?<!educazione |attività |attivita )fisica|(?<!actividad |educaci[oó]n )física|physique|fizyka|astro|natuurkunde|photonic|quantum|fysik|fysiikka|physical science/i],
  ['chemistry', 'chemistry', /chemi|chimi|quími|kemi/i],
  ['architecture', 'architecture', /architect|architekt|architett|arquitect|arkkitehti|landscape/i],
  ['planning', 'urban planning and real estate', /urban|city planning|regional planning|town planning|urbanis|aménagement|real estate|property|immobili|gospodarka przestrzenna|raumplan|spatial/i],
  ['engineering', 'engineering', /engineer|ingenier|ingénieur|ingegner|inżynier|engenharia|ingeniør|insinöör|technolog|technik|nanotech/i],
  ['film', 'film and photography', /\bfilm|cinema|screenwrit|photograph|audiovisu|cinéma|animation|game design|\bgames?\b/i],
  ['journalism', 'journalism and media', /journalis|\bmedia\b|communicat|comunica|dziennikar|medien|médias|kommunikation|publishing|viestint|public relations/i],
  ['music', 'music', /\bmusi[ck]|musique|muzy|conductor|composition|jazz|opera|\bpiano|musiik|instrumentalist|dyrygent|wokalist|singing/i],
  ['design', 'design and fashion', /design|fashion|mode\b|moda\b|diseño|projektowan|gestaltung|muotoilu|wzornictwo|textile/i],
  ['arts', 'the arts', /\barts?\b|fine art|theat|dance|danse|\barte\b|kunst|sztuk|drama|acting|performance (?:art|stud|practice)|performing|museum|curat|aktorstwo|taide|malarstwo|grafik|sculpt|craft/i],
  ['education', 'education', /teach|educat|pedagog|éducation|enseignement|formazione primaria|educación|lehramt|\bpgce\b|nauczyc|kasvatus|lärar|ämneslär|pädagog|onderwijs|\bleraar|opettaja|early childhood|tesol/i],
  ['social_work', 'social work', /social work|soziale arbeit|servizio sociale|travail social|trabajo social|praca socjalna|sozial(?:arbeit|pädagog)|sosiaali|socionom|sociaal werk|youth work|human services/i],
  ['sports', 'sport science', /\bsports?\b|kinesiolog|staps|sportwissen|scienze motorie|wychowanie fizyczne|exercise|coaching|liikunta|physical education/i],
  ['sociology', 'sociology and anthropology', /sociolog|socjolog|anthropo|antropo|demograph|gender|social (?:science|research|polic|stud)|sciences sociales|sozialwissen|criminal|criminolog|kryminolog|kriminolog|kulturoznawstwo|ethnic|kulturwissen/i],
  ['history', 'history', /histor|histoire|storia\b|geschichte|archa?eolog|archéolog|archeolog|classics|classical stud|ancient|medieval|heritage|patrimoine|beni culturali/i],
  ['geography', 'geography', /geograph|geograf|géograph|\bgis\b|cartograph|geoinform|maantied|geodez/i],
  ['philosophy', 'philosophy and religion', /philosoph|filozof|filosof|theolog|teolog|théolog|religio|divinity|\bministry|ethics|biblical|islamic|jewish stud/i],
  ['languages', 'languages and literature', /language|linguist|literatur|littérature|letter[ei]|letteratur|lingue|langues|filolog|philolog|translat|traduct|traduzi|lenguas|english|creative writing|writing|anglist|germanist|romanist|kielet|hispanic|\bslav|comparative|french|german\b|spanish|chinese|japanese|arabic|italian stud|lettres|lingwist|literary|interpreting|dutch stud|middle eastern|italian|\bkieli\b|ruotsin|suomen kieli|kirjallisuus/i],
  ['humanities', 'humanities', /humanit|liberal art|liberal stud|general stud|area stud|american stud|cultural stud|interdisciplin|multidisciplin/i],
];
const NAME = Object.fromEntries(FIELDS.map(([key, name]) => [key, name]));
export const FIELD_KEYS = FIELDS.map(([key]) => key);
export const fieldName = key => NAME[key] || '';

// At most `most` fields, the more exact first. What one field read is used up.
export function fieldsOf(text, most = 2) {
  let rest = String(text || '').replace(/[’`]/g, "'");
  const found = [];
  for (const [key, , pattern] of FIELDS) {
    if (!pattern.test(rest)) continue;
    found.push(key);
    if (found.length >= most) break;
    rest = rest.replace(new RegExp(`[\\p{L}-]*(?:${pattern.source})[\\p{L}-]*`, 'giu'), ' ');
  }
  return found;
}

// A close field, tried when the exact one is not there. Always said to be close.
export const CLOSE = {
  environmental_engineering: ['environment', 'civil'], aerospace: ['mechanical'], biomedical: ['biology'], ai: ['cs', 'data'], data: ['ai', 'cs', 'mathematics'], cyber: ['cs'],
  electrical: ['engineering'], mechanical: ['engineering'], civil: ['engineering'], chemical: ['chemistry', 'engineering'], energy: ['environmental_engineering', 'environment'],
  finance: ['accounting', 'economics'], accounting: ['finance'], marketing: ['business'], hr: ['business'], supply_chain: ['business'], tourism: ['business'],
  international_relations: ['politics'], public_policy: ['politics'], politics: ['international_relations', 'public_policy'], public_health: ['health'], neuroscience: ['psychology', 'biology'],
  marine: ['environment', 'biology'], environment: ['environmental_engineering'], planning: ['architecture'], design: ['arts'], film: ['arts', 'journalism'], sociology: ['politics'], engineering: ['mechanical', 'electrical', 'civil'],
};

// A first medical degree, by its title: not nursing, not biomedical science.
export const MEDICINE = /^(?:general )?(?:(?:medicine|medicina|medizin|humanmedizin|kierunek lekarski|lekarski|m[eé]decine|geneeskunde)(?![\p{L}])|läkar)(?!.*\b(?:chemi|imaging|physics))/iu;

// Each subject someone named, one for each part of what they said.
export const namedFields = text => [...new Set(String(text || '').split(/[;,/&+]|\band\b|\bor\b/i).flatMap(part => fieldsOf(part, 1)))].slice(0, 3);
const COMMON = new Set('with from that this want study studies program programs programme master masters degree school university science sciences management in and the for of law phd msc llm mba research applied global general engineering human'.split(' '));
// The words that tell one title from another.
export const keyWords = text => [...new Set(String(text || '').toLowerCase().match(/\p{L}{4,}/gu) || [])].filter(word => !COMMON.has(word)).map(word => word.replace(/(?:ies|es|s|al|ics|ic)$/, '')).filter(word => word.length > 3);
// Equal matches take turns, one from each group of universities by size of their
// research. Within a group the order comes from what this person asked for, so a
// tie is never settled by fame or the alphabet, and one school does not win them all.
const mixed = (text) => { let hash = 2166136261; for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619); hash ^= hash >>> 13; return Math.imul(hash, 1540483477) >>> 0; };
export function takeTurns(rows, { score, band, name, seed = '' }) {
  const count = {}; const turn = new Map(); const order = new Map(rows.map(row => [row, mixed(`${seed}|${name(row)}`)]));
  for (const row of [...rows].sort((a, b) => score(b) - score(a) || order.get(a) - order.get(b))) {
    const key = `${score(row)}|${band(row)}`; turn.set(row, count[key] || 0); count[key] = (count[key] || 0) + 1;
  }
  return rows.sort((a, b) => score(b) - score(a) || turn.get(a) - turn.get(b) || band(a) - band(b));
}
export const bandOf = (rank, us) => (!rank ? 2 : rank <= (us ? 40 : 12) ? 0 : rank <= (us ? 120 : 40) ? 1 : 2);
