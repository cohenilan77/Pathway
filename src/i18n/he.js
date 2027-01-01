// Hebrew. This file has the Advisor screen: menu, goal line, chat, cards,
// Progress and bell. The other screens are in he-pages.js.
import { n, pre, patterns as pagePatterns, words as pageWords } from './he-pages.js';
import { he as wishes } from './wishes.js';
import { he as catalog } from './catalog.js';

const MONTHS = { January: 'ינואר', February: 'פברואר', March: 'מרץ', April: 'אפריל', May: 'מאי', June: 'יוני', July: 'יולי', August: 'אוגוסט', September: 'ספטמבר', October: 'אוקטובר', November: 'נובמבר', December: 'דצמבר',
  Jan: 'ינו\'', Feb: 'פבר\'', Mar: 'מרץ', Apr: 'אפר\'', Jun: 'יוני', Jul: 'יולי', Aug: 'אוג\'', Sep: 'ספט\'', Sept: 'ספט\'', Oct: 'אוק\'', Nov: 'נוב\'', Dec: 'דצמ\'',
  Monday: 'יום שני', Tuesday: 'יום שלישי', Wednesday: 'יום רביעי', Thursday: 'יום חמישי', Friday: 'יום שישי', Saturday: 'שבת', Sunday: 'יום ראשון' };
const month = text => MONTHS[text] || text;
const day = text => String(text).replace(/^(\d+) ([A-Z][a-z]+)/, (_, number, name) => `${number} ב${month(name)}`);
const M = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec';

const schools = count => n(count, 'אוניברסיטה אחת', 'אוניברסיטאות', 'שתי אוניברסיטאות');
const notes = count => n(count, 'הערה אחת', 'הערות', 'שתי הערות');
const updates = count => n(count, 'עדכון חדש אחד', 'עדכונים חדשים', 'שני עדכונים חדשים');

