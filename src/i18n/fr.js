// French. This file has the Advisor screen: menu, goal line, chat, cards,
// Progress and bell. The other screens are in fr-pages.js.
import { patterns as pagePatterns, words as pageWords } from './fr-pages.js';
import { fr as wishes } from './wishes.js';
import { fr as catalog } from './catalog.js';

const MONTHS = { January: 'janvier', February: 'février', March: 'mars', April: 'avril', May: 'mai', June: 'juin', July: 'juillet', August: 'août', September: 'septembre', October: 'octobre', November: 'novembre', December: 'décembre',
  Jan: 'janv.', Feb: 'févr.', Mar: 'mars', Apr: 'avr.', Jun: 'juin', Jul: 'juil.', Aug: 'août', Sep: 'sept.', Sept: 'sept.', Oct: 'oct.', Nov: 'nov.', Dec: 'déc.',
  Monday: 'Lundi', Tuesday: 'Mardi', Wednesday: 'Mercredi', Thursday: 'Jeudi', Friday: 'Vendredi', Saturday: 'Samedi', Sunday: 'Dimanche' };
const month = text => MONTHS[text] || text;
const day = text => String(text).replace(/^(\d+) ([A-Z][a-z]+)/, (_, number, name) => `${number === '1' ? '1er' : number} ${month(name)}`);
const low = text => (/^[A-ZÀÂÇÉÈÊÎÔÛ]{2}/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));
const n = (count, one, many) => `${count} ${Number(count) < 2 ? one : many}`;
// "de mai", but "d’avril".
const of = word => (/^[aeiouàâéèêîôû]/i.test(word) ? `d’${word}` : `de ${word}`);
const at = exam => (/^[AEIOU]/i.test(exam) ? `à l’${exam}` : `au ${exam}`);
const IN = { USA: 'aux États-Unis', US: 'aux États-Unis', UK: 'au Royaume-Uni', Europe: 'en Europe', Canada: 'au Canada', France: 'en France', Germany: 'en Allemagne', Spain: 'en Espagne', Italy: 'en Italie', Netherlands: 'aux Pays-Bas', Switzerland: 'en Suisse', Belgium: 'en Belgique',
  Sweden: 'en Suède', Denmark: 'au Danemark', Norway: 'en Norvège', Finland: 'en Finlande', Ireland: 'en Irlande', Portugal: 'au Portugal', Austria: 'en Autriche', Poland: 'en Pologne', Israel: 'en Israël', India: 'en Inde', China: 'en Chine', Japan: 'au Japon', 'South Korea': 'en Corée du Sud', Singapore: 'à Singapour',
  'Hong Kong': 'à Hong Kong', UAE: 'aux Émirats arabes unis', Australia: 'en Australie', 'New Zealand': 'en Nouvelle-Zélande', Brazil: 'au Brésil', Mexico: 'au Mexique', Argentina: 'en Argentine', Chile: 'au Chili', 'South Africa': 'en Afrique du Sud', Kenya: 'au Kenya', Nigeria: 'au Nigeria', Egypt: 'en Égypte',
  Turkey: 'en Turquie', 'Saudi Arabia': 'en Arabie saoudite', Qatar: 'au Qatar', Scotland: 'en Écosse', Asia: 'en Asie', Africa: 'en Afrique', 'Latin America': 'en Amérique latine', 'South America': 'en Amérique du Sud', 'North America': 'en Amérique du Nord', 'Middle East': 'au Moyen-Orient', Scandinavia: 'en Scandinavie', Oceania: 'en Océanie', 'Southeast Asia': 'en Asie du Sud-Est' };
// "USA, UK and Europe" becomes "aux États-Unis, au Royaume-Uni et en Europe".
const inPlaces = text => text.split(/(, | and | or )/).map((part, i) => (i % 2 ? { ', ': ', ', ' and ': ' et ', ' or ': ' ou ' }[part] : IN[part] || `à ${part}`)).join('');
const elsewhere = text => `Ailleurs ${/^[aàe]/i.test(inPlaces(text)) ? 'qu’' : 'que '}${inPlaces(text)}`;
const M = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec';

