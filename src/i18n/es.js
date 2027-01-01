// Spanish. This file has the Advisor screen: menu, goal line, chat, cards,
// Progress and bell. The other screens are in es-pages.js.
import { patterns as pagePatterns, words as pageWords } from './es-pages.js';
import { es as wishes } from './wishes.js';
import { es as catalog } from './catalog.js';

const MONTHS = { January: 'enero', February: 'febrero', March: 'marzo', April: 'abril', May: 'mayo', June: 'junio', July: 'julio', August: 'agosto', September: 'septiembre', October: 'octubre', November: 'noviembre', December: 'diciembre',
  Jan: 'ene', Feb: 'feb', Mar: 'mar', Apr: 'abr', Jun: 'jun', Jul: 'jul', Aug: 'ago', Sep: 'sep', Sept: 'sep', Oct: 'oct', Nov: 'nov', Dec: 'dic',
  Monday: 'Lunes', Tuesday: 'Martes', Wednesday: 'Miércoles', Thursday: 'Jueves', Friday: 'Viernes', Saturday: 'Sábado', Sunday: 'Domingo' };
const month = text => MONTHS[text] || text;
const day = text => String(text).replace(/^(\d+) ([A-Z][a-z]+)/, (_, number, name) => `${number} de ${month(name)}`);
const low = text => text.charAt(0).toLowerCase() + text.slice(1);
const n = (count, one, many) => `${count} ${Number(count) === 1 ? one : many}`;
const M = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec';