const words = {
  // Menu and account
  Dashboard: 'ראשי', Advisor: 'יועץ', Workspace: 'אזור העבודה', Community: 'קהילה', 'Live Chat': 'צ\'אט חי', Requested: 'נשלחה בקשה',
  'AI plan': 'תוכנית AI', 'AI + Strategy': 'AI + אסטרטגיה', 'AI + Strategy plan': 'תוכנית AI + אסטרטגיה', 'Free plan': 'תוכנית חינם', Free: 'חינם', AI: 'AI',
  'See plans': 'לתוכניות', 'Request sent': 'הבקשה נשלחה', 'Main menu': 'תפריט ראשי', Menu: 'תפריט', 'Account menu': 'תפריט החשבון',
  'Settings and billing': 'הגדרות ותשלום', Help: 'עזרה', Language: 'שפה', 'New session': 'סשן חדש', 'Sign out': 'התנתקות', 'Start new': 'להתחיל מחדש', Cancel: 'ביטול', Close: 'סגירה',
  'Start a new chat? Your CV, result, school list and essays are kept.': 'לפתוח שיחה חדשה? קורות החיים, התוצאה, רשימת האוניברסיטאות והחיבורים יישמרו.',
  'Start a new session? This deletes your chat, profile, result, school list, documents, essays, tasks and reminders. It cannot be undone.': 'להתחיל סשן חדש? השיחה, הפרופיל, התוצאה, רשימת האוניברסיטאות, המסמכים, החיבורים, המשימות והתזכורות יימחקו. אי אפשר לבטל את זה.',

  // School bubbles, the school panel and the essay beside the chat
  Chat: 'צ\'אט', 'My schools': 'האוניברסיטאות שלי', 'My story': 'הסיפור שלי', Files: 'קבצים', 'My progress': 'ההתקדמות שלי', Settings: 'הגדרות', School: 'אוניברסיטה',
  date: 'תאריך', day: 'יום', days: 'ימים', past: 'עבר', Sent: 'נשלחה', 'Date passed': 'התאריך עבר', 'Due date': 'מועד אחרון',
  'Check it on the school’s site': 'כדאי לבדוק באתר האוניברסיטה', 'It is on the school’s site': 'זה מופיע באתר האוניברסיטה',
  'Add it once, for every school': 'מוסיפים פעם אחת, לכל האוניברסיטאות', 'Shared by all your schools': 'משותף לכל האוניברסיטאות שלך', 'Opens with the AI plan': 'נפתח בתוכנית AI', 'Why you, and why now': 'למה דווקא אני, ולמה עכשיו',
  Essay: 'חיבור', essay: '(חיבור)', Recommenders: 'ממליצים', 'Everyone said yes': 'כולם אמרו כן', 'Tap when everyone has said yes': 'לסמן כשכולם אמרו כן',
  'Send it': 'לשלוח', 'Tap when your application is in': 'לסמן כשההגשה נשלחה', 'Change my schools': 'לשנות אוניברסיטאות', 'Back to the school': 'חזרה לאוניברסיטה',
  'Draft written. Feedback is next': 'הטיוטה כתובה. עכשיו משוב', 'Every note looked at': 'עברת על כל ההערות', 'Not saved. Try again.': 'לא נשמר. כדאי לנסות שוב.',
  Answered: 'נענתה', 'Added to your draft, in your words.': 'נוסף לטיוטה, במילים שלך.',
  'Your next message goes into your essay.': 'ההודעה הבאה שלך תיכנס לחיבור.', 'Okay. Your essay stays as it is.': 'בסדר. החיבור נשאר כמו שהוא.',
  'What would you say there? Tell me like you would tell a friend.': 'מה כדאי לכתוב שם? אפשר לספר לי כמו שמספרים לחבר.', 'What would you say there?': 'מה כדאי לכתוב שם?', 'Tell me like you would tell a friend.': 'אפשר לספר לי כמו שמספרים לחבר.',
  'It is in your essay, in your words. Read it once in place and change anything you like.': 'זה כבר בחיבור, במילים שלך. כדאי לקרוא את זה פעם אחת במקום ולשנות כל מה שרוצים.',

  // Goal line and next step
  'Know where you stand': 'להבין איפה עומדים', 'Choose schools': 'בחירת אוניברסיטאות', 'Your story': 'הסיפור שלך', Essays: 'חיבורים', 'Ready to apply': 'מוכנים להגשה',
  'Explore directions': 'לבדוק כיוונים', 'Try one out': 'להתנסות באחד', 'Choose your direction': 'לבחור כיוון',
  Done: 'בוצע', Now: 'עכשיו', Next: 'הבא', Later: 'בהמשך', Today: 'היום',
  'Set your goal: what are you applying for?': 'להגדיר מטרה: לאן מגישים?', 'Goal: find your career direction': 'המטרה: למצוא כיוון מקצועי',
  'Say what you are applying for': 'לספר לאן מגישים', 'Add your CV or background': 'להוסיף קורות חיים או רקע', 'Get your analysis': 'לקבל ניתוח', 'Answer the last questions': 'לענות על השאלות האחרונות',
  'Your plan request is sent': 'בקשת התוכנית נשלחה', 'Choose your plan': 'לבחור תוכנית', 'Send your plan request': 'לשלוח בקשה לתוכנית', 'Explore a direction with your advisor': 'לבדוק כיוון עם היועץ',
  'Name a country or your own schools': 'לציין מדינה או אוניברסיטאות משלך', 'Search for schools once more': 'לחפש אוניברסיטאות שוב', 'Get your school list': 'לקבל רשימת אוניברסיטאות', 'Choose 3 to 5 schools': 'לבחור 3 עד 5 אוניברסיטאות',
  'Check your story': 'לעבור על הסיפור', 'Write your MBA story': 'לכתוב את הסיפור ל-MBA', 'Write your application story': 'לכתוב את סיפור ההגשה', 'Add your CV': 'להוסיף קורות חיים', 'Start your first essay': 'להתחיל חיבור ראשון', 'Practise an interview': 'לתרגל ראיון',
  'Keep testing your direction': 'להמשיך לבחון את הכיוון', 'Check your dates and send your applications': 'לבדוק תאריכים ולשלוח את ההגשות',

  // The first questions and their answers
  'What are you applying for?': 'לאן מגישים?', "Another master's degree": 'תואר שני אחר', 'PhD or doctorate': 'דוקטורט', Undergraduate: 'תואר ראשון', 'Career direction': 'כיוון מקצועי',
  "Send me your CV and I'll show you where you stand.": 'אפשר לשלוח לי קורות חיים, ואראה לך איפה עומדים.', 'Upload my CV': 'להעלות קורות חיים', "I don't have a CV": 'אין לי קורות חיים', 'My CV': 'קורות החיים שלי',
  'PDF or Word': 'PDF או Word', '. Drop it here, or choose it.': '. אפשר לגרור לכאן או לבחור.', 'Choose file': 'בחירת קובץ', 'Your CV file': 'קובץ קורות החיים',
  'What do you want to do right after the program?': 'מה רוצים לעשות מיד אחרי התוכנית?', Consulting: 'ייעוץ', 'Product or tech': 'מוצר או טכנולוגיה', 'Finance or investing': 'פיננסים או השקעות', 'My own company': 'חברה משלי',
  'Where do you want to study?': 'איפה רוצים ללמוד?', USA: 'ארה"ב', UK: 'בריטניה', Europe: 'אירופה', 'Open to anywhere': 'פתוח לכל מקום',
  'When do you want to apply?': 'מתי רוצים להגיש?', 'This round (January)': 'בסבב הנוכחי (ינואר)', 'Next autumn': 'בסתיו הבא', 'This spring (Round 3)': 'באביב הקרוב (סבב 3)', 'This autumn': 'בסתיו הקרוב', 'Not sure yet': 'עוד לא ברור', "I'm not sure yet.": 'עוד לא ברור לי.',
  'What is your job now?': 'מה התפקיד שלך היום?', 'How long have you worked?': 'כמה זמן בעבודה?', 'Under 2 years': 'פחות משנתיים', '2 to 4 years': '2 עד 4 שנים', '5 to 7 years': '5 עד 7 שנים', '8 years or more': '8 שנים ומעלה', 'What is one thing you are proud of at work?': 'מה הדבר בעבודה שמעורר בך הכי הרבה גאווה?',
  'I can come to that after these questions.': 'אפשר לחזור לזה אחרי השאלות האלה.', 'I need a number of years, like “6”, or one of these.': 'צריך מספר שנים, כמו “6”, או אחת מהאפשרויות האלה.', 'A few words are enough, or choose “Not sure yet”.': 'כמה מילים מספיקות, או לבחור “עוד לא ברור”.',
  'Should I recommend schools, or do you have some in mind?': 'להמליץ על אוניברסיטאות, או שכבר יש לך כמה בראש?',

  // The message box
  'Conversation with your AI advisor': 'שיחה עם יועץ ה-AI שלך', 'Answer in your own words': 'לענות במילים שלך', 'Ask, or tell me what changed': 'לשאול, או לספר לי מה השתנה', 'Type your answer': 'כתיבת תשובה', 'Send message': 'שליחת הודעה', Stop: 'עצירה',
  'Ask a question, or add your CV to start.': 'כדי להתחיל אפשר לשאול שאלה או להוסיף קורות חיים.',
  'Saved to your account.': 'נשמר בחשבון שלך.', 'Saving…': 'שומר…', 'Not saved yet. Trying again.': 'עוד לא נשמר. מנסים שוב.', 'Your Pathway team can read this chat.': 'צוות Pathway שלך יכול לקרוא את השיחה.', 'Loading your account…': 'טוען את החשבון…',

  // Waiting, and what to do when it did not work
  'Reading your CV': 'קוראים את קורות החיים', 'Reading your draft': 'קוראים את הטיוטה', 'Building your school list': 'בונים את רשימת האוניברסיטאות', Thinking: 'חושבים', 'Writing a reply': 'כותבים תשובה',
  'Your CV is saved': 'קורות החיים נשמרו', 'Saving your CV': 'שומרים את קורות החיים', 'Reading your background': 'קוראים את הרקע שלך', 'Writing notes on your draft': 'כותבים הערות על הטיוטה', 'Matching schools to your profile': 'מתאימים אוניברסיטאות לפרופיל',
  'You can keep writing. Your text is not changed.': 'אפשר להמשיך לכתוב. הטקסט שלך לא משתנה.', 'This can take a few minutes.': 'זה יכול לקחת כמה דקות.', 'This can take a minute or more.': 'זה יכול לקחת דקה או יותר.', 'Only part of your CV was read. Check the result, or paste the rest.': 'רק חלק מקורות החיים נקרא. כדאי לבדוק את התוצאה או להדביק את השאר.',
  'Still working.': 'עדיין עובדים על זה.', 'Your CV is saved, so nothing is lost if you reload.': 'קורות החיים נשמרו, כך ששום דבר לא ילך לאיבוד גם אם הדף ייטען מחדש.', 'Taking longer than usual.': 'זה לוקח יותר מהרגיל.',
  'Try again': 'לנסות שוב', 'Keep waiting': 'להמשיך לחכות', 'Send again': 'לשלוח שוב', 'Ask for the rest': 'לבקש את ההמשך', 'This answer was cut short.': 'התשובה נקטעה.', 'Paste the text': 'להדביק טקסט', 'Choose another file': 'לבחור קובץ אחר', 'Choose your file again': 'צריך לבחור את הקובץ שוב', 'Answer three questions instead': 'לענות על שלוש שאלות במקום',
  'Sign in again': 'להתחבר מחדש', 'Contact us': 'ליצור קשר', 'You are signed out.': 'החשבון נותק.', 'Stopped. Your draft is unchanged.': 'נעצר. הטיוטה שלך לא השתנתה.', 'The feedback did not come through. Your draft is unchanged.': 'המשוב לא הגיע. הטיוטה שלך לא השתנתה.', 'Stopped. Your message is kept.': 'נעצר. ההודעה שלך נשמרה.',
  "I couldn't finish reading your CV.": 'לא הצלחתי לסיים לקרוא את קורות החיים.', 'It is saved.': 'זה נשמר.', "I couldn't build your school list. Your profile is saved.": 'לא הצלחתי לבנות את רשימת האוניברסיטאות. הפרופיל שלך נשמר.', "I couldn't build a new school list. Your earlier list is unchanged.": 'לא הצלחתי לבנות רשימה חדשה. הרשימה הקודמת לא השתנתה.', 'Your message did not get a reply. It is kept.': 'ההודעה שלך לא קיבלה תשובה. היא נשמרה.',
  'No feedback this time. Your draft is unchanged.': 'הפעם אין משוב. הטיוטה שלך לא השתנתה.', 'Your CV was not checked.': 'קורות החיים לא נבדקו.', 'Your school list was not built.': 'רשימת האוניברסיטאות לא נבנתה.', 'Your message was not answered.': 'ההודעה שלך לא נענתה.', 'Generate my school list': 'לבנות לי רשימת אוניברסיטאות',

  // The result
  'Main insight': 'התובנה המרכזית', 'Where you stand today': 'איפה עומדים היום', 'From your CV': 'מקורות החיים', 'From your answers': 'מהתשובות שלך', Strong: 'חזק', 'To work on': 'לשיפור',
  'Work experience': 'ניסיון תעסוקתי', Leadership: 'מנהיגות', 'Growth in your role': 'צמיחה בתפקיד', Results: 'תוצאות', 'Test score': 'ציון מבחן', Studies: 'לימודים', 'Your goal': 'המטרה שלך', Recommenders: 'ממליצים', 'International experience': 'ניסיון בינלאומי', 'Outside work': 'מחוץ לעבודה', Research: 'מחקר', 'Room to grow': 'לאן אפשר לצמוח', 'What sets you apart': 'מה מבדל אותך', 'Why this degree': 'למה התואר הזה',
  'Say what your role is and what you own': 'לספר מה התפקיד ועל מה האחריות', 'Add one example with what changed': 'להוסיף דוגמה אחת למשהו שהשתנה', 'Say how your role has grown': 'לספר איך התפקיד גדל', 'Add a result with a number': 'להוסיף תוצאה עם מספר', 'Add your grades and studies': 'להוסיף ציונים ולימודים', 'Add your score, or the date your test is booked': 'להוסיף ציון, או את מועד המבחן שנקבע', 'Say why this degree and why now': 'לספר למה התואר הזה ולמה עכשיו', 'Name the role you want afterwards': 'לציין איזה תפקיד רוצים אחר כך', 'Name who will recommend you': 'לציין מי ימליץ עליך', 'Add any work or study across countries': 'להוסיף עבודה או לימודים במדינות אחרות', 'Add something you do outside work': 'להוסיף משהו שעושים מחוץ לעבודה', 'Add research or project work': 'להוסיף מחקר או עבודה על פרויקטים',
  'This is guidance, not a prediction of admission.': 'זו הכוונה, לא תחזית קבלה.', 'Schools come first: which gap matters most depends on where you apply.': 'קודם אוניברסיטאות: איזה פער הכי חשוב תלוי בלאן מגישים.',
  'Show schools': 'להציג אוניברסיטאות', 'I have schools in mind': 'יש לי אוניברסיטאות בראש', 'Something is wrong here': 'משהו כאן לא נכון', 'Recommend schools for me': 'להמליץ לי על אוניברסיטאות',
  'Your analysis is ready.': 'הניתוח שלך מוכן.', 'Do you want me to recommend schools, or do you have some in mind?': 'שאמליץ על אוניברסיטאות, או שכבר יש לך כמה בראש?', 'Your analysis is updated. Your schools are kept.': 'הניתוח שלך עודכן. האוניברסיטאות שלך נשמרו.', 'Do you already have specific schools, or do you want recommendations?': 'כבר יש אוניברסיטאות מסוימות, או שעדיף לקבל המלצות?',
  'One thing to try this week: talk to someone who does work you are curious about, and note what you liked.': 'דבר אחד לנסות השבוע: לדבר עם מישהו שעוסק בעבודה שמסקרנת אותך, ולרשום מה אהבת.',

  // Schools
  'Schools to start with': 'אוניברסיטאות להתחלה', 'Your schools': 'האוניברסיטאות שלך', 'Still to work on for most:': 'ברוב המקרים עוד צריך לעבוד על:', 'Strong Fit': 'התאמה גבוהה', Possible: 'אפשרית', Stretch: 'שאפתנית', Add: 'הוספה', Added: 'נוספה', Helps: 'לטובתך',
  'Pick 3 to 5.': 'לבחור 3 עד 5.', 'Fit compares your profile with each school; it is not your chance of admission.': 'ההתאמה משווה את הפרופיל שלך לכל אוניברסיטה; זה לא הסיכוי להתקבל.', 'Show fewer': 'להציג פחות', 'Add at least one school': 'צריך להוסיף לפחות אוניברסיטה אחת',
  'Your matched schools are ready.': 'האוניברסיטאות המתאימות לך מוכנות.', 'Your target schools are saved.': 'אוניברסיטאות היעד שלך נשמרו.', 'Add date': 'הוספת תאריך', 'Add the date each application is due, and you get a reminder a week before.': 'אפשר להוסיף את מועד ההגשה של כל אחת, ותגיע תזכורת שבוע לפני.', Change: 'שינוי', 'See example essay feedback': 'דוגמה למשוב על חיבור', 'Write an essay': 'לכתוב חיבור',
  'In a country you ruled out': 'במדינה שפסלת', 'Not on your current list': 'לא ברשימה הנוכחית', 'Location not confirmed': 'המיקום לא אומת', 'Official figures for this program are not verified yet.': 'הנתונים הרשמיים של התוכנית הזו עוד לא אומתו.',
  'This list was made before you changed your countries.': 'הרשימה הזו נבנתה לפני ששינית את המדינות.', 'Build a new list': 'לבנות רשימה חדשה', 'Hide them': 'להסתיר אותן', 'Show them': 'להציג אותן', 'Get the rest': 'לקבל את השאר', 'Hide the others': 'להסתיר את האחרות', 'Show the others': 'להציג את האחרות', 'I searched again and found none.': 'חיפשתי שוב ולא מצאתי אף אחת.',
  Save: 'שמירה', 'Remove date': 'הסרת תאריך', 'Remove reminder': 'הסרת תזכורת', 'No reminder for this date.': 'אין תזכורת לתאריך הזה.', 'A reminder is set 7 days before.': 'נקבעה תזכורת 7 ימים לפני.', Passed: 'עבר', 'The date was not saved.': 'התאריך לא נשמר.',
  'a confirmed recommender': 'ממליץ מאושר', 'No recommender confirmed yet': 'עוד לא אושר ממליץ', 'GMAT score': 'ציון GMAT',

  // The plan
  'With the plan you start on your MBA story: why each school should believe your goal.': 'עם התוכנית מתחילים את הסיפור ל-MBA: למה כל אוניברסיטה צריכה להאמין במטרה שלך.', 'With the plan you start on your application story: why each school should believe your goal.': 'עם התוכנית מתחילים את סיפור ההגשה: למה כל אוניברסיטה צריכה להאמין במטרה שלך.',
  'AI plan: $150 one-time, 3 months of access.': 'תוכנית AI: 150$ בתשלום חד-פעמי, גישה ל-3 חודשים.', 'Everything in Free': 'כל מה שבתוכנית החינם', 'AI guidance after your analysis': 'ליווי AI אחרי הניתוח', 'CV and essay feedback and rewrites': 'משוב וניסוח מחדש לקורות חיים ולחיבורים', 'Practice questions for admission tests': 'שאלות תרגול למבחני קבלה', 'Scholarship suggestions': 'הצעות למלגות', 'Community with others applying to your schools': 'קהילה עם אחרים שמגישים לאוניברסיטאות שלך',
  'It opens at once.': 'זה נפתח מיד.', 'Nothing is charged now.': 'כרגע אין חיוב.', 'Our team contacts you about payment.': 'הצוות שלנו ייצור איתך קשר לגבי התשלום.', 'Choose AI plan': 'לבחור בתוכנית AI', 'Request AI plan': 'לבקש תוכנית AI', 'Compare plans': 'להשוות תוכניות', 'Not now': 'לא עכשיו', 'Opening…': 'פותח…', 'Sending…': 'שולח…', 'Send request': 'שליחת בקשה',
  'Sending a request does not charge you.': 'שליחת בקשה לא כרוכה בחיוב.', 'Not sent. Try again.': 'לא נשלח. כדאי לנסות שוב.', 'The plan was not changed. Try again.': 'התוכנית לא שונתה. כדאי לנסות שוב.', 'Plan request': 'בקשת תוכנית', 'Nothing has been charged.': 'לא בוצע חיוב.', 'Your plan is not active yet.': 'התוכנית שלך עוד לא פעילה.', 'Add application dates': 'להוסיף תאריכי הגשה',
  'While you wait, add the date each application is due. It is free, and you get a reminder a week before.': 'בינתיים אפשר להוסיף את מועד ההגשה של כל אוניברסיטה. זה בחינם, ותגיע תזכורת שבוע לפני.', 'Your dates are in. There is nothing else you need to do until the plan is switched on; your work is saved.': 'התאריכים נקלטו. אין צורך לעשות עוד משהו עד שהתוכנית תופעל; העבודה שלך שמורה.',
  'Your work is saved.': 'העבודה שלך שמורה.', 'See the AI plan': 'לתוכנית AI', 'AI is your plan. Your story, essays and Community are open.': 'התוכנית שלך היא AI. הסיפור, החיבורים והקהילה פתוחים.',
  'Your free analysis is complete, and your work is saved.': 'הניתוח החינמי הושלם, והעבודה שלך שמורה.', 'To continue with essays, practice tests and your next steps, choose a plan.': 'כדי להמשיך לחיבורים, למבחני תרגול ולצעדים הבאים, צריך לבחור תוכנית.',
  'Your AI plan is on.': 'תוכנית ה-AI שלך פעילה.', 'Your AI + Strategy plan is on.': 'תוכנית AI + אסטרטגיה שלך פעילה.', 'Live Chat is open.': 'הצ\'אט החי פתוח.', 'We are assigning your strategist.': 'אנחנו משבצים לך אסטרטג.', 'You will see their name in Live Chat.': 'השם יופיע בצ\'אט החי.',

  // The story
  "What's the specific moment or experience that convinced you this is the right path?": 'איזה רגע או חוויה שכנעו אותך שזו הדרך הנכונה?', 'What concrete impact do you want to have in 5-10 years?': 'איזו השפעה ממשית רוצים שתהיה לך בעוד 5 עד 10 שנים?', 'Is there a gap, career pivot, or unconventional element in your background we should address?': 'יש ברקע שלך פער, שינוי כיוון או משהו לא שגרתי שכדאי להתייחס אליו?', 'What makes you distinctive compared to a typical applicant for your chosen schools?': 'מה מבדל אותך ממועמד טיפוסי לאוניברסיטאות שבחרת?',
  Draft: 'טיוטה', Confirmed: 'אושר', 'Your application story': 'סיפור ההגשה שלך', 'Where it leads': 'לאן זה מוביל', 'What proves it': 'מה מוכיח את זה', 'What they may question': 'על מה עלולים לשאול', 'Your answer:': 'התשובה שלך:',
  'Why this degree, each school and more': 'למה התואר הזה, כל אוניברסיטה ועוד', 'Why this degree and more': 'למה התואר הזה ועוד', 'Why now': 'למה עכשיו', 'For each school': 'לכל אוניברסיטה', 'Lead with': 'להוביל עם', 'Keep in the background': 'להשאיר ברקע', 'More proof': 'עוד הוכחות', 'Other questions': 'שאלות נוספות', 'Directions not chosen': 'כיוונים שלא נבחרו', 'The full draft': 'הטיוטה המלאה',
  'Yes, this is my story': 'כן, זה הסיפור שלי', 'Change something': 'לשנות משהו', 'Build your story': 'בניית הסיפור', 'Build my story': 'לבנות את הסיפור שלי', 'An earlier version of your story.': 'גרסה קודמת של הסיפור שלך.', 'Your story is ready.': 'הסיפור שלך מוכן.', 'Does it feel true?': 'זה מרגיש אמיתי?',
  'Your story is saved.': 'הסיפור שלך נשמר.', 'Your CV and essays will follow it.': 'קורות החיים והחיבורים ייבנו לפיו.', 'You can change it any time in Workspace, under Your story.': 'אפשר לשנות אותו בכל רגע באזור העבודה, תחת "הסיפור שלך".', 'You can change it any time under Your story.': 'אפשר לשנות אותו בכל רגע תחת "הסיפור שלך".',
  'I could not save your story just now.': 'לא הצלחתי לשמור את הסיפור כרגע.', 'Your draft is still here.': 'הטיוטה שלך עדיין כאן.', 'Please try again.': 'כדאי לנסות שוב.', 'Essay feedback': 'משוב על חיבור', 'Open draft': 'לפתוח טיוטה',

  // Reminders and the bell
  Reminders: 'תזכורות', Updates: 'עדכונים', 'None yet. Set one from the chat or from your next steps.': 'אין עדיין. אפשר לקבוע תזכורת מהצ\'אט או מהצעדים הבאים.', 'Due now': 'לעכשיו', 'Open in chat': 'לפתוח בצ\'אט', 'Got it': 'הבנתי', 'Document saved': 'המסמך נשמר', 'Document needs review': 'מסמך לבדיקה', 'From your plan': 'מהתוכנית שלך', 'Turn off': 'כיבוי', 'Your next step': 'הצעד הבא שלך', 'Plan request sent': 'בקשת התוכנית נשלחה',
  'Remind me later': 'להזכיר לי אחר כך', 'Remind me': 'להזכיר לי', 'End for now': 'לסיים בינתיים', 'When should I ask you again?': 'מתי לשאול אותך שוב?', 'Tomorrow after work': 'מחר אחרי העבודה', 'Tomorrow morning': 'מחר בבוקר', 'Sunday morning': 'ביום ראשון בבוקר', 'In a week': 'בעוד שבוע', 'Reminder, due now': 'תזכורת לעכשיו', 'Answer now': 'לענות עכשיו', 'Help me start': 'עזרה בהתחלה', 'Remind me tomorrow': 'להזכיר לי מחר', 'Back to our chat': 'חזרה לשיחה',

  // Progress
  Progress: 'התקדמות', 'Your progress': 'ההתקדמות שלך', 'Where you are': 'איפה עומדים', 'Key figures': 'נתונים עיקריים', 'Years of work': 'שנות עבודה', 'Team size': 'גודל הצוות', 'People you led': 'אנשים בניהולך', 'GMAT or GRE': 'GMAT או GRE', 'Your score': 'הציון שלך', 'As you shared it': 'כפי ששיתפת', 'Not shared yet': 'עוד לא שותף', 'Target schools': 'אוניברסיטאות יעד', 'On your list': 'ברשימה שלך', 'None chosen yet': 'עוד לא נבחרו',
  'Your story, checked': 'הסיפור שלך, בבדיקה', of: 'מתוך', parts: 'חלקים', Work: 'עבודה', Result: 'תוצאה', 'MBA goal': 'מטרה ל-MBA', Goal: 'מטרה', Experience: 'ניסיון', 'Missing, add it': 'חסר, להוסיף', 'Not yet': 'עוד לא', 'Next steps': 'הצעדים הבאים', 'Other to-dos': 'משימות נוספות', 
  'Path to applying': 'הדרך להגשה', 'Finish your story': 'להשלים את הסיפור', 'Round 1': 'סבב 1', 'Round 2': 'סבב 2', 'Round 3': 'סבב 3', 'Many Round 2 deadlines fall in early January.': 'הרבה מועדים של סבב 2 חלים בתחילת ינואר.', "Check each school's date now.": 'כדאי לבדוק עכשיו את התאריך של כל אוניברסיטה.', 'Dashed bars are suggestions.': 'פסים מקווקווים הם הצעות.', 'The thin line is today.': 'הקו הדק הוא היום.',
  'Your targets are set. Your strategy comes next.': 'היעדים נקבעו. עכשיו האסטרטגיה.', 'This decides which parts of your story each school sees first.': 'כך נקבע אילו חלקים מהסיפור שלך כל אוניברסיטה תראה קודם.', 'Your targets are set. Essays come next.': 'היעדים נקבעו. עכשיו החיבורים.', 'Start with the school you care about most.': 'כדאי להתחיל באוניברסיטה שהכי חשובה לך.', 'Your school list is ready. Choose your targets.': 'רשימת האוניברסיטאות מוכנה. זה הזמן לבחור יעדים.', 'Pick the few you like most. Everything after this is shaped around them.': 'לבחור את המעטות שהכי אהבת. כל מה שיבוא אחר כך ייבנה סביבן.',
  'Your strategy is set. Your CV comes next.': 'האסטרטגיה נקבעה. עכשיו קורות החיים.', 'It should tell the same story as your application.': 'הם צריכים לספר אותו סיפור כמו ההגשה.', 'Your application is taking shape.': 'ההגשה שלך מתגבשת.', 'Keep your essays and next steps moving.': 'כדאי להמשיך להתקדם עם החיבורים והצעדים הבאים.', 'Your story is complete. Schools come next.': 'הסיפור שלם. עכשיו אוניברסיטאות.', 'All four parts are in place, so a school list can be matched to who you are.': 'כל ארבעת החלקים במקום, כך שאפשר להתאים לך רשימת אוניברסיטאות.',
  'Confirm whether a standardized test is required and add a relevant test plan.': 'לבדוק אם נדרש מבחן קבלה ולהוסיף תוכנית מתאימה.', 'Confirm your strongest direct evaluator recommender and the achievement they can describe.': 'לאשר את הממליץ החזק ביותר שמכיר את העבודה שלך מקרוב, ואת ההישג שאפשר לתאר דרכו.',
  ...Object.fromEntries(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(name => [name, month(name)])),
};