const words = {
  // Menu and account
  Dashboard: 'Accueil', Advisor: 'Conseiller', Workspace: 'Ton travail', Community: 'Communauté', 'Live Chat': 'Chat en direct', Requested: 'Demandé',
  'AI plan': 'Formule IA', 'AI + Strategy': 'IA + Stratégie', 'AI + Strategy plan': 'Formule IA + Stratégie', 'Free plan': 'Formule gratuite', Free: 'Gratuit', AI: 'IA',
  'See plans': 'Voir les formules', 'Request sent': 'Demande envoyée', 'Main menu': 'Menu principal', Menu: 'Menu', 'Account menu': 'Menu du compte',
  'Settings and billing': 'Réglages et paiement', Help: 'Aide', Language: 'Langue', 'New session': 'Nouvelle session', 'Sign out': 'Se déconnecter', 'Start new': 'Recommencer', Cancel: 'Annuler', Close: 'Fermer',
  'Start a new chat? Your CV, result, school list and essays are kept.': 'Lancer un nouveau chat ? Ton CV, ton résultat, ta liste d’écoles et tes essais sont conservés.',
  'Start a new session? This deletes your chat, profile, result, school list, documents, essays, tasks and reminders. It cannot be undone.': 'Lancer une nouvelle session ? Cela supprime ton chat, ton profil, ton résultat, ta liste d’écoles, tes documents, tes essais, tes tâches et tes rappels. C’est irréversible.',

  // School bubbles, the school panel and the essay beside the chat
  Chat: 'Chat', 'My schools': 'Mes écoles', 'My story': 'Mon histoire', Files: 'Fichiers', 'My progress': 'Mes progrès', Settings: 'Réglages', School: 'École',
  date: 'date', day: 'jour', days: 'jours', past: 'passée', Sent: 'Envoyée', 'Date passed': 'Date passée', 'Due date': 'Date limite',
  'Check it on the school’s site': 'Vérifie-la sur le site de l’école', 'It is on the school’s site': 'Elle est sur le site de l’école',
  'Add it once, for every school': 'Ajoute-le une fois pour toutes les écoles', 'Shared by all your schools': 'Commun à toutes tes écoles', 'Opens with the AI plan': 'S’ouvre avec la formule IA', 'Why you, and why now': 'Pourquoi toi, et pourquoi maintenant',
  Essay: 'Essai', essay: '(essai)', Recommenders: 'Recommandants', 'Everyone said yes': 'Tout le monde a dit oui', 'Tap when everyone has said yes': 'Touche quand tout le monde a dit oui',
  'Send it': 'L’envoyer', 'Tap when your application is in': 'Touche quand ta candidature est envoyée', 'Change my schools': 'Changer mes écoles', 'Back to the school': 'Retour à l’école',
  'Draft written. Feedback is next': 'Brouillon écrit. Place aux retours', 'Every note looked at': 'Toutes les remarques vues', 'Not saved. Try again.': 'Non enregistré. Réessaie.',
  Answered: 'Répondu', 'Added to your draft, in your words.': 'Ajouté à ton brouillon, avec tes mots.',
  'Your next message goes into your essay.': 'Ton prochain message ira dans ton essai.', 'Okay. Your essay stays as it is.': 'D’accord. Ton essai reste tel quel.',
  'What would you say there? Tell me like you would tell a friend.': 'Que dirais-tu à cet endroit ? Raconte-moi comme à un ami.', 'What would you say there?': 'Que dirais-tu à cet endroit ?', 'Tell me like you would tell a friend.': 'Raconte-moi comme à un ami.',
  'It is in your essay, in your words. Read it once in place and change anything you like.': 'C’est dans ton essai, avec tes mots. Relis-le à sa place et change ce que tu veux.',

  // Goal line and next step
  'Know where you stand': 'Savoir où tu en es', 'Choose schools': 'Choisir les écoles', 'Your story': 'Ton histoire', Essays: 'Essais', 'Ready to apply': 'Prêt à candidater',
  'Explore directions': 'Explorer des pistes', 'Try one out': 'En tester une', 'Choose your direction': 'Choisir ta voie',
  Done: 'Fait', Now: 'Maintenant', Next: 'Ensuite', Later: 'Plus tard', Today: 'Aujourd’hui',
  'Set your goal: what are you applying for?': 'Fixe ton objectif : à quoi candidates-tu ?', 'Goal: find your career direction': 'Objectif : trouver ta voie professionnelle',
  'Say what you are applying for': 'Dis à quoi tu candidates', 'Add your CV or background': 'Ajoute ton CV ou ton parcours', 'Get your analysis': 'Obtiens ton analyse', 'Answer the last questions': 'Réponds aux dernières questions',
  'Your plan request is sent': 'Ta demande de formule est envoyée', 'Choose your plan': 'Choisis ta formule', 'Send your plan request': 'Envoie ta demande de formule', 'Explore a direction with your advisor': 'Explore une piste avec ton conseiller',
  'Name a country or your own schools': 'Cite un pays ou tes propres écoles', 'Search for schools once more': 'Relance la recherche d’écoles', 'Get your school list': 'Obtiens ta liste d’écoles', 'Choose 3 to 5 schools': 'Choisis 3 à 5 écoles',
  'Check your story': 'Vérifie ton histoire', 'Write your MBA story': 'Écris ton histoire pour le MBA', 'Write your application story': 'Écris l’histoire de ta candidature', 'Add your CV': 'Ajoute ton CV', 'Start your first essay': 'Commence ton premier essai', 'Practise an interview': 'Entraîne-toi à l’entretien',
  'Keep testing your direction': 'Continue à tester ta voie', 'Check your dates and send your applications': 'Vérifie tes dates et envoie tes candidatures',

  // The first questions and their answers
  'What are you applying for?': 'À quoi candidates-tu ?', "Another master's degree": 'Un autre master', 'PhD or doctorate': 'Doctorat', Undergraduate: 'Licence', 'Career direction': 'Orientation professionnelle',
  "Send me your CV and I'll show you where you stand.": 'Envoie-moi ton CV et je te montre où tu en es.', 'Upload my CV': 'Envoyer mon CV', "I don't have a CV": 'Je n’ai pas de CV', 'My CV': 'Mon CV',
  'PDF or Word': 'PDF ou Word', '. Drop it here, or choose it.': '. Dépose-le ici ou choisis-le.', 'Choose file': 'Choisir un fichier', 'Your CV file': 'Ton fichier CV',
  'What do you want to do right after the program?': 'Que veux-tu faire juste après le programme ?', Consulting: 'Conseil', 'Product or tech': 'Produit ou tech', 'Finance or investing': 'Finance ou investissement', 'My own company': 'Ma propre entreprise',
  'Where do you want to study?': 'Où veux-tu étudier ?', USA: 'États-Unis', UK: 'Royaume-Uni', Europe: 'Europe', 'Open to anywhere': 'N’importe où',
  'When do you want to apply?': 'Quand veux-tu candidater ?', 'This round (January)': 'Cette vague (janvier)', 'Next autumn': 'L’automne prochain', 'This spring (Round 3)': 'Ce printemps (vague 3)', 'This autumn': 'Cet automne', 'Not sure yet': 'Je ne sais pas encore', "I'm not sure yet.": 'Je ne sais pas encore.',
  'What is your job now?': 'Quel est ton travail actuel ?', 'How long have you worked?': 'Depuis combien de temps travailles-tu ?', 'Under 2 years': 'Moins de 2 ans', '2 to 4 years': '2 à 4 ans', '5 to 7 years': '5 à 7 ans', '8 years or more': '8 ans ou plus', 'What is one thing you are proud of at work?': 'De quoi es-tu fier au travail ?',
  'I can come to that after these questions.': 'On pourra y revenir après ces questions.', 'I need a number of years, like “6”, or one of these.': 'Il me faut un nombre d’années, comme « 6 », ou l’un de ces choix.', 'A few words are enough, or choose “Not sure yet”.': 'Quelques mots suffisent, ou choisis « Je ne sais pas encore ».',
  'Should I recommend schools, or do you have some in mind?': 'Je te recommande des écoles ou tu en as déjà en tête ?',

  // The message box
  'Conversation with your AI advisor': 'Conversation avec ton conseiller IA', 'Answer in your own words': 'Réponds avec tes mots', 'Ask, or tell me what changed': 'Pose ta question ou dis ce qui a changé', 'Type your answer': 'Écris ta réponse', 'Send message': 'Envoyer le message', Stop: 'Arrêter',
  'Ask a question, or add your CV to start.': 'Pose une question ou ajoute ton CV pour commencer.',
  'Saved to your account.': 'Enregistré sur ton compte.', 'Saving…': 'Enregistrement…', 'Not saved yet. Trying again.': 'Pas encore enregistré. Nouvel essai.', 'Your Pathway team can read this chat.': 'Ton équipe Pathway peut lire ce chat.', 'Loading your account…': 'Chargement de ton compte…',

  // Waiting, and what to do when it did not work
  'Reading your CV': 'Lecture de ton CV', 'Reading your draft': 'Lecture de ton brouillon', 'Building your school list': 'Préparation de ta liste d’écoles', Thinking: 'Réflexion', 'Writing a reply': 'Rédaction d’une réponse',
  'Your CV is saved': 'Ton CV est enregistré', 'Saving your CV': 'Enregistrement de ton CV', 'Reading your background': 'Lecture de ton parcours', 'Writing notes on your draft': 'Rédaction de remarques sur ton brouillon', 'Matching schools to your profile': 'Recherche d’écoles selon ton profil',
  'You can keep writing. Your text is not changed.': 'Tu peux continuer à écrire. Ton texte ne change pas.', 'This can take a few minutes.': 'Cela peut prendre quelques minutes.', 'This can take a minute or more.': 'Cela peut prendre une minute ou plus.', 'Only part of your CV was read. Check the result, or paste the rest.': 'Seule une partie de ton CV a été lue. Vérifie le résultat ou colle le reste.',
  'Still working.': 'On y travaille encore.', 'Your CV is saved, so nothing is lost if you reload.': 'Ton CV est enregistré, tu ne perds rien si tu recharges.', 'Taking longer than usual.': 'C’est plus long que d’habitude.',
  'Try again': 'Réessayer', 'Keep waiting': 'Attendre encore', 'Send again': 'Renvoyer', 'Ask for the rest': 'Demander la suite', 'This answer was cut short.': 'Cette réponse a été coupée.', 'Paste the text': 'Coller le texte', 'Choose another file': 'Choisir un autre fichier', 'Choose your file again': 'Choisis ton fichier à nouveau', 'Answer three questions instead': 'Répondre à trois questions',
  'Sign in again': 'Se reconnecter', 'Contact us': 'Nous contacter', 'You are signed out.': 'Tu es déconnecté.', 'Stopped. Your draft is unchanged.': 'Arrêté. Ton brouillon n’a pas changé.', 'The feedback did not come through. Your draft is unchanged.': 'Les retours ne sont pas arrivés. Ton brouillon n’a pas changé.', 'Stopped. Your message is kept.': 'Arrêté. Ton message est conservé.',
  "I couldn't finish reading your CV.": 'Je n’ai pas pu finir de lire ton CV.', 'It is saved.': 'Il est enregistré.', "I couldn't build your school list. Your profile is saved.": 'Je n’ai pas pu préparer ta liste d’écoles. Ton profil est enregistré.', "I couldn't build a new school list. Your earlier list is unchanged.": 'Je n’ai pas pu préparer de nouvelle liste. L’ancienne n’a pas changé.', 'Your message did not get a reply. It is kept.': 'Ton message n’a pas reçu de réponse. Il est conservé.',
  'No feedback this time. Your draft is unchanged.': 'Pas de retours cette fois. Ton brouillon n’a pas changé.', 'Your CV was not checked.': 'Ton CV n’a pas été vérifié.', 'Your school list was not built.': 'Ta liste d’écoles n’a pas été préparée.', 'Your message was not answered.': 'Ton message n’a pas eu de réponse.', 'Generate my school list': 'Préparer ma liste d’écoles',

  // The result
  'Main insight': 'L’essentiel', 'Where you stand today': 'Où tu en es aujourd’hui', 'From your CV': 'D’après ton CV', 'From your answers': 'D’après tes réponses', Strong: 'Points forts', 'To work on': 'À travailler',
  'Work experience': 'Expérience professionnelle', Leadership: 'Leadership', 'Growth in your role': 'Évolution dans ton poste', Results: 'Résultats', 'Test score': 'Score au test', Studies: 'Études', 'Your goal': 'Ton objectif', Recommenders: 'Recommandants', 'International experience': 'Expérience internationale', 'Outside work': 'Hors du travail', Research: 'Recherche', 'Room to grow': 'Marge de progression', 'What sets you apart': 'Ce qui te distingue', 'Why this degree': 'Pourquoi ce diplôme',
  'Say what your role is and what you own': 'Dis quel est ton rôle et de quoi tu es responsable', 'Add one example with what changed': 'Ajoute un exemple de ce qui a changé', 'Say how your role has grown': 'Dis comment ton rôle a évolué', 'Add a result with a number': 'Ajoute un résultat chiffré', 'Add your grades and studies': 'Ajoute tes notes et tes études', 'Add your score, or the date your test is booked': 'Ajoute ton score ou la date de ton test', 'Say why this degree and why now': 'Dis pourquoi ce diplôme et pourquoi maintenant', 'Name the role you want afterwards': 'Dis quel poste tu veux ensuite', 'Name who will recommend you': 'Dis qui te recommandera', 'Add any work or study across countries': 'Ajoute un travail ou des études à l’international', 'Add something you do outside work': 'Ajoute une activité hors du travail', 'Add research or project work': 'Ajoute une recherche ou un projet',
  'This is guidance, not a prediction of admission.': 'C’est un repère, pas une prédiction d’admission.', 'Schools come first: which gap matters most depends on where you apply.': 'Les écoles d’abord : le manque qui compte le plus dépend de l’endroit où tu candidates.',
  'Show schools': 'Voir les écoles', 'I have schools in mind': 'J’ai des écoles en tête', 'Something is wrong here': 'Il y a une erreur ici', 'Recommend schools for me': 'Recommande-moi des écoles',
  'Your analysis is ready.': 'Ton analyse est prête.', 'Do you want me to recommend schools, or do you have some in mind?': 'Tu veux que je te recommande des écoles ou tu en as déjà en tête ?', 'Your analysis is updated. Your schools are kept.': 'Ton analyse est à jour. Tes écoles sont conservées.', 'Do you already have specific schools, or do you want recommendations?': 'Tu as déjà des écoles précises ou tu veux des recommandations ?',
  'One thing to try this week: talk to someone who does work you are curious about, and note what you liked.': 'À essayer cette semaine : parle à quelqu’un dont le métier t’intrigue et note ce qui t’a plu.',

  // Schools
  'Schools to start with': 'Des écoles pour commencer', 'Your schools': 'Tes écoles', 'Still to work on for most:': 'Encore à travailler pour la plupart :', 'Strong Fit': 'Très adaptée', Possible: 'Possible', Stretch: 'Ambitieuse', Add: 'Ajouter', Added: 'Ajoutée', Helps: 'Atouts',
  'Pick 3 to 5.': 'Choisis-en 3 à 5.', 'Fit compares your profile with each school; it is not your chance of admission.': 'L’affinité compare ton profil à chaque école ; ce n’est pas ta chance d’admission.', 'Show fewer': 'Voir moins', 'Add at least one school': 'Ajoute au moins une école',
  'Your matched schools are ready.': 'Tes écoles sont prêtes.', 'Your target schools are saved.': 'Tes écoles sont enregistrées.', 'Add date': 'Ajouter la date', 'Add the date each application is due, and you get a reminder a week before.': 'Ajoute la date limite de chaque candidature et tu recevras un rappel une semaine avant.', Change: 'Modifier', 'See example essay feedback': 'Voir un exemple de retours', 'Write an essay': 'Écrire un essai',
  'In a country you ruled out': 'Dans un pays que tu as écarté', 'Not on your current list': 'Pas dans ta liste actuelle', 'Location not confirmed': 'Lieu non confirmé', 'Official figures for this program are not verified yet.': 'Les chiffres officiels de ce programme ne sont pas encore vérifiés.',
  'This list was made before you changed your countries.': 'Cette liste date d’avant ton changement de pays.', 'Build a new list': 'Refaire une liste', 'Hide them': 'Les masquer', 'Show them': 'Les afficher', 'Get the rest': 'Obtenir la suite', 'Hide the others': 'Masquer les autres', 'Show the others': 'Voir les autres', 'I searched again and found none.': 'J’ai relancé la recherche, sans rien trouver.',
  Save: 'Enregistrer', 'Remove date': 'Retirer la date', 'Remove reminder': 'Retirer le rappel', 'No reminder for this date.': 'Pas de rappel pour cette date.', 'A reminder is set 7 days before.': 'Un rappel est prévu 7 jours avant.', Passed: 'Passée', 'The date was not saved.': 'La date n’a pas été enregistrée.',
  'a confirmed recommender': 'un recommandant confirmé', 'No recommender confirmed yet': 'Aucun recommandant confirmé', 'GMAT score': 'Score au GMAT',

  // The plan
  'With the plan you start on your MBA story: why each school should believe your goal.': 'Avec la formule, tu commences ton histoire pour le MBA : pourquoi chaque école doit croire en ton objectif.', 'With the plan you start on your application story: why each school should believe your goal.': 'Avec la formule, tu commences l’histoire de ta candidature : pourquoi chaque école doit croire en ton objectif.',
  'AI plan: $150 one-time, 3 months of access.': 'Formule IA : 150 $ en une fois, 3 mois d’accès.', 'Everything in Free': 'Tout ce qu’inclut la formule gratuite', 'AI guidance after your analysis': 'Conseils de l’IA après ton analyse', 'CV and essay feedback and rewrites': 'Retours et réécritures pour ton CV et tes essais', 'Practice questions for admission tests': 'Questions d’entraînement aux tests d’admission', 'Scholarship suggestions': 'Idées de bourses', 'Community with others applying to your schools': 'Communauté avec ceux qui visent les mêmes écoles',
  'It opens at once.': 'Ça s’ouvre aussitôt.', 'Nothing is charged now.': 'Rien n’est facturé pour l’instant.', 'Our team contacts you about payment.': 'Notre équipe te contactera pour le paiement.', 'Choose AI plan': 'Choisir la formule IA', 'Request AI plan': 'Demander la formule IA', 'Compare plans': 'Comparer les formules', 'Not now': 'Pas maintenant', 'Opening…': 'Ouverture…', 'Sending…': 'Envoi…', 'Send request': 'Envoyer la demande',
  'Sending a request does not charge you.': 'Envoyer une demande ne te coûte rien.', 'Not sent. Try again.': 'Non envoyé. Réessaie.', 'The plan was not changed. Try again.': 'La formule n’a pas changé. Réessaie.', 'Plan request': 'Demande de formule', 'Nothing has been charged.': 'Rien n’a été facturé.', 'Your plan is not active yet.': 'Ta formule n’est pas encore active.', 'Add application dates': 'Ajouter les dates limites',
  'While you wait, add the date each application is due. It is free, and you get a reminder a week before.': 'En attendant, ajoute la date limite de chaque candidature. C’est gratuit et tu recevras un rappel une semaine avant.', 'Your dates are in. There is nothing else you need to do until the plan is switched on; your work is saved.': 'Tes dates sont là. Tu n’as rien d’autre à faire avant l’activation de la formule ; ton travail est enregistré.',
  'Your work is saved.': 'Ton travail est enregistré.', 'See the AI plan': 'Voir la formule IA', 'AI is your plan. Your story, essays and Community are open.': 'Ta formule est IA. Ton histoire, les essais et la Communauté sont ouverts.',
  'Your free analysis is complete, and your work is saved.': 'Ton analyse gratuite est terminée et ton travail est enregistré.', 'To continue with essays, practice tests and your next steps, choose a plan.': 'Pour continuer avec les essais, les tests d’entraînement et tes prochaines étapes, choisis une formule.',
  'Your AI plan is on.': 'Ta formule IA est active.', 'Your AI + Strategy plan is on.': 'Ta formule IA + Stratégie est active.', 'Live Chat is open.': 'Le chat en direct est ouvert.', 'We are assigning your strategist.': 'Nous choisissons ton stratège.', 'You will see their name in Live Chat.': 'Son nom s’affichera dans le chat en direct.',

  // The story
  "What's the specific moment or experience that convinced you this is the right path?": 'Quel moment ou quelle expérience précise t’a convaincu que c’est la bonne voie ?', 'What concrete impact do you want to have in 5-10 years?': 'Quel impact concret veux-tu avoir dans 5 à 10 ans ?', 'Is there a gap, career pivot, or unconventional element in your background we should address?': 'Y a-t-il une pause, un changement de carrière ou un élément inhabituel dans ton parcours à expliquer ?', 'What makes you distinctive compared to a typical applicant for your chosen schools?': 'Qu’est-ce qui te distingue d’un candidat type à tes écoles ?',
  Draft: 'Brouillon', Confirmed: 'Confirmée', 'Your application story': 'L’histoire de ta candidature', 'Where it leads': 'Où elle mène', 'What proves it': 'Ce qui le prouve', 'What they may question': 'Ce qu’on pourrait te demander', 'Your answer:': 'Ta réponse :',
  'Why this degree, each school and more': 'Pourquoi ce diplôme, chaque école et plus', 'Why this degree and more': 'Pourquoi ce diplôme et plus', 'Why now': 'Pourquoi maintenant', 'For each school': 'Pour chaque école', 'Lead with': 'Mets en avant', 'Keep in the background': 'Garde en arrière-plan', 'More proof': 'Plus de preuves', 'Other questions': 'Autres questions', 'Directions not chosen': 'Pistes écartées', 'The full draft': 'Le texte complet',
  'Yes, this is my story': 'Oui, c’est mon histoire', 'Change something': 'Changer quelque chose', 'Build your story': 'Crée ton histoire', 'Build my story': 'Créer mon histoire', 'An earlier version of your story.': 'Une ancienne version de ton histoire.', 'Your story is ready.': 'Ton histoire est prête.', 'Does it feel true?': 'Ça te ressemble ?',
  'Your story is saved.': 'Ton histoire est enregistrée.', 'Your CV and essays will follow it.': 'Ton CV et tes essais la suivront.', 'You can change it any time in Workspace, under Your story.': 'Tu peux la modifier quand tu veux dans Ton travail, sous Ton histoire.', 'You can change it any time under Your story.': 'Tu peux la modifier quand tu veux sous Ton histoire.',
  'I could not save your story just now.': 'Je n’ai pas pu enregistrer ton histoire à l’instant.', 'Your draft is still here.': 'Ton brouillon est toujours là.', 'Please try again.': 'Réessaie.', 'Essay feedback': 'Retours sur l’essai', 'Open draft': 'Ouvrir le brouillon',

  // Reminders and the bell
  Reminders: 'Rappels', Updates: 'Nouveautés', 'None yet. Set one from the chat or from your next steps.': 'Aucun pour l’instant. Crées-en un depuis le chat ou tes prochaines étapes.', 'Due now': 'À faire maintenant', 'Open in chat': 'Ouvrir dans le chat', 'Got it': 'Compris', 'Document saved': 'Document enregistré', 'Document needs review': 'Document à vérifier', 'From your plan': 'De ton plan', 'Turn off': 'Désactiver', 'Your next step': 'Ta prochaine étape', 'Plan request sent': 'Demande de formule envoyée',
  'Remind me later': 'Me le rappeler plus tard', 'Remind me': 'Me le rappeler', 'End for now': 'Arrêter pour l’instant', 'When should I ask you again?': 'Quand dois-je te le redemander ?', 'Tomorrow after work': 'Demain après le travail', 'Tomorrow morning': 'Demain matin', 'Sunday morning': 'Dimanche matin', 'In a week': 'Dans une semaine', 'Reminder, due now': 'Rappel, à faire maintenant', 'Answer now': 'Répondre', 'Help me start': 'Aide-moi à démarrer', 'Remind me tomorrow': 'Me le rappeler demain', 'Back to our chat': 'Retour à notre chat',

  // Progress
  Progress: 'Progrès', 'Your progress': 'Tes progrès', 'Where you are': 'Où tu en es', 'Key figures': 'Chiffres clés', 'Years of work': 'Années de travail', 'Team size': 'Taille de l’équipe', 'People you led': 'Personnes encadrées', 'GMAT or GRE': 'GMAT ou GRE', 'Your score': 'Ton score', 'As you shared it': 'Comme tu l’as dit', 'Not shared yet': 'Pas encore indiqué', 'Target schools': 'Écoles visées', 'On your list': 'Dans ta liste', 'None chosen yet': 'Aucune choisie',
  'Your story, checked': 'Ton histoire, vérifiée', of: 'sur', parts: 'parties', Work: 'Travail', Result: 'Résultat', 'MBA goal': 'Objectif MBA', Goal: 'Objectif', Experience: 'Expérience', 'Missing, add it': 'Manquant, ajoute-le', 'Not yet': 'Pas encore', 'Next steps': 'Prochaines étapes', 'Other to-dos': 'Autres tâches', 
  'Path to applying': 'Le chemin jusqu’à la candidature', 'Finish your story': 'Termine ton histoire', 'Round 1': 'Vague 1', 'Round 2': 'Vague 2', 'Round 3': 'Vague 3', 'Many Round 2 deadlines fall in early January.': 'Beaucoup de dates limites de la vague 2 tombent début janvier.', "Check each school's date now.": 'Vérifie dès maintenant la date de chaque école.', 'Dashed bars are suggestions.': 'Les barres en pointillés sont des suggestions.', 'The thin line is today.': 'Le trait fin, c’est aujourd’hui.',
  'Your targets are set. Your strategy comes next.': 'Tes écoles sont choisies. Place à ta stratégie.', 'This decides which parts of your story each school sees first.': 'Elle décide quelles parties de ton histoire chaque école voit en premier.', 'Your targets are set. Essays come next.': 'Tes écoles sont choisies. Place aux essais.', 'Start with the school you care about most.': 'Commence par l’école qui compte le plus pour toi.', 'Your school list is ready. Choose your targets.': 'Ta liste d’écoles est prête. Choisis les tiennes.', 'Pick the few you like most. Everything after this is shaped around them.': 'Choisis les quelques écoles que tu préfères. Toute la suite s’organise autour d’elles.',
  'Your strategy is set. Your CV comes next.': 'Ta stratégie est prête. Place à ton CV.', 'It should tell the same story as your application.': 'Il doit raconter la même histoire que ta candidature.', 'Your application is taking shape.': 'Ta candidature prend forme.', 'Keep your essays and next steps moving.': 'Continue d’avancer sur tes essais et tes prochaines étapes.', 'Your story is complete. Schools come next.': 'Ton histoire est complète. Place aux écoles.', 'All four parts are in place, so a school list can be matched to who you are.': 'Les quatre parties sont là, on peut donc chercher des écoles qui te ressemblent.',
  'Confirm whether a standardized test is required and add a relevant test plan.': 'Vérifie si un test d’admission est exigé et ajoute un plan pour le préparer.', 'Confirm your strongest direct evaluator recommender and the achievement they can describe.': 'Confirme qui peut le mieux te recommander et quelle réussite cette personne peut décrire.',
  ...Object.fromEntries(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(name => [name, month(name)])),
};