const words = {
  // Menu and account
  Dashboard: 'Inicio', Advisor: 'Asesor', Workspace: 'Tu trabajo', Community: 'Comunidad', 'Live Chat': 'Chat en vivo', Requested: 'Solicitado',
  'AI plan': 'Plan IA', 'AI + Strategy': 'IA + Estrategia', 'AI + Strategy plan': 'Plan IA + Estrategia', 'Free plan': 'Plan gratis', Free: 'Gratis', AI: 'IA',
  'See plans': 'Ver planes', 'Request sent': 'Solicitud enviada', 'Main menu': 'Menú principal', Menu: 'Menú', 'Account menu': 'Menú de la cuenta',
  'Settings and billing': 'Ajustes y pagos', Help: 'Ayuda', Language: 'Idioma', 'New session': 'Nueva sesión', 'Sign out': 'Cerrar sesión', 'Start new': 'Empezar de nuevo', Cancel: 'Cancelar', Close: 'Cerrar',
  'Start a new chat? Your CV, result, school list and essays are kept.': '¿Empezar un chat nuevo? Se conservan tu CV, tu resultado, tu lista de escuelas y tus ensayos.',
  'Start a new session? This deletes your chat, profile, result, school list, documents, essays, tasks and reminders. It cannot be undone.': '¿Empezar una sesión nueva? Se borrarán tu chat, perfil, resultado, lista de escuelas, documentos, ensayos, tareas y recordatorios. No se puede deshacer.',

  // School bubbles, the school panel and the essay beside the chat
  Chat: 'Chat', 'My schools': 'Mis escuelas', 'My story': 'Mi historia', Files: 'Archivos', 'My progress': 'Mi progreso', Settings: 'Ajustes', School: 'Escuela',
  date: 'fecha', day: 'día', days: 'días', past: 'pasó', Sent: 'Enviada', 'Date passed': 'Fecha pasada', 'Due date': 'Fecha límite',
  'Check it on the school’s site': 'Compruébala en la web de la escuela', 'It is on the school’s site': 'Está en la web de la escuela',
  'Add it once, for every school': 'Añádelo una vez, sirve para todas', 'Shared by all your schools': 'La misma para todas tus escuelas', 'Opens with the AI plan': 'Se abre con el plan IA', 'Why you, and why now': 'Por qué tú y por qué ahora',
  Essay: 'Ensayo', essay: '(ensayo)', Recommenders: 'Recomendantes', 'Everyone said yes': 'Todos han dicho que sí', 'Tap when everyone has said yes': 'Toca cuando todos hayan dicho que sí',
  'Send it': 'Enviarla', 'Tap when your application is in': 'Toca cuando hayas enviado tu solicitud', 'Change my schools': 'Cambiar mis escuelas', 'Back to the school': 'Volver a la escuela',
  'Draft written. Feedback is next': 'Borrador escrito. Faltan los comentarios', 'Every note looked at': 'Todas las notas revisadas', 'Not saved. Try again.': 'No se guardó. Inténtalo de nuevo.',
  Answered: 'Respondida', 'Added to your draft, in your words.': 'Añadido a tu borrador, con tus palabras.',
  'Your next message goes into your essay.': 'Tu próximo mensaje irá a tu ensayo.', 'Okay. Your essay stays as it is.': 'De acuerdo. Tu ensayo se queda como está.',
  'What would you say there? Tell me like you would tell a friend.': '¿Qué dirías ahí? Cuéntamelo como a un amigo.', 'What would you say there?': '¿Qué dirías ahí?', 'Tell me like you would tell a friend.': 'Cuéntamelo como a un amigo.',
  'It is in your essay, in your words. Read it once in place and change anything you like.': 'Ya está en tu ensayo, con tus palabras. Léelo una vez y cambia lo que quieras.',

  // Goal line and next step
  'Know where you stand': 'Saber dónde estás', 'Choose schools': 'Elegir escuelas', 'Your story': 'Tu historia', Essays: 'Ensayos', 'Ready to apply': 'Todo listo para solicitar',
  'Explore directions': 'Explorar caminos', 'Try one out': 'Probar uno', 'Choose your direction': 'Elegir tu camino',
  Done: 'Hecho', Now: 'Ahora', Next: 'Siguiente', Later: 'Más adelante', Today: 'Hoy',
  'Set your goal: what are you applying for?': 'Define tu objetivo: ¿qué vas a solicitar?', 'Goal: find your career direction': 'Objetivo: encontrar tu camino profesional',
  'Say what you are applying for': 'Di qué vas a solicitar', 'Add your CV or background': 'Añade tu CV o tu experiencia', 'Get your analysis': 'Consigue tu análisis', 'Answer the last questions': 'Responde las últimas preguntas',
  'Your plan request is sent': 'Tu solicitud de plan está enviada', 'Choose your plan': 'Elige tu plan', 'Send your plan request': 'Envía tu solicitud de plan', 'Explore a direction with your advisor': 'Explora un camino con tu asesor',
  'Name a country or your own schools': 'Di un país o tus propias escuelas', 'Search for schools once more': 'Busca escuelas otra vez', 'Get your school list': 'Consigue tu lista de escuelas', 'Choose 3 to 5 schools': 'Elige de 3 a 5 escuelas',
  'Check your story': 'Revisa tu historia', 'Write your MBA story': 'Escribe tu historia para el MBA', 'Write your application story': 'Escribe la historia de tu solicitud', 'Add your CV': 'Añade tu CV', 'Start your first essay': 'Empieza tu primer ensayo', 'Practise an interview': 'Practica una entrevista',
  'Keep testing your direction': 'Sigue probando tu camino', 'Check your dates and send your applications': 'Revisa tus fechas y envía tus solicitudes',

  // The first questions and their answers
  'What are you applying for?': '¿Qué vas a solicitar?', "Another master's degree": 'Otro máster', 'PhD or doctorate': 'Doctorado', Undergraduate: 'Grado universitario', 'Career direction': 'Orientación profesional',
  "Send me your CV and I'll show you where you stand.": 'Envíame tu CV y te muestro dónde estás.', 'Upload my CV': 'Subir mi CV', "I don't have a CV": 'No tengo CV', 'My CV': 'Mi CV',
  'PDF or Word': 'PDF o Word', '. Drop it here, or choose it.': '. Suéltalo aquí o elígelo.', 'Choose file': 'Elegir archivo', 'Your CV file': 'Tu archivo de CV',
  'What do you want to do right after the program?': '¿Qué quieres hacer justo después del programa?', Consulting: 'Consultoría', 'Product or tech': 'Producto o tecnología', 'Finance or investing': 'Finanzas o inversión', 'My own company': 'Mi propia empresa',
  'Where do you want to study?': '¿Dónde quieres estudiar?', USA: 'EE. UU.', UK: 'Reino Unido', Europe: 'Europa', 'Open to anywhere': 'En cualquier lugar',
  'When do you want to apply?': '¿Cuándo quieres solicitar?', 'This round (January)': 'Esta convocatoria (enero)', 'Next autumn': 'El próximo otoño', 'This spring (Round 3)': 'Esta primavera (ronda 3)', 'This autumn': 'Este otoño', 'Not sure yet': 'Aún no lo sé', "I'm not sure yet.": 'Aún no lo sé.',
  'What is your job now?': '¿En qué trabajas ahora?', 'How long have you worked?': '¿Cuánto tiempo llevas trabajando?', 'Under 2 years': 'Menos de 2 años', '2 to 4 years': 'De 2 a 4 años', '5 to 7 years': 'De 5 a 7 años', '8 years or more': '8 años o más', 'What is one thing you are proud of at work?': '¿Qué logro en el trabajo te enorgullece más?',
  'I can come to that after these questions.': 'Podemos verlo después de estas preguntas.', 'I need a number of years, like “6”, or one of these.': 'Necesito un número de años, como «6», o una de estas opciones.', 'A few words are enough, or choose “Not sure yet”.': 'Bastan unas palabras, o elige «Aún no lo sé».',
  'Should I recommend schools, or do you have some in mind?': '¿Te recomiendo escuelas o ya tienes algunas en mente?',

  // The message box
  'Conversation with your AI advisor': 'Conversación con tu asesor de IA', 'Answer in your own words': 'Responde con tus propias palabras', 'Ask, or tell me what changed': 'Pregunta o cuenta qué cambió', 'Type your answer': 'Escribe tu respuesta', 'Send message': 'Enviar mensaje', Stop: 'Parar',
  'Ask a question, or add your CV to start.': 'Haz una pregunta o añade tu CV para empezar.',
  'Saved to your account.': 'Guardado en tu cuenta.', 'Saving…': 'Guardando…', 'Not saved yet. Trying again.': 'Aún sin guardar. Intentándolo de nuevo.', 'Your Pathway team can read this chat.': 'Tu equipo de Pathway puede leer este chat.', 'Loading your account…': 'Cargando tu cuenta…',

  // Waiting, and what to do when it did not work
  'Reading your CV': 'Leyendo tu CV', 'Reading your draft': 'Leyendo tu borrador', 'Building your school list': 'Preparando tu lista de escuelas', Thinking: 'Pensando', 'Writing a reply': 'Escribiendo una respuesta',
  'Your CV is saved': 'Tu CV está guardado', 'Saving your CV': 'Guardando tu CV', 'Reading your background': 'Leyendo tu experiencia', 'Writing notes on your draft': 'Escribiendo notas sobre tu borrador', 'Matching schools to your profile': 'Comparando escuelas con tu perfil',
  'You can keep writing. Your text is not changed.': 'Puedes seguir escribiendo. Tu texto no cambia.', 'This can take a few minutes.': 'Puede tardar unos minutos.', 'This can take a minute or more.': 'Puede tardar un minuto o más.', 'Only part of your CV was read. Check the result, or paste the rest.': 'Solo se leyó una parte de tu CV. Revisa el resultado o pega el resto.',
  'Still working.': 'Seguimos en ello.', 'Your CV is saved, so nothing is lost if you reload.': 'Tu CV está guardado, así que no pierdes nada si recargas.', 'Taking longer than usual.': 'Está tardando más de lo normal.',
  'Try again': 'Intentar de nuevo', 'Keep waiting': 'Seguir esperando', 'Send again': 'Enviar de nuevo', 'Ask for the rest': 'Pedir el resto', 'This answer was cut short.': 'Esta respuesta se cortó.', 'Paste the text': 'Pegar el texto', 'Choose another file': 'Elegir otro archivo', 'Choose your file again': 'Elige tu archivo de nuevo', 'Answer three questions instead': 'Responder tres preguntas',
  'Sign in again': 'Iniciar sesión de nuevo', 'Contact us': 'Contáctanos', 'You are signed out.': 'Has cerrado la sesión.', 'Stopped. Your draft is unchanged.': 'Detenido. Tu borrador no ha cambiado.', 'The feedback did not come through. Your draft is unchanged.': 'No llegaron los comentarios. Tu borrador no ha cambiado.', 'Stopped. Your message is kept.': 'Detenido. Tu mensaje se conserva.',
  "I couldn't finish reading your CV.": 'No pude terminar de leer tu CV.', 'It is saved.': 'Está guardado.', "I couldn't build your school list. Your profile is saved.": 'No pude preparar tu lista de escuelas. Tu perfil está guardado.', "I couldn't build a new school list. Your earlier list is unchanged.": 'No pude preparar una lista nueva. La anterior no ha cambiado.', 'Your message did not get a reply. It is kept.': 'Tu mensaje no tuvo respuesta. Se conserva.',
  'No feedback this time. Your draft is unchanged.': 'Esta vez no hay comentarios. Tu borrador no ha cambiado.', 'Your CV was not checked.': 'Tu CV no se revisó.', 'Your school list was not built.': 'Tu lista de escuelas no se preparó.', 'Your message was not answered.': 'Tu mensaje no tuvo respuesta.', 'Generate my school list': 'Preparar mi lista de escuelas',

  // The result
  'Main insight': 'Idea principal', 'Where you stand today': 'Dónde estás hoy', 'From your CV': 'De tu CV', 'From your answers': 'De tus respuestas', Strong: 'Puntos fuertes', 'To work on': 'Por mejorar',
  'Work experience': 'Experiencia laboral', Leadership: 'Liderazgo', 'Growth in your role': 'Crecimiento en tu puesto', Results: 'Resultados', 'Test score': 'Nota del examen', Studies: 'Estudios', 'Your goal': 'Tu objetivo', Recommenders: 'Recomendantes', 'International experience': 'Experiencia internacional', 'Outside work': 'Fuera del trabajo', Research: 'Investigación', 'Room to grow': 'Potencial', 'What sets you apart': 'Lo que te distingue', 'Why this degree': 'Por qué este título',
  'Say what your role is and what you own': 'Di cuál es tu puesto y de qué te encargas', 'Add one example with what changed': 'Añade un ejemplo de lo que cambió', 'Say how your role has grown': 'Di cómo ha crecido tu puesto', 'Add a result with a number': 'Añade un resultado con una cifra', 'Add your grades and studies': 'Añade tus notas y estudios', 'Add your score, or the date your test is booked': 'Añade tu nota o la fecha de tu examen', 'Say why this degree and why now': 'Di por qué este título y por qué ahora', 'Name the role you want afterwards': 'Di qué puesto quieres después', 'Name who will recommend you': 'Di quién te recomendará', 'Add any work or study across countries': 'Añade trabajo o estudios en otros países', 'Add something you do outside work': 'Añade algo que hagas fuera del trabajo', 'Add research or project work': 'Añade investigación o proyectos',
  'This is guidance, not a prediction of admission.': 'Es una orientación, no una predicción de admisión.', 'Schools come first: which gap matters most depends on where you apply.': 'Primero las escuelas: qué punto importa más depende de dónde solicites.',
  'Show schools': 'Ver escuelas', 'I have schools in mind': 'Ya tengo escuelas en mente', 'Something is wrong here': 'Aquí hay un error', 'Recommend schools for me': 'Recomiéndame escuelas',
  'Your analysis is ready.': 'Tu análisis está listo.', 'Do you want me to recommend schools, or do you have some in mind?': '¿Quieres que te recomiende escuelas o ya tienes algunas en mente?', 'Your analysis is updated. Your schools are kept.': 'Tu análisis está actualizado. Tus escuelas se conservan.', 'Do you already have specific schools, or do you want recommendations?': '¿Ya tienes escuelas concretas o quieres recomendaciones?',
  'One thing to try this week: talk to someone who does work you are curious about, and note what you liked.': 'Algo para probar esta semana: habla con alguien cuyo trabajo te dé curiosidad y anota qué te gustó.',

  // Schools
  'Schools to start with': 'Escuelas para empezar', 'Your schools': 'Tus escuelas', 'Still to work on for most:': 'Lo que aún falta para la mayoría:', 'Strong Fit': 'Muy buen encaje', Possible: 'Posible', Stretch: 'Ambiciosa', Add: 'Añadir', Added: 'Añadida', Helps: 'A favor',
  'Pick 3 to 5.': 'Elige de 3 a 5.', 'Fit compares your profile with each school; it is not your chance of admission.': 'El encaje compara tu perfil con cada escuela; no es tu probabilidad de admisión.', 'Show fewer': 'Ver menos', 'Add at least one school': 'Añade al menos una escuela',
  'Your matched schools are ready.': 'Tus escuelas están listas.', 'Your target schools are saved.': 'Tus escuelas están guardadas.', 'Add date': 'Añadir fecha', 'Add the date each application is due, and you get a reminder a week before.': 'Añade la fecha límite de cada solicitud y te avisamos una semana antes.', Change: 'Cambiar', 'See example essay feedback': 'Ver un ejemplo de comentarios', 'Write an essay': 'Escribir un ensayo',
  'In a country you ruled out': 'En un país que descartaste', 'Not on your current list': 'No está en tu lista actual', 'Location not confirmed': 'Ubicación sin confirmar', 'Official figures for this program are not verified yet.': 'Las cifras oficiales de este programa aún no están verificadas.',
  'This list was made before you changed your countries.': 'Esta lista es anterior a tu cambio de países.', 'Build a new list': 'Preparar una lista nueva', 'Hide them': 'Ocultarlas', 'Show them': 'Mostrarlas', 'Get the rest': 'Conseguir el resto', 'Hide the others': 'Ocultar las demás', 'Show the others': 'Mostrar las demás', 'I searched again and found none.': 'Busqué de nuevo y no encontré ninguna.',
  Save: 'Guardar', 'Remove date': 'Quitar fecha', 'Remove reminder': 'Quitar recordatorio', 'No reminder for this date.': 'No hay recordatorio para esta fecha.', 'A reminder is set 7 days before.': 'Te avisamos 7 días antes.', Passed: 'Vencida', 'The date was not saved.': 'La fecha no se guardó.',
  'a confirmed recommender': 'un recomendante confirmado', 'No recommender confirmed yet': 'Aún no hay un recomendante confirmado', 'GMAT score': 'Nota del GMAT',

  // The plan
  'With the plan you start on your MBA story: why each school should believe your goal.': 'Con el plan empiezas tu historia para el MBA: por qué cada escuela debería creer en tu objetivo.', 'With the plan you start on your application story: why each school should believe your goal.': 'Con el plan empiezas la historia de tu solicitud: por qué cada escuela debería creer en tu objetivo.',
  'AI plan: $150 one-time, 3 months of access.': 'Plan IA: 150 $ en un solo pago, 3 meses de acceso.', 'Everything in Free': 'Todo lo del plan gratis', 'AI guidance after your analysis': 'Orientación de la IA después de tu análisis', 'CV and essay feedback and rewrites': 'Comentarios y mejoras para tu CV y tus ensayos', 'Practice questions for admission tests': 'Preguntas de práctica para los exámenes de admisión', 'Scholarship suggestions': 'Sugerencias de becas', 'Community with others applying to your schools': 'Comunidad con otras personas que solicitan a tus escuelas',
  'It opens at once.': 'Se abre al momento.', 'Nothing is charged now.': 'Ahora no se cobra nada.', 'Our team contacts you about payment.': 'Nuestro equipo te escribirá para el pago.', 'Choose AI plan': 'Elegir plan IA', 'Request AI plan': 'Solicitar plan IA', 'Compare plans': 'Comparar planes', 'Not now': 'Ahora no', 'Opening…': 'Abriendo…', 'Sending…': 'Enviando…', 'Send request': 'Enviar solicitud',
  'Sending a request does not charge you.': 'Enviar una solicitud no tiene ningún cargo.', 'Not sent. Try again.': 'No se envió. Inténtalo de nuevo.', 'The plan was not changed. Try again.': 'El plan no cambió. Inténtalo de nuevo.', 'Plan request': 'Solicitud de plan', 'Nothing has been charged.': 'No se ha cobrado nada.', 'Your plan is not active yet.': 'Tu plan aún no está activo.', 'Add application dates': 'Añadir fechas de solicitud',
  'While you wait, add the date each application is due. It is free, and you get a reminder a week before.': 'Mientras esperas, añade la fecha límite de cada solicitud. Es gratis y te avisamos una semana antes.', 'Your dates are in. There is nothing else you need to do until the plan is switched on; your work is saved.': 'Tus fechas están guardadas. No tienes que hacer nada más hasta que se active el plan; tu trabajo está guardado.',
  'Your work is saved.': 'Tu trabajo está guardado.', 'See the AI plan': 'Ver el plan IA', 'AI is your plan. Your story, essays and Community are open.': 'Tu plan es IA. Tu historia, los ensayos y la Comunidad están abiertos.',
  'Your free analysis is complete, and your work is saved.': 'Tu análisis gratis está completo y tu trabajo está guardado.', 'To continue with essays, practice tests and your next steps, choose a plan.': 'Para seguir con ensayos, exámenes de práctica y tus próximos pasos, elige un plan.',
  'Your AI plan is on.': 'Tu plan IA está activo.', 'Your AI + Strategy plan is on.': 'Tu plan IA + Estrategia está activo.', 'Live Chat is open.': 'El chat en vivo está abierto.', 'We are assigning your strategist.': 'Estamos asignando tu estratega.', 'You will see their name in Live Chat.': 'Verás su nombre en el chat en vivo.',

  // The story
  "What's the specific moment or experience that convinced you this is the right path?": '¿Qué momento o experiencia concreta te convenció de que este es el camino correcto?', 'What concrete impact do you want to have in 5-10 years?': '¿Qué impacto concreto quieres tener dentro de 5 a 10 años?', 'Is there a gap, career pivot, or unconventional element in your background we should address?': '¿Hay alguna pausa, cambio de carrera o algo poco habitual en tu trayectoria que debamos explicar?', 'What makes you distinctive compared to a typical applicant for your chosen schools?': '¿Qué te distingue de un candidato típico a tus escuelas?',
  Draft: 'Borrador', Confirmed: 'Confirmada', 'Your application story': 'La historia de tu solicitud', 'Where it leads': 'Hacia dónde lleva', 'What proves it': 'Lo que lo demuestra', 'What they may question': 'Lo que pueden cuestionar', 'Your answer:': 'Tu respuesta:',
  'Why this degree, each school and more': 'Por qué este título, cada escuela y más', 'Why this degree and more': 'Por qué este título y más', 'Why now': 'Por qué ahora', 'For each school': 'Para cada escuela', 'Lead with': 'Empieza por', 'Keep in the background': 'Deja en segundo plano', 'More proof': 'Más pruebas', 'Other questions': 'Otras dudas', 'Directions not chosen': 'Caminos descartados', 'The full draft': 'El borrador completo',
  'Yes, this is my story': 'Sí, esta es mi historia', 'Change something': 'Cambiar algo', 'Build your story': 'Crea tu historia', 'Build my story': 'Crear mi historia', 'An earlier version of your story.': 'Una versión anterior de tu historia.', 'Your story is ready.': 'Tu historia está lista.', 'Does it feel true?': '¿Te reconoces en ella?',
  'Your story is saved.': 'Tu historia está guardada.', 'Your CV and essays will follow it.': 'Tu CV y tus ensayos la seguirán.', 'You can change it any time in Workspace, under Your story.': 'Puedes cambiarla cuando quieras en Tu historia.', 'You can change it any time under Your story.': 'Puedes cambiarla cuando quieras en Tu historia.',
  'I could not save your story just now.': 'No pude guardar tu historia en este momento.', 'Your draft is still here.': 'Tu borrador sigue aquí.', 'Please try again.': 'Inténtalo de nuevo.', 'Essay feedback': 'Comentarios del ensayo', 'Open draft': 'Abrir borrador',

  // Reminders and the bell
  Reminders: 'Recordatorios', Updates: 'Novedades', 'None yet. Set one from the chat or from your next steps.': 'Aún no hay ninguno. Crea uno desde el chat o desde tus próximos pasos.', 'Due now': 'Para ahora', 'Open in chat': 'Abrir en el chat', 'Got it': 'Entendido', 'Document saved': 'Documento guardado', 'Document needs review': 'Documento por revisar', 'From your plan': 'De tu plan', 'Turn off': 'Desactivar', 'Your next step': 'Tu próximo paso', 'Plan request sent': 'Solicitud de plan enviada',
  'Remind me later': 'Recordármelo después', 'Remind me': 'Recordármelo', 'End for now': 'Terminar por ahora', 'When should I ask you again?': '¿Cuándo te lo vuelvo a preguntar?', 'Tomorrow after work': 'Mañana después del trabajo', 'Tomorrow morning': 'Mañana por la mañana', 'Sunday morning': 'El domingo por la mañana', 'In a week': 'En una semana', 'Reminder, due now': 'Recordatorio para ahora', 'Answer now': 'Responder ahora', 'Help me start': 'Ayúdame a empezar', 'Remind me tomorrow': 'Recordármelo mañana', 'Back to our chat': 'Volver al chat',

  // Progress
  Progress: 'Progreso', 'Your progress': 'Tu progreso', 'Where you are': 'Dónde estás', 'Key figures': 'Cifras clave', 'Years of work': 'Años de trabajo', 'Team size': 'Tamaño del equipo', 'People you led': 'Personas a tu cargo', 'GMAT or GRE': 'GMAT o GRE', 'Your score': 'Tu nota', 'As you shared it': 'Como lo contaste', 'Not shared yet': 'Aún sin compartir', 'Target schools': 'Escuelas elegidas', 'On your list': 'En tu lista', 'None chosen yet': 'Aún ninguna elegida',
  'Your story, checked': 'Tu historia, revisada', of: 'de', parts: 'partes', Work: 'Trabajo', Result: 'Resultado', 'MBA goal': 'Objetivo del MBA', Goal: 'Objetivo', Experience: 'Experiencia', 'Missing, add it': 'Falta, añádelo', 'Not yet': 'Todavía no', 'Next steps': 'Próximos pasos', 'Other to-dos': 'Otras tareas', 
  'Path to applying': 'Camino a la solicitud', 'Finish your story': 'Termina tu historia', 'Round 1': 'Ronda 1', 'Round 2': 'Ronda 2', 'Round 3': 'Ronda 3', 'Many Round 2 deadlines fall in early January.': 'Muchos plazos de la ronda 2 caen a principios de enero.', "Check each school's date now.": 'Comprueba ya la fecha de cada escuela.', 'Dashed bars are suggestions.': 'Las barras discontinuas son sugerencias.', 'The thin line is today.': 'La línea fina es hoy.',
  'Your targets are set. Your strategy comes next.': 'Tus escuelas están elegidas. Ahora viene tu estrategia.', 'This decides which parts of your story each school sees first.': 'Esto decide qué partes de tu historia ve primero cada escuela.', 'Your targets are set. Essays come next.': 'Tus escuelas están elegidas. Ahora vienen los ensayos.', 'Start with the school you care about most.': 'Empieza por la escuela que más te importa.', 'Your school list is ready. Choose your targets.': 'Tu lista de escuelas está lista. Elige las tuyas.', 'Pick the few you like most. Everything after this is shaped around them.': 'Elige las pocas que más te gusten. Todo lo que sigue se adapta a ellas.',
  'Your strategy is set. Your CV comes next.': 'Tu estrategia está lista. Ahora viene tu CV.', 'It should tell the same story as your application.': 'Debe contar la misma historia que tu solicitud.', 'Your application is taking shape.': 'Tu solicitud va tomando forma.', 'Keep your essays and next steps moving.': 'Sigue avanzando con tus ensayos y próximos pasos.', 'Your story is complete. Schools come next.': 'Tu historia está completa. Ahora vienen las escuelas.', 'All four parts are in place, so a school list can be matched to who you are.': 'Las cuatro partes están listas, así que podemos buscar escuelas a tu medida.',
  'Confirm whether a standardized test is required and add a relevant test plan.': 'Confirma si te piden un examen de admisión y añade un plan para prepararlo.', 'Confirm your strongest direct evaluator recommender and the achievement they can describe.': 'Confirma quién puede recomendarte mejor y qué logro tuyo puede describir.',
  ...Object.fromEntries(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(name => [name, month(name)])),
};

