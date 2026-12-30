// Short replies that carry no fact, in every language the app speaks.
const whole = words => new RegExp(`^\\s*(?:${words})[\\s.!,。！…]*$`, 'iu');
export const SKIPPED = whole([
  "(?:i(?:['’]?m| am)\\s+)?(?:(?:really|still|just)\\s+)*(?:not (?:really )?(?:sure|certain)|unsure)(?:\\s+(?:yet|who|what|which|about (?:that|it|this)|how|when|right now)){0,3}",
  "skip(?: (?:it|this|that))?|no idea|no clue|idk|dunno|later|pass|i (?:do not|don['’]?t) (?:really )?know(?: (?:yet|who|what|which)){0,2}",
  'no (?:lo )?s[eé](?: (?:todavía|aún|bien))?|(?:todavía|aún) no (?:lo )?s[eé]|no estoy segur[oa]|ni idea|omitir|saltar', '(?:je )?(?:ne )?sais pas(?: (?:encore|trop|vraiment))?|aucune idée|passer|pas s[uû]re?',
  '(?:(?:eu )?(?:ainda )?)?n[aã]o sei(?: (?:ainda|bem))?|n[aã]o tenho certeza|pular|sem ideia', '(?:אני )?לא (?:יודע|יודעת|בטוח|בטוחה)|דלג|דלגי|אין לי מושג',
  'ما (?:أدري|ادري|أعرف|اعرف)|مش عارف[ةه]?|لا أعرف|لا اعرف|لا أدري|لا ادري|لست متأكد[اةً]*|تخطي?', '我?(?:还|也)?不(?:太|是很)?(?:知道|确定|清楚)|跳过',
].join('|'));
export const NONE = whole([
  'no|none|nope|never|not yet|nothing(?: yet)?|nobody(?: yet)?|no one(?: yet)?',
  'ningun[oa]?|ningún|nada|nadie|(?:todavía|aún) no', 'non|aucune?|rien|personne|pas encore',
  'n[aã]o|nenhuma?|nada|ningu[eé]m|ainda n[aã]o', 'לא|אין|כלום|עדיין לא|עוד לא|אף אחד', 'لا|لا يوجد|لا شيء|ليس بعد|لا أحد', '没有|还没有|没|无|暂无',
].join('|'));
// Words that answer nothing: the question is put again.
export const FILLER = whole("ok(?:ay)?|k|thanks|thank you|thx|h+m+|u+h+m*|hi|hello|hey|cool|nice|great|sure|fine|yes|yeah|yep|what|gracias|vale|s[ií]|hola|merci|oui|d['’]accord|bonjour|obrigad[oa]|sim|ol[aá]|תודה|כן|אוקיי|טוב|היי|شكرا|شكرًا|نعم|حسنا|حسنًا|مرحبا|谢谢|好的?|是的?|嗯+|你好");