const patterns = [
  [/^Good (morning|afternoon|evening), (.+)$/, (t, part, name) => `${{ morning: 'Bonjour', afternoon: 'Bon après-midi', evening: 'Bonsoir' }[part]}, ${name}`],
  [/^Hi(?: ([^.?!]{1,40}))?\.$/, (t, name) => `Salut${name ? `, ${name}` : ''}.`],
  [/^(“.+”) (.+)$/, (t, quote, rest) => `${quote} ${t(rest)}`],
  [/^(.+) saved to Documents\.$/, (t, name) => `${name === 'Document' ? 'Document' : name} : enregistré dans Documents.`],
  [/^(.+) is saved but still needs review\.$/, (t, name) => `${name} : enregistré, mais encore à vérifier.`],
  [/^(.+) is available in Documents\.$/, (t, name) => `${name} : disponible dans Documents.`],
  [/^Welcome back, ([^.]+)\. This is where you stopped\.$/, (t, name) => `Content de te revoir, ${name}. Voici où tu t’es arrêté.`],
  [/^Goal: university(?:, grade (\d+))?$/, (t, grade) => `Objectif : université${grade ? `, ${grade}${grade === '1' ? 're' : 'e'} année` : ''}`],
  [/^Goal: ([^,]+), (\w+) round$/, (t, degree, name) => `Objectif : ${t(degree)}, vague ${of(month(name))}`],
  [/^Goal: ([^,]+)(?:, (.+))?$/, (t, degree, when) => `Objectif : ${t(degree)}${when ? `, ${low(t(when))}` : ''}`],
  [/^Now: (.+), step (\d) of (\d)$/, (t, doing, step, all) => `Maintenant : ${low(t(doing))}, étape ${step} sur ${all}`],
  [/^(.+)\. Step (\d) of (\d)\.$/, (t, doing, step, all) => `${t(doing)}. Étape ${step} sur ${all}.`],
  [/^[Ff]ix note (\d+) of (\d+)$/, (t, step, all) => `Corrige la remarque ${step} sur ${all}`],
  [/^(\d+) unread$/, (t, count) => `${n(count, 'non lu', 'non lus')}`],
  [/^Reminders: (\d+) due, (\d+) coming up(?:, (\d+) new updates)?$/, (t, due, soon, news) => `Rappels : ${due} à faire, ${soon} à venir${news ? `, ${n(news, 'nouveauté', 'nouveautés')}` : ''}`],
  [/^Reminder set: (.+)\. You can turn it off in the bell\.$/, (t, when) => `Rappel prévu : ${t(when)}. Tu peux le désactiver dans la cloche.`],
  [/^(Today|Tomorrow), (\d+:\d+)$/, (t, which, time) => `${which === 'Today' ? 'Aujourd’hui' : 'Demain'}, ${time}`],
  [/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d+:\d+)$/, (t, name, time) => `${month(name)}, ${time}`],
  [new RegExp(`^(\\d{1,2} (?:${M}))( \\d{4})?(, \\d+:\\d+)?$`), (t, date, year, time) => `${day(date)}${year || ''}${time || ''}`],
  [new RegExp(`^By (\\d{1,2} (?:${M}))$`), (t, date) => `Avant le ${day(date)}`],
  [new RegExp(`^Reminder (\\d{1,2} (?:${M}))\\.$`), (t, date) => `Rappel : ${day(date)}.`],
  [new RegExp(`^: (${M})(?: to (${M}))?$`), (t, from, to) => `\u00a0: ${to ? `${of(month(from))} à ${month(to)}` : month(from)}`],
  [/^Request sent on (.+?)\. Your plan is not active yet\.( Nothing has been charged\.)?$/, (t, date, none) => `Demande envoyée le ${day(date)}. Ta formule n’est pas encore active.${none ? ' Rien n’a été facturé.' : ''}`],
  [/^We'll send this with (.+)\.$/, (t, email) => `Elle sera envoyée avec ${email}.`],
  [/^Your strategist is (.+)\.$/, (t, name) => `Ton stratège est ${name}.`],
  [/^Text read from (.+)$/, (t, file) => `Texte lu dans ${file}`],
  [/^Reading (\S.*\.\w{2,5})$/, (t, file) => `Lecture du fichier ${file}`],
  [/^We could not read (.+) this time\.$/, (t, file) => `Impossible de lire ${file} cette fois.`],
  [/^We could not read (.+)\. Choose it again, or another file\.$/, (t, file) => `Impossible de lire ${file}. Choisis-le à nouveau, ou un autre fichier.`],
  [/^(\S.*\.\w{2,5}) was not read\.$/, (t, file) => `${file} n’a pas été lu.`],
  [/^Strongest so far: (.+)\.$/, (t, what) => `Ton point fort pour l’instant : ${low(t(what))}.`],
  [/^First gap: (.+)\.$/, (t, what) => `Premier manque : ${low(t(what))}.`],
  [/^You said "(.+)"\. Add the role and the sector you want\.$/, (t, goal) => `Tu as dit « ${t(goal)} ». Ajoute le poste et le secteur que tu vises.`],
  [/^Fit (\d+)$/, (t, fit) => `Affinité ${fit}`],
  [/^Admits ([\d.]+)%$/, (t, rate) => `Admet ${rate.replace('.', ',')} %`],
  [/^Essay (\d+) words?$/, (t, count) => `Essai : ${n(count, 'mot', 'mots')}`],
  [/^See all (\d+)$/, (t, count) => `Tout voir (${count})`],
  [/^Save (\d+) schools?$/, (t, count) => `Enregistrer ${n(count, 'école', 'écoles')}`],
  [/^Outside (.+)$/, (t, place) => elsewhere(place)],
  [/^Not in (.+)$/, (t, place) => elsewhere(place)],
  [/^Search for schools in (.+)$/, (t, place) => `Chercher des écoles ${inPlaces(place)}`],
  [/^None of the suggested schools is in (.+?)\.$/, (t, place) => `Aucune des écoles proposées ne se trouve ${inPlaces(place)}.`],
  [/^(\d+) suggested schools? (?:is|are) not in (.+), so (?:it is|they are) left off\.$/, (t, count, place) => (count === '1' ? `1 école proposée n’est pas ${inPlaces(place)}, elle n’est donc pas affichée.` : `${count} écoles proposées ne sont pas ${inPlaces(place)}, elles ne sont donc pas affichées.`)],
  [/^(\d+) schools? in a country you ruled out (?:is|are) not shown\.$/, (t, count) => (count === '1' ? '1 école d’un pays que tu as écarté n’est pas affichée.' : `${count} écoles de pays que tu as écartés ne sont pas affichées.`)],
  [/^Only (\d+) schools? came through\.$/, (t, count) => (count === '1' ? 'Une seule école est arrivée.' : `Seulement ${count} écoles sont arrivées.`)],
  [/^Admit rate from (.+)$/, (t, source) => `Taux d’admission selon ${source === 'the school' ? 'l’école' : source}`],
  [/^(Add|Added) (?!date\b|the\b|your\b|a\b|any\b|one\b)(.+)$/, (t, state, name) => `${state === 'Add' ? 'Ajouter' : 'Ajoutée :'} ${name}`],
  [/^Add date for (.+)$/, (t, name) => `Ajouter une date : ${name}`],
  [/^Due date for (.+)$/, (t, name) => `Date limite : ${name}`],
  [/^Change the date for (.+), (\d.+)$/, (t, name, date) => `Modifier la date : ${name}, ${t(date)}`],
  [/^Your next message goes into your (.+) essay\.$/, (t, school) => `Ton prochain message ira dans ton essai pour ${school}.`],
  [/^Sent on (\d+ [A-Z][a-z]+)$/, (t, when) => `Envoyée le ${day(when)}`],
  [/^(\d+) days?$/, (t, count) => n(count, 'jour', 'jours')],
  [/^(an?) (GMAT|GRE|LSAT|MCAT|SAT|ACT|IELTS|TOEFL) score( and a confirmed recommender)?(\.?)$/, (t, a, test, who, end) => `un score ${at(test)}${who ? ' et un recommandant confirmé' : ''}${end}`],
  [/^My schools: (.+)\.$/, (t, names) => `Mes écoles : ${names}.`],
  [/^(?:Start here: )tell me in a few lines about the moment that made you want ([^.]+)\.$/, (t, what) => `Commence ici : raconte-moi en quelques lignes le moment qui t’a donné envie ${{ "an Executive MBA": "de faire un Executive MBA", "an LLM": "de faire un LLM", "to study law": "d’étudier le droit", "a master's": "de faire un master", "a public policy master's": "de faire un master en politiques publiques", "to study medicine": "d’étudier la médecine", "a PhD": "de faire un doctorat", 'an MBA': 'de faire un MBA', 'this degree': 'de préparer ce diplôme', consulting: 'de travailler dans le conseil', 'product or tech': 'de travailler dans le produit ou la tech', 'finance or investing': 'de travailler dans la finance ou l’investissement', 'your own company': 'de créer ton entreprise' }[what] || `de ${what}`}.`],
  [/^Let's write your (MBA|application) story\.$/, (t, kind) => (kind === 'MBA' ? 'Écrivons ton histoire pour le MBA.' : 'Écrivons l’histoire de ta candidature.')],
  [/^You told me: (“.+”)$/, (t, said) => `Tu m’as dit : ${said}`],
  [/^Your story is updated \(version (\d+)\)\.$/, (t, version) => `Ton histoire est à jour (version ${version}).`],
  [/^Feedback on your (.*?)\s*essay: (\d+) notes?(?:, (\d+) to look at)?$/, (t, school, count, open) => `Retours sur ton essai${school ? ` pour ${school}` : ''} : ${n(count, 'remarque', 'remarques')}${open ? `, ${open} à voir` : ''}`],
  [/^Feedback on your (.*?)\s*draft: (\d+) notes?(?:, (\d+) to look at)?$/, (t, school, count, open) => `Retours sur ton brouillon${school ? ` pour ${school}` : ''} : ${n(count, 'remarque', 'remarques')}${open ? `, ${open} à voir` : ''}`],
  [/^Add this to your story: (.+)$/, (t, what) => `Ajoute ceci à ton histoire : ${low(t(what))}`],
  [/^(Mark as done|Mark as not done|Remind me|Turn off): (.+)$/, (t, act, what) => `${{ 'Mark as done': 'Marquer comme fait', 'Mark as not done': 'Marquer comme à faire', 'Remind me': 'Me le rappeler', 'Turn off': 'Désactiver' }[act]} : ${t(what)}`],
  [/^([^:]{2,30}): missing\. Add in chat$/, (t, what) => `${t(what)} : à ajouter dans le chat`],
  [/^([^:]{2,30}): (.+)\. Change in chat$/, (t, what, value) => `${t(what)} : ${t(value)}. Modifier dans le chat`],
];

// French puts a space before ? ! : ; and %, and inside « ». It must not break there.
const spaced = text => text.replace(/ (?=[?!:;»%])/g, '\u00a0').replace(/« /g, '«\u00a0');
const spacedWords = all => Object.fromEntries(Object.entries(all).map(([from, to]) => [from, spaced(to)]));
const spacedPatterns = all => all.map(([pattern, write]) => [pattern, (...found) => {
  const said = write(...found);
  return said == null ? said : spaced(said);
}]);

export default { code: 'fr', words: spacedWords({ ...catalog.words, ...wishes.words, ...pageWords, ...words }), patterns: spacedPatterns([...catalog.patterns, ...wishes.patterns, ...patterns, ...pagePatterns]) };