const patterns = [
  [/^Good (morning|afternoon|evening), (.+)$/, (t, part, name) => `${{ morning: 'Buenos días', afternoon: 'Buenas tardes', evening: 'Buenas noches' }[part]}, ${name}`],
  [/^Hi(?: ([^.?!]{1,40}))?\.$/, (t, name) => `Hola${name ? `, ${name}` : ''}.`],
  [/^(“.+”) (.+)$/, (t, quote, rest) => `${quote} ${t(rest)}`],
  [/^(.+) saved to Documents\.$/, (t, name) => `${name === 'Document' ? 'Documento' : name}: guardado en Documentos.`],
  [/^(.+) is saved but still needs review\.$/, (t, name) => `${name} está guardado, pero falta revisarlo.`],
  [/^(.+) is available in Documents\.$/, (t, name) => `${name} está disponible en Documentos.`],
  [/^Welcome back, ([^.]+)\. This is where you stopped\.$/, (t, name) => `Hola de nuevo, ${name}. Te quedaste aquí.`],
  [/^Goal: university(?:, grade (\d+))?$/, (t, grade) => `Objetivo: universidad${grade ? `, grado ${grade}` : ''}`],
  [/^Goal: ([^,]+), (\w+) round$/, (t, degree, name) => `Objetivo: ${t(degree)}, convocatoria de ${month(name)}`],
  [/^Goal: ([^,]+)(?:, (.+))?$/, (t, degree, when) => `Objetivo: ${t(degree)}${when ? `, ${low(t(when))}` : ''}`],
  [/^Now: (.+), step (\d) of (\d)$/, (t, doing, at, all) => `Ahora: ${low(t(doing))}, paso ${at} de ${all}`],
  [/^(.+)\. Step (\d) of (\d)\.$/, (t, doing, at, all) => `${t(doing)}. Paso ${at} de ${all}.`],
  [/^[Ff]ix note (\d+) of (\d+)$/, (t, at, all) => `Corrige la nota ${at} de ${all}`],
  [/^(\d+) unread$/, (t, count) => `${count} sin leer`],
  [/^Reminders: (\d+) due, (\d+) coming up(?:, (\d+) new updates)?$/, (t, due, soon, news) => `Recordatorios: ${due} para ahora, ${soon} próximos${news ? `, ${n(news, 'novedad', 'novedades')}` : ''}`],
  [/^Reminder set: (.+)\. You can turn it off in the bell\.$/, (t, when) => `Recordatorio: ${t(when)}. Puedes desactivarlo en la campana.`],
  [/^(Today|Tomorrow), (\d+:\d+)$/, (t, which, time) => `${which === 'Today' ? 'Hoy' : 'Mañana'}, ${time}`],
  [/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d+:\d+)$/, (t, name, time) => `${month(name)}, ${time}`],
  [new RegExp(`^(\\d{1,2} (?:${M}))( \\d{4})?(, \\d+:\\d+)?$`), (t, date, year, time) => `${day(date)}${year ? ` de ${year.trim()}` : ''}${time || ''}`],
  [new RegExp(`^By (\\d{1,2} (?:${M}))$`), (t, date) => `Antes del ${day(date)}`],
  [new RegExp(`^Reminder (\\d{1,2} (?:${M}))\\.$`), (t, date) => `Recordatorio: ${day(date)}.`],
  [new RegExp(`^: (${M})(?: to (${M}))?$`), (t, from, to) => `: ${month(from)}${to ? ` a ${month(to)}` : ''}`],
  [/^Request sent on (.+?)\. Your plan is not active yet\.( Nothing has been charged\.)?$/, (t, date, none) => `Solicitud enviada el ${day(date)}. Tu plan aún no está activo.${none ? ' No se ha cobrado nada.' : ''}`],
  [/^We'll send this with (.+)\.$/, (t, email) => `La enviaremos con ${email}.`],
  [/^Your strategist is (.+)\.$/, (t, name) => `Tu estratega es ${name}.`],
  [/^Text read from (.+)$/, (t, file) => `Texto leído de ${file}`],
  [/^Reading (\S.*\.\w{2,5})$/, (t, file) => `Leyendo ${file}`],
  [/^We could not read (.+) this time\.$/, (t, file) => `Esta vez no pudimos leer ${file}.`],
  [/^We could not read (.+)\. Choose it again, or another file\.$/, (t, file) => `No pudimos leer ${file}. Elígelo de nuevo o elige otro archivo.`],
  [/^(\S.*\.\w{2,5}) was not read\.$/, (t, file) => `${file} no se leyó.`],
  [/^Strongest so far: (.+)\.$/, (t, what) => `Lo más fuerte hasta ahora: ${low(t(what))}.`],
  [/^First gap: (.+)\.$/, (t, what) => `Primer punto por mejorar: ${low(t(what))}.`],
  [/^You said "(.+)"\. Add the role and the sector you want\.$/, (t, goal) => `Dijiste «${t(goal)}». Añade el puesto y el sector que quieres.`],
  [/^Fit (\d+)$/, (t, fit) => `Encaje ${fit}`],
  [/^Admits ([\d.]+)%$/, (t, rate) => `Admite al ${rate} %`],
  [/^Essay (\d+) words?$/, (t, count) => `Ensayo: ${n(count, 'palabra', 'palabras')}`],
  [/^See all (\d+)$/, (t, count) => `Ver las ${count}`],
  [/^Save (\d+) schools?$/, (t, count) => `Guardar ${n(count, 'escuela', 'escuelas')}`],
  [/^Outside (.+)$/, (t, place) => `Fuera de ${t(place)}`],
  [/^Not in (.+)$/, (t, place) => `No están en ${t(place)}`],
  [/^Search for schools in (.+)$/, (t, place) => `Buscar escuelas en ${t(place)}`],
  [/^None of the suggested schools is in (.+?)\.$/, (t, place) => `Ninguna de las escuelas sugeridas está en ${t(place)}.`],
  [/^(\d+) suggested schools? (?:is|are) not in (.+), so (?:it is|they are) left off\.$/, (t, count, place) => (count === '1' ? `1 escuela sugerida no está en ${t(place)}, así que no se muestra.` : `${count} escuelas sugeridas no están en ${t(place)}, así que no se muestran.`)],
  [/^(\d+) schools? in a country you ruled out (?:is|are) not shown\.$/, (t, count) => (count === '1' ? 'No se muestra 1 escuela de un país que descartaste.' : `No se muestran ${count} escuelas de países que descartaste.`)],
  [/^Only (\d+) schools? came through\.$/, (t, count) => (count === '1' ? 'Solo llegó 1 escuela.' : `Solo llegaron ${count} escuelas.`)],
  [/^Admit rate from (.+)$/, (t, source) => `Tasa de admisión según ${source === 'the school' ? 'la escuela' : source}`],
  [/^(Add|Added) (?!date\b|the\b|your\b|a\b|any\b|one\b)(.+)$/, (t, state, name) => `${state === 'Add' ? 'Añadir' : 'Añadida:'} ${name}`],
  [/^Add date for (.+)$/, (t, name) => `Añadir fecha para ${name}`],
  [/^Due date for (.+)$/, (t, name) => `Fecha límite de ${name}`],
  [/^Change the date for (.+), (\d.+)$/, (t, name, date) => `Cambiar la fecha de ${name}, ${t(date)}`],
  [/^Your next message goes into your (.+) essay\.$/, (t, school) => `Tu próximo mensaje irá a tu ensayo para ${school}.`],
  [/^Sent on (\d+ [A-Z][a-z]+)$/, (t, at) => `Enviada el ${day(at)}`],
  [/^(\d+) days?$/, (t, count) => n(count, 'día', 'días')],
  [/^(an?) (GMAT|GRE|LSAT|MCAT|SAT|ACT|IELTS|TOEFL) score( and a confirmed recommender)?(\.?)$/, (t, a, test, who, end) => `una nota del ${test}${who ? ' y un recomendante confirmado' : ''}${end}`],
  [/^My schools: (.+)\.$/, (t, names) => `Mis escuelas: ${names}.`],
  [/^(?:Start here: )tell me in a few lines about the moment that made you want ([^.]+)\.$/, (t, what) => `Empieza aquí: cuéntame en unas líneas el momento que te hizo querer ${{ "an Executive MBA": "un Executive MBA", "an LLM": "un LLM", "to study law": "estudiar Derecho", "a master's": "un máster", "a public policy master's": "un máster en políticas públicas", "to study medicine": "estudiar Medicina", "a PhD": "un doctorado", 'an MBA': 'un MBA', 'this degree': 'este título', consulting: 'dedicarte a la consultoría', 'product or tech': 'dedicarte a producto o tecnología', 'finance or investing': 'dedicarte a las finanzas o la inversión', 'your own company': 'tu propia empresa' }[what] || what}.`],
  [/^Let's write your (MBA|application) story\.$/, (t, kind) => (kind === 'MBA' ? 'Vamos a escribir tu historia para el MBA.' : 'Vamos a escribir la historia de tu solicitud.')],
  [/^You told me: (“.+”)$/, (t, said) => `Me dijiste: ${said}`],
  [/^Your story is updated \(version (\d+)\)\.$/, (t, version) => `Tu historia está actualizada (versión ${version}).`],
  [/^Feedback on your (.*?)\s*essay: (\d+) notes?(?:, (\d+) to look at)?$/, (t, school, count, open) => `Comentarios sobre tu ensayo${school ? ` para ${school}` : ''}: ${n(count, 'nota', 'notas')}${open ? `, ${open} por revisar` : ''}`],
  [/^Feedback on your (.*?)\s*draft: (\d+) notes?(?:, (\d+) to look at)?$/, (t, school, count, open) => `Comentarios sobre tu borrador${school ? ` para ${school}` : ''}: ${n(count, 'nota', 'notas')}${open ? `, ${open} por revisar` : ''}`],
  [/^Add this to your story: (.+)$/, (t, what) => `Añade esto a tu historia: ${low(t(what))}`],
  [/^(Mark as done|Mark as not done|Remind me|Turn off): (.+)$/, (t, act, what) => `${{ 'Mark as done': 'Marcar como hecho', 'Mark as not done': 'Marcar como pendiente', 'Remind me': 'Recordármelo', 'Turn off': 'Desactivar' }[act]}: ${t(what)}`],
  [/^([^:]{2,30}): missing\. Add in chat$/, (t, what) => `${t(what)}: falta. Añádelo en el chat`],
  [/^([^:]{2,30}): (.+)\. Change in chat$/, (t, what, value) => `${t(what)}: ${t(value)}. Cambiar en el chat`],
];

export default { code: 'es', words: { ...catalog.words, ...wishes.words, ...pageWords, ...words }, patterns: [...catalog.patterns, ...wishes.patterns, ...patterns, ...pagePatterns] };