const patterns = [
  [/^Good (morning|afternoon|evening), (.+)$/, (t, part, name) => `${{ morning: 'בוקר טוב', afternoon: 'צהריים טובים', evening: 'ערב טוב' }[part]}, ${name}`],
  [/^Hi(?: ([^.?!]{1,40}))?\.$/, (t, name) => `היי${name ? `, ${name}` : ''}.`],
  [/^(“.+”) (.+)$/, (t, quote, rest) => `${quote} ${t(rest)}`],
  [/^(.+) saved to Documents\.$/, (t, name) => `${name === 'Document' ? 'המסמך' : name}: נשמר במסמכים.`],
  [/^(.+) is saved but still needs review\.$/, (t, name) => `${name}: נשמר, אבל עוד צריך לבדוק אותו.`],
  [/^(.+) is available in Documents\.$/, (t, name) => `${name}: זמין במסמכים.`],
  [/^Welcome back, ([^.]+)\. This is where you stopped\.$/, (t, name) => `טוב לראות אותך שוב, ${name}. כאן עצרת.`],
  [/^Goal: university(?:, grade (\d+))?$/, (t, grade) => `המטרה: אוניברסיטה${grade ? `, כיתה ${({ 9: 'ט\'', 10: 'י\'', 11: 'י"א', 12: 'י"ב' })[grade] || grade}` : ''}`],
  [/^Goal: ([^,]+), (\w+) round$/, (t, degree, name) => `המטרה: ${t(degree)}, סבב ${month(name)}`],
  [/^Goal: ([^,]+)(?:, (.+))?$/, (t, degree, when) => `המטרה: ${t(degree)}${when ? `, ${t(when)}` : ''}`],
  [/^Now: (.+), step (\d) of (\d)$/, (t, doing, at, all) => `עכשיו: ${t(doing)}, שלב ${at} מתוך ${all}`],
  [/^(.+)\. Step (\d) of (\d)\.$/, (t, doing, at, all) => `${t(doing)}. שלב ${at} מתוך ${all}.`],
  [/^[Ff]ix note (\d+) of (\d+)$/, (t, at, all) => `לתקן את הערה ${at} מתוך ${all}`],
  [/^(\d+) unread$/, (t, count) => n(count, 'אחת שלא נקראה', 'שלא נקראו', 'שתיים שלא נקראו')],
  [/^Reminders: (\d+) due, (\d+) coming up(?:, (\d+) new updates)?$/, (t, due, soon, news) => `תזכורות: ${due} לעכשיו, ${soon} בקרוב${news ? `, ${updates(news)}` : ''}`],
  [/^Reminder set: (.+)\. You can turn it off in the bell\.$/, (t, when) => `נקבעה תזכורת: ${t(when)}. אפשר לכבות אותה בפעמון.`],
  [/^(Today|Tomorrow), (\d+:\d+)$/, (t, which, time) => `${which === 'Today' ? 'היום' : 'מחר'}, ${time}`],
  [/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d+:\d+)$/, (t, name, time) => `${month(name)}, ${time}`],
  [new RegExp(`^(\\d{1,2} (?:${M}))( \\d{4})?(, \\d+:\\d+)?$`), (t, date, year, time) => `${day(date)}${year || ''}${time || ''}`],
  [new RegExp(`^By (\\d{1,2} (?:${M}))$`), (t, date) => `עד ${day(date)}`],
  [new RegExp(`^Reminder (\\d{1,2} (?:${M}))\\.$`), (t, date) => `תזכורת: ${day(date)}.`],
  [new RegExp(`^: (${M})(?: to (${M}))?$`), (t, from, to) => `: ${month(from)}${to ? ` עד ${month(to)}` : ''}`],
  [/^Request sent on (.+?)\. Your plan is not active yet\.( Nothing has been charged\.)?$/, (t, date, none) => `הבקשה נשלחה ${pre('ב', day(date))}. התוכנית שלך עוד לא פעילה.${none ? ' לא בוצע חיוב.' : ''}`],
  [/^We'll send this with (.+)\.$/, (t, email) => `נשלח את זה עם הכתובת ${email}.`],
  [/^Your strategist is (.+)\.$/, (t, name) => `האסטרטג שלך: ${name}.`],
  [/^Text read from (.+)$/, (t, file) => `טקסט שנקרא מתוך ${file}`],
  [/^Reading (\S.*\.\w{2,5})$/, (t, file) => `קוראים את ${file}`],
  [/^We could not read (.+) this time\.$/, (t, file) => `הפעם לא הצלחנו לקרוא את ${file}.`],
  [/^We could not read (.+)\. Choose it again, or another file\.$/, (t, file) => `לא הצלחנו לקרוא את ${file}. אפשר לבחור אותו שוב, או קובץ אחר.`],
  [/^(\S.*\.\w{2,5}) was not read\.$/, (t, file) => `הקובץ ${file} לא נקרא.`],
  [/^Strongest so far: (.+)\.$/, (t, what) => `הכי חזק עד עכשיו: ${t(what)}.`],
  [/^First gap: (.+)\.$/, (t, what) => `הפער הראשון: ${t(what)}.`],
  [/^You said "(.+)"\. Add the role and the sector you want\.$/, (t, goal) => `אמרת "${t(goal)}". כדאי להוסיף את התפקיד והתחום הרצויים.`],
  [/^Fit (\d+)$/, (t, fit) => `התאמה ${fit}`],
  [/^Admits ([\d.]+)%$/, (t, rate) => `שיעור קבלה ${rate}%`],
  [/^Essay (\d+) words?$/, (t, count) => `חיבור: ${n(count, 'מילה אחת', 'מילים', 'שתי מילים')}`],
  [/^See all (\d+)$/, (t, count) => `להציג את כל ה-${count}`],
  [/^Save (\d+) schools?$/, (t, count) => `לשמור ${schools(count)}`],
  [/^Outside (.+)$/, (t, place) => `מחוץ ${pre('ל', t(place))}`],
  [/^Not in (.+)$/, (t, place) => `לא ${pre('ב', t(place))}`],
  [/^Search for schools in (.+)$/, (t, place) => `לחפש אוניברסיטאות ${pre('ב', t(place))}`],
  [/^None of the suggested schools is in (.+?)\.$/, (t, place) => `אף אחת מהאוניברסיטאות שהוצעו לא ${pre('ב', t(place))}.`],
  [/^(\d+) suggested schools? (?:is|are) not in (.+), so (?:it is|they are) left off\.$/, (t, count, place) => (count === '1' ? `אוניברסיטה אחת שהוצעה לא ${pre('ב', t(place))}, ולכן היא לא מוצגת.` : `${schools(count)} שהוצעו לא ${pre('ב', t(place))}, ולכן הן לא מוצגות.`)],
  [/^(\d+) schools? in a country you ruled out (?:is|are) not shown\.$/, (t, count) => (count === '1' ? 'אוניברסיטה אחת במדינה שפסלת לא מוצגת.' : `${schools(count)} במדינות שפסלת לא מוצגות.`)],
  [/^Only (\d+) schools? came through\.$/, (t, count) => (count === '1' ? 'הגיעה רק אוניברסיטה אחת.' : `הגיעו רק ${schools(count)}.`)],
  [/^Admit rate from (.+)$/, (t, source) => `שיעור הקבלה לפי ${source === 'the school' ? 'האוניברסיטה' : source}`],
  [/^(Add|Added) (?!date\b|the\b|your\b|a\b|any\b|one\b)(.+)$/, (t, state, name) => `${state === 'Add' ? 'להוסיף את' : 'נוספה:'} ${name}`],
  [/^Add date for (.+)$/, (t, name) => `הוספת תאריך ${pre('ל', name)}`],
  [/^Due date for (.+)$/, (t, name) => `מועד אחרון ${pre('ל', name)}`],
  [/^Change the date for (.+), (\d.+)$/, (t, name, date) => `שינוי התאריך של ${name}, ${t(date)}`],
  [/^Your next message goes into your (.+) essay\.$/, (t, school) => `ההודעה הבאה שלך תיכנס לחיבור ${pre('ל', school)}.`],
  [/^Sent on (\d+ [A-Z][a-z]+)$/, (t, at) => `נשלחה ${pre('ב', day(at))}`],
  [/^(\d+) days?$/, (t, count) => n(count, 'יום אחד', 'ימים', 'יומיים')],
  [/^(an?) (GMAT|GRE|LSAT|MCAT|SAT|ACT|IELTS|TOEFL) score( and a confirmed recommender)?(\.?)$/, (t, a, test, who, end) => `ציון ${test}${who ? ' וממליץ מאושר' : ''}${end}`],
  [/^My schools: (.+)\.$/, (t, names) => `האוניברסיטאות שלי: ${names}.`],
  [/^(?:Start here: )tell me in a few lines about the moment that made you want ([^.]+)\.$/, (t, what) => `כדאי להתחיל כאן: אשמח לשמוע בכמה שורות על הרגע שגרם לך לרצות ${{ "an Executive MBA": "ללמוד ל-Executive MBA", "an LLM": "ללמוד ל-LLM", "to study law": "ללמוד משפטים", "a master's": "ללמוד לתואר שני", "a public policy master's": "ללמוד לתואר שני במדיניות ציבורית", "to study medicine": "ללמוד רפואה", "a PhD": "ללמוד לדוקטורט", 'an MBA': 'ללמוד ל-MBA', 'this degree': 'את התואר הזה', consulting: 'לעסוק בייעוץ', 'product or tech': 'לעסוק במוצר או בטכנולוגיה', 'finance or investing': 'לעסוק בפיננסים או בהשקעות', 'your own company': 'להקים חברה משלך' }[what] || what}.`],
  [/^Let's write your (MBA|application) story\.$/, (t, kind) => (kind === 'MBA' ? 'בואו נכתוב את הסיפור שלך ל-MBA.' : 'בואו נכתוב את סיפור ההגשה שלך.')],
  [/^You told me: (“.+”)$/, (t, said) => `סיפרת לי: ${said}`],
  [/^Your story is updated \(version (\d+)\)\.$/, (t, version) => `הסיפור שלך עודכן (גרסה ${version}).`],
  [/^Feedback on your (.*?)\s*essay: (\d+) notes?(?:, (\d+) to look at)?$/, (t, school, count, open) => `משוב על החיבור${school ? ` ${pre('ל', school)}` : ' שלך'}: ${notes(count)}${open ? `, ${open} לבדיקה` : ''}`],
  [/^Feedback on your (.*?)\s*draft: (\d+) notes?(?:, (\d+) to look at)?$/, (t, school, count, open) => `משוב על הטיוטה${school ? ` ${pre('ל', school)}` : ' שלך'}: ${notes(count)}${open ? `, ${open} לבדיקה` : ''}`],
  [/^Add this to your story: (.+)$/, (t, what) => `להוסיף לסיפור שלך: ${t(what)}`],
  [/^(Mark as done|Mark as not done|Remind me|Turn off): (.+)$/, (t, act, what) => `${{ 'Mark as done': 'לסמן כבוצע', 'Mark as not done': 'לסמן כלא בוצע', 'Remind me': 'להזכיר לי', 'Turn off': 'כיבוי' }[act]}: ${t(what)}`],
  [/^([^:]{2,30}): missing\. Add in chat$/, (t, what) => `${t(what)}: חסר. להוסיף בצ'אט`],
  [/^([^:]{2,30}): (.+)\. Change in chat$/, (t, what, value) => `${t(what)}: ${t(value)}. לשנות בצ'אט`],
];

export default { code: 'he', dir: 'rtl', words: { ...catalog.words, ...wishes.words, ...pageWords, ...words }, patterns: [...catalog.patterns, ...wishes.patterns, ...patterns, ...pagePatterns] };
