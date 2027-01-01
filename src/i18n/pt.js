// Portuguese (Brazil). This file has the Advisor screen: menu, goal line, chat,
// cards, Progress and bell. The other screens are in pt-pages.js.
import { patterns as pagePatterns, schoolYear, words as pageWords } from './pt-pages.js';
import { pt as wishes } from './wishes.js';
import { pt as catalog } from './catalog.js';

const MONTHS = { January: 'janeiro', February: 'fevereiro', March: 'março', April: 'abril', May: 'maio', June: 'junho', July: 'julho', August: 'agosto', September: 'setembro', October: 'outubro', November: 'novembro', December: 'dezembro',
  Jan: 'jan', Feb: 'fev', Mar: 'mar', Apr: 'abr', Jun: 'jun', Jul: 'jul', Aug: 'ago', Sep: 'set', Sept: 'set', Oct: 'out', Nov: 'nov', Dec: 'dez',
  Monday: 'Segunda-feira', Tuesday: 'Terça-feira', Wednesday: 'Quarta-feira', Thursday: 'Quinta-feira', Friday: 'Sexta-feira', Saturday: 'Sábado', Sunday: 'Domingo' };
const month = text => MONTHS[text] || text;
const day = text => String(text).replace(/^(\d+) ([A-Z][a-z]+)/, (_, number, name) => `${number} de ${month(name)}`);
const low = text => text.charAt(0).toLowerCase() + text.slice(1);
const n = (count, one, many) => `${count} ${Number(count) === 1 ? one : many}`;
const M = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec';
// Countries take an article in Portuguese: "nos EUA", "do Reino Unido".
const ARTICLES = { EUA: 'os', 'Reino Unido': 'o', Europa: 'a', 'Canadá': 'o', Brasil: 'o' };
const inPlace = place => (ARTICLES[place] ? `n${ARTICLES[place]} ${place}` : `em ${place}`);
const ofPlace = place => (ARTICLES[place] ? `d${ARTICLES[place]} ${place}` : `de ${place}`);

const words = {
  // Menu and account
  Dashboard: 'Início', Advisor: 'Consultor', Workspace: 'Seu espaço', Community: 'Comunidade', 'Live Chat': 'Chat ao vivo', Requested: 'Solicitado',
  'AI plan': 'Plano IA', 'AI + Strategy': 'IA + Estratégia', 'AI + Strategy plan': 'Plano IA + Estratégia', 'Free plan': 'Plano grátis', Free: 'Grátis', AI: 'IA',
  'See plans': 'Ver planos', 'Request sent': 'Pedido enviado', 'Main menu': 'Menu principal', Menu: 'Menu', 'Account menu': 'Menu da conta',
  'Settings and billing': 'Ajustes e pagamento', Help: 'Ajuda', Language: 'Idioma', 'New session': 'Nova sessão', 'Sign out': 'Sair', 'Start new': 'Começar de novo', Cancel: 'Cancelar', Close: 'Fechar',
  'Start a new chat? Your CV, result, school list and essays are kept.': 'Começar um novo chat? Seu CV, resultado, lista de escolas e redações serão mantidos.',
  'Start a new session? This deletes your chat, profile, result, school list, documents, essays, tasks and reminders. It cannot be undone.': 'Começar uma nova sessão? Isso apaga seu chat, perfil, resultado, lista de escolas, documentos, redações, tarefas e lembretes. Não dá para desfazer.',

  // School bubbles, the school panel and the essay beside the chat
  Chat: 'Chat', 'My schools': 'Minhas escolas', 'My story': 'Minha história', Files: 'Arquivos', 'My progress': 'Meu progresso', Settings: 'Ajustes', School: 'Escola',
  date: 'data', day: 'dia', days: 'dias', past: 'passou', Sent: 'Enviada', 'Date passed': 'Prazo encerrado', 'Due date': 'Prazo',
  'Check it on the school’s site': 'Confira no site da escola', 'It is on the school’s site': 'Está no site da escola',
  'Add it once, for every school': 'Adicione uma vez, vale para todas', 'Shared by all your schools': 'Vale para todas as suas escolas', 'Opens with the AI plan': 'Liberado com o plano IA', 'Why you, and why now': 'Por que você e por que agora',
  Essay: 'Redação', essay: '(redação)', Recommenders: 'Recomendadores', 'Everyone said yes': 'Todos disseram sim', 'Tap when everyone has said yes': 'Toque quando todos disserem sim',
  'Send it': 'Enviar', 'Tap when your application is in': 'Toque quando enviar sua candidatura', 'Change my schools': 'Mudar minhas escolas', 'Back to the school': 'Voltar para a escola',
  'Draft written. Feedback is next': 'Rascunho escrito. Agora vêm os comentários', 'Every note looked at': 'Todas as notas revisadas', 'Not saved. Try again.': 'Não salvou. Tente de novo.',
  Answered: 'Respondida', 'Added to your draft, in your words.': 'Adicionado ao seu rascunho, com suas palavras.',
  'Your next message goes into your essay.': 'Sua próxima mensagem vai para a redação.', 'Okay. Your essay stays as it is.': 'Certo. Sua redação fica como está.',
  'What would you say there? Tell me like you would tell a friend.': 'O que você diria aí? Me conte como contaria para um amigo.', 'What would you say there?': 'O que você diria aí?', 'Tell me like you would tell a friend.': 'Me conte como contaria para um amigo.',
  'It is in your essay, in your words. Read it once in place and change anything you like.': 'Já está na sua redação, com suas palavras. Releia no lugar e mude o que quiser.',

  // Goal line and next step
  'Know where you stand': 'Saber onde você está', 'Choose schools': 'Escolher escolas', 'Your story': 'Sua história', Essays: 'Redações', 'Ready to apply': 'Tudo pronto para enviar',
  'Explore directions': 'Explorar caminhos', 'Try one out': 'Testar um', 'Choose your direction': 'Escolher seu caminho',
  Done: 'Feito', Now: 'Agora', Next: 'A seguir', Later: 'Depois', Today: 'Hoje',
  'Set your goal: what are you applying for?': 'Defina seu objetivo: a que você vai se candidatar?', 'Goal: find your career direction': 'Objetivo: encontrar seu rumo profissional',
  'Say what you are applying for': 'Diga a que vai se candidatar', 'Add your CV or background': 'Adicione seu CV ou sua experiência', 'Get your analysis': 'Receba sua análise', 'Answer the last questions': 'Responda às últimas perguntas',
  'Your plan request is sent': 'Seu pedido de plano foi enviado', 'Choose your plan': 'Escolha seu plano', 'Send your plan request': 'Envie seu pedido de plano', 'Explore a direction with your advisor': 'Explore um caminho com seu consultor',
  'Name a country or your own schools': 'Diga um país ou suas próprias escolas', 'Search for schools once more': 'Busque escolas mais uma vez', 'Get your school list': 'Receba sua lista de escolas', 'Choose 3 to 5 schools': 'Escolha de 3 a 5 escolas',
  'Check your story': 'Revise sua história', 'Write your MBA story': 'Escreva sua história para o MBA', 'Write your application story': 'Escreva a história da sua candidatura', 'Add your CV': 'Adicione seu CV', 'Start your first essay': 'Comece sua primeira redação', 'Practise an interview': 'Treine uma entrevista',
  'Keep testing your direction': 'Continue testando seu caminho', 'Check your dates and send your applications': 'Confira os prazos e envie suas candidaturas',

  // The first questions and their answers
  'What are you applying for?': 'A que você vai se candidatar?', "Another master's degree": 'Outro mestrado', 'PhD or doctorate': 'Doutorado', Undergraduate: 'Graduação', 'Career direction': 'Orientação de carreira',
  "Send me your CV and I'll show you where you stand.": 'Me envie seu CV e eu mostro onde você está.', 'Upload my CV': 'Enviar meu CV', "I don't have a CV": 'Não tenho CV', 'My CV': 'Meu CV',
  'PDF or Word': 'PDF ou Word', '. Drop it here, or choose it.': '. Solte aqui ou escolha o arquivo.', 'Choose file': 'Escolher arquivo', 'Your CV file': 'Seu arquivo de CV',
  'What do you want to do right after the program?': 'O que você quer fazer logo depois do curso?', Consulting: 'Consultoria', 'Product or tech': 'Produto ou tecnologia', 'Finance or investing': 'Finanças ou investimentos', 'My own company': 'Minha própria empresa',
  'Where do you want to study?': 'Onde você quer estudar?', USA: 'EUA', UK: 'Reino Unido', Europe: 'Europa', 'Open to anywhere': 'Qualquer lugar',
  'When do you want to apply?': 'Quando você quer se candidatar?', 'This round (January)': 'Esta rodada (janeiro)', 'Next autumn': 'No próximo outono', 'This spring (Round 3)': 'Nesta primavera (rodada 3)', 'This autumn': 'Neste outono', 'Not sure yet': 'Ainda não sei', "I'm not sure yet.": 'Ainda não sei.',
  'What is your job now?': 'Com o que você trabalha hoje?', 'How long have you worked?': 'Há quanto tempo você trabalha?', 'Under 2 years': 'Menos de 2 anos', '2 to 4 years': 'De 2 a 4 anos', '5 to 7 years': 'De 5 a 7 anos', '8 years or more': '8 anos ou mais', 'What is one thing you are proud of at work?': 'Do que você mais se orgulha no trabalho?',
  'I can come to that after these questions.': 'Podemos ver isso depois destas perguntas.', 'I need a number of years, like “6”, or one of these.': 'Preciso de um número de anos, como “6”, ou uma destas opções.', 'A few words are enough, or choose “Not sure yet”.': 'Poucas palavras bastam, ou escolha “Ainda não sei”.',
  'Should I recommend schools, or do you have some in mind?': 'Quer que eu recomende escolas ou você já tem algumas em mente?',

  // The message box
  'Conversation with your AI advisor': 'Conversa com seu consultor de IA', 'Answer in your own words': 'Responda com suas palavras', 'Ask, or tell me what changed': 'Pergunte ou conte o que mudou', 'Type your answer': 'Digite sua resposta', 'Send message': 'Enviar mensagem', Stop: 'Parar',
  'Ask a question, or add your CV to start.': 'Faça uma pergunta ou adicione seu CV para começar.',
  'Saved to your account.': 'Salvo na sua conta.', 'Saving…': 'Salvando…', 'Not saved yet. Trying again.': 'Ainda não salvou. Tentando de novo.', 'Your Pathway team can read this chat.': 'Sua equipe do Pathway pode ler este chat.', 'Loading your account…': 'Carregando sua conta…',

  // Waiting, and what to do when it did not work
  'Reading your CV': 'Lendo seu CV', 'Reading your draft': 'Lendo seu rascunho', 'Building your school list': 'Montando sua lista de escolas', Thinking: 'Pensando', 'Writing a reply': 'Escrevendo uma resposta',
  'Your CV is saved': 'Seu CV está salvo', 'Saving your CV': 'Salvando seu CV', 'Reading your background': 'Lendo sua experiência', 'Writing notes on your draft': 'Escrevendo notas sobre seu rascunho', 'Matching schools to your profile': 'Combinando escolas com seu perfil',
  'You can keep writing. Your text is not changed.': 'Pode continuar escrevendo. Seu texto não muda.', 'This can take a few minutes.': 'Isso pode levar alguns minutos.', 'This can take a minute or more.': 'Isso pode levar um minuto ou mais.', 'Only part of your CV was read. Check the result, or paste the rest.': 'Só parte do seu CV foi lida. Confira o resultado ou cole o resto.',
  'Still working.': 'Ainda trabalhando.', 'Your CV is saved, so nothing is lost if you reload.': 'Seu CV está salvo, então nada se perde se você recarregar.', 'Taking longer than usual.': 'Está demorando mais que o normal.',
  'Try again': 'Tentar de novo', 'Keep waiting': 'Continuar esperando', 'Send again': 'Enviar de novo', 'Ask for the rest': 'Pedir o resto', 'This answer was cut short.': 'Esta resposta foi interrompida.', 'Paste the text': 'Colar o texto', 'Choose another file': 'Escolher outro arquivo', 'Choose your file again': 'Escolha o arquivo de novo', 'Answer three questions instead': 'Responder três perguntas',
  'Sign in again': 'Entrar de novo', 'Contact us': 'Fale com a gente', 'You are signed out.': 'Você saiu da conta.', 'Stopped. Your draft is unchanged.': 'Interrompido. Seu rascunho não mudou.', 'The feedback did not come through. Your draft is unchanged.': 'Os comentários não chegaram. Seu rascunho não mudou.', 'Stopped. Your message is kept.': 'Interrompido. Sua mensagem foi mantida.',
  "I couldn't finish reading your CV.": 'Não consegui terminar de ler seu CV.', 'It is saved.': 'Ele está salvo.', "I couldn't build your school list. Your profile is saved.": 'Não consegui montar sua lista de escolas. Seu perfil está salvo.', "I couldn't build a new school list. Your earlier list is unchanged.": 'Não consegui montar uma nova lista. A anterior não mudou.', 'Your message did not get a reply. It is kept.': 'Sua mensagem ficou sem resposta. Ela foi mantida.',
  'No feedback this time. Your draft is unchanged.': 'Sem comentários desta vez. Seu rascunho não mudou.', 'Your CV was not checked.': 'Seu CV não foi analisado.', 'Your school list was not built.': 'Sua lista de escolas não foi montada.', 'Your message was not answered.': 'Sua mensagem não foi respondida.', 'Generate my school list': 'Montar minha lista de escolas',

  // The result
  'Main insight': 'Ideia principal', 'Where you stand today': 'Onde você está hoje', 'From your CV': 'Do seu CV', 'From your answers': 'Das suas respostas', Strong: 'Pontos fortes', 'To work on': 'A melhorar',
  'Work experience': 'Experiência de trabalho', Leadership: 'Liderança', 'Growth in your role': 'Crescimento no cargo', Results: 'Resultados', 'Test score': 'Nota na prova', Studies: 'Estudos', 'Your goal': 'Seu objetivo', Recommenders: 'Recomendadores', 'International experience': 'Experiência internacional', 'Outside work': 'Fora do trabalho', Research: 'Pesquisa', 'Room to grow': 'Potencial', 'What sets you apart': 'O que te diferencia', 'Why this degree': 'Por que este curso',
  'Say what your role is and what you own': 'Diga qual é seu cargo e pelo que responde', 'Add one example with what changed': 'Dê um exemplo do que mudou', 'Say how your role has grown': 'Diga como seu cargo cresceu', 'Add a result with a number': 'Adicione um resultado com número', 'Add your grades and studies': 'Adicione suas notas e estudos', 'Add your score, or the date your test is booked': 'Adicione sua nota ou a data da prova', 'Say why this degree and why now': 'Diga por que este curso e por que agora', 'Name the role you want afterwards': 'Diga que cargo você quer depois', 'Name who will recommend you': 'Diga quem vai te recomendar', 'Add any work or study across countries': 'Adicione trabalhos ou estudos em outros países', 'Add something you do outside work': 'Adicione algo que faz fora do trabalho', 'Add research or project work': 'Adicione pesquisas ou projetos',
  'This is guidance, not a prediction of admission.': 'Isto é uma orientação, não uma previsão de aprovação.', 'Schools come first: which gap matters most depends on where you apply.': 'Primeiro as escolas: o ponto que mais pesa depende de onde você se candidata.',
  'Show schools': 'Ver escolas', 'I have schools in mind': 'Já tenho escolas em mente', 'Something is wrong here': 'Tem algo errado aqui', 'Recommend schools for me': 'Recomende escolas',
  'Your analysis is ready.': 'Sua análise está pronta.', 'Do you want me to recommend schools, or do you have some in mind?': 'Quer que eu recomende escolas ou você já tem algumas em mente?', 'Your analysis is updated. Your schools are kept.': 'Sua análise foi atualizada. Suas escolas foram mantidas.', 'Do you already have specific schools, or do you want recommendations?': 'Você já tem escolas definidas ou quer recomendações?',
  'One thing to try this week: talk to someone who does work you are curious about, and note what you liked.': 'Uma coisa para tentar esta semana: converse com alguém que faz um trabalho que desperta sua curiosidade e anote o que você curtiu.',

  // Schools
  'Schools to start with': 'Escolas para começar', 'Your schools': 'Suas escolas', 'Still to work on for most:': 'Ainda falta para a maioria:', 'Strong Fit': 'Ótima combinação', Possible: 'Possível', Stretch: 'Ambiciosa', Add: 'Adicionar', Added: 'Adicionada', Helps: 'Ajuda',
  'Pick 3 to 5.': 'Escolha de 3 a 5.', 'Fit compares your profile with each school; it is not your chance of admission.': 'A compatibilidade compara seu perfil com cada escola; não é sua chance de aprovação.', 'Show fewer': 'Ver menos', 'Add at least one school': 'Adicione pelo menos uma escola',
  'Your matched schools are ready.': 'Suas escolas estão prontas.', 'Your target schools are saved.': 'Suas escolas estão salvas.', 'Add date': 'Adicionar data', 'Add the date each application is due, and you get a reminder a week before.': 'Adicione o prazo de cada candidatura e você recebe um lembrete uma semana antes.', Change: 'Mudar', 'See example essay feedback': 'Ver exemplo de comentários', 'Write an essay': 'Escrever uma redação',
  'In a country you ruled out': 'Em um país que você descartou', 'Not on your current list': 'Fora da sua lista atual', 'Location not confirmed': 'Local não confirmado', 'Official figures for this program are not verified yet.': 'Os números oficiais deste programa ainda não foram verificados.',
  'This list was made before you changed your countries.': 'Esta lista foi feita antes de você mudar os países.', 'Build a new list': 'Montar nova lista', 'Hide them': 'Ocultar', 'Show them': 'Mostrar', 'Get the rest': 'Buscar o resto', 'Hide the others': 'Ocultar as outras', 'Show the others': 'Mostrar as outras', 'I searched again and found none.': 'Busquei de novo e não encontrei nenhuma.',
  Save: 'Salvar', 'Remove date': 'Remover data', 'Remove reminder': 'Remover lembrete', 'No reminder for this date.': 'Sem lembrete para esta data.', 'A reminder is set 7 days before.': 'Há um lembrete 7 dias antes.', Passed: 'Encerrado', 'The date was not saved.': 'A data não foi salva.',
  'a confirmed recommender': 'um recomendador confirmado', 'No recommender confirmed yet': 'Ainda sem recomendador confirmado', 'GMAT score': 'Nota do GMAT',

  // The plan
  'With the plan you start on your MBA story: why each school should believe your goal.': 'Com o plano, você começa sua história para o MBA: por que cada escola deve acreditar no seu objetivo.', 'With the plan you start on your application story: why each school should believe your goal.': 'Com o plano, você começa a história da sua candidatura: por que cada escola deve acreditar no seu objetivo.',
  'AI plan: $150 one-time, 3 months of access.': 'Plano IA: US$ 150 em pagamento único, 3 meses de acesso.', 'Everything in Free': 'Tudo do plano grátis', 'AI guidance after your analysis': 'Orientação da IA depois da análise', 'CV and essay feedback and rewrites': 'Comentários e reescritas para CV e redações', 'Practice questions for admission tests': 'Questões de treino para provas de admissão', 'Scholarship suggestions': 'Sugestões de bolsas', 'Community with others applying to your schools': 'Comunidade com quem se candidata às mesmas escolas',
  'It opens at once.': 'É liberado na hora.', 'Nothing is charged now.': 'Nada é cobrado agora.', 'Our team contacts you about payment.': 'Nossa equipe vai falar com você sobre o pagamento.', 'Choose AI plan': 'Escolher plano IA', 'Request AI plan': 'Pedir plano IA', 'Compare plans': 'Comparar planos', 'Not now': 'Agora não', 'Opening…': 'Abrindo…', 'Sending…': 'Enviando…', 'Send request': 'Enviar pedido',
  'Sending a request does not charge you.': 'Enviar um pedido não gera cobrança.', 'Not sent. Try again.': 'Não foi enviado. Tente de novo.', 'The plan was not changed. Try again.': 'O plano não mudou. Tente de novo.', 'Plan request': 'Pedido de plano', 'Nothing has been charged.': 'Nada foi cobrado.', 'Your plan is not active yet.': 'Seu plano ainda não está ativo.', 'Add application dates': 'Adicionar prazos',
  'While you wait, add the date each application is due. It is free, and you get a reminder a week before.': 'Enquanto espera, adicione o prazo de cada candidatura. É grátis e você recebe um lembrete uma semana antes.', 'Your dates are in. There is nothing else you need to do until the plan is switched on; your work is saved.': 'Suas datas estão registradas. Você não precisa fazer mais nada até o plano ser ativado; seu trabalho está salvo.',
  'Your work is saved.': 'Seu trabalho está salvo.', 'See the AI plan': 'Ver o plano IA', 'AI is your plan. Your story, essays and Community are open.': 'Seu plano é o IA. Sua história, as redações e a Comunidade estão liberadas.',
  'Your free analysis is complete, and your work is saved.': 'Sua análise grátis está completa e seu trabalho está salvo.', 'To continue with essays, practice tests and your next steps, choose a plan.': 'Para seguir com redações, simulados e próximos passos, escolha um plano.',
  'Your AI plan is on.': 'Seu plano IA está ativo.', 'Your AI + Strategy plan is on.': 'Seu plano IA + Estratégia está ativo.', 'Live Chat is open.': 'O Chat ao vivo está liberado.', 'We are assigning your strategist.': 'Estamos escolhendo seu estrategista.', 'You will see their name in Live Chat.': 'O nome vai aparecer no Chat ao vivo.',

  // The story
  "What's the specific moment or experience that convinced you this is the right path?": 'Que momento ou experiência te convenceu de que este é o caminho certo?', 'What concrete impact do you want to have in 5-10 years?': 'Que impacto concreto você quer ter daqui a 5 a 10 anos?', 'Is there a gap, career pivot, or unconventional element in your background we should address?': 'Há alguma pausa, mudança de carreira ou algo fora do comum na sua trajetória que a gente deva explicar?', 'What makes you distinctive compared to a typical applicant for your chosen schools?': 'O que te diferencia de um candidato típico das escolas que você escolheu?',
  Draft: 'Rascunho', Confirmed: 'Confirmada', 'Your application story': 'A história da sua candidatura', 'Where it leads': 'Aonde ela leva', 'What proves it': 'O que comprova', 'What they may question': 'O que podem questionar', 'Your answer:': 'Sua resposta:',
  'Why this degree, each school and more': 'Por que este curso, cada escola e mais', 'Why this degree and more': 'Por que este curso e mais', 'Why now': 'Por que agora', 'For each school': 'Para cada escola', 'Lead with': 'Comece por', 'Keep in the background': 'Deixe em segundo plano', 'More proof': 'Mais provas', 'Other questions': 'Outras perguntas', 'Directions not chosen': 'Caminhos não escolhidos', 'The full draft': 'O rascunho completo',
  'Yes, this is my story': 'Sim, essa é minha história', 'Change something': 'Mudar algo', 'Build your story': 'Crie sua história', 'Build my story': 'Criar minha história', 'An earlier version of your story.': 'Uma versão anterior da sua história.', 'Your story is ready.': 'Sua história está pronta.', 'Does it feel true?': 'Parece mesmo com você?',
  'Your story is saved.': 'Sua história está salva.', 'Your CV and essays will follow it.': 'Seu CV e suas redações vão segui-la.', 'You can change it any time in Workspace, under Your story.': 'Você pode mudar quando quiser em Seu espaço, na parte Sua história.', 'You can change it any time under Your story.': 'Você pode mudar quando quiser em Sua história.',
  'I could not save your story just now.': 'Não consegui salvar sua história agora.', 'Your draft is still here.': 'Seu rascunho continua aqui.', 'Please try again.': 'Tente de novo.', 'Essay feedback': 'Comentários da redação', 'Open draft': 'Abrir rascunho',

  // Reminders and the bell
  Reminders: 'Lembretes', Updates: 'Novidades', 'None yet. Set one from the chat or from your next steps.': 'Nenhum ainda. Crie um pelo chat ou pelos próximos passos.', 'Due now': 'Para agora', 'Open in chat': 'Abrir no chat', 'Got it': 'Entendi', 'Document saved': 'Documento salvo', 'Document needs review': 'Documento precisa de revisão', 'From your plan': 'Do seu plano', 'Turn off': 'Desativar', 'Your next step': 'Seu próximo passo', 'Plan request sent': 'Pedido de plano enviado',
  'Remind me later': 'Lembrar depois', 'Remind me': 'Me lembrar', 'End for now': 'Parar por agora', 'When should I ask you again?': 'Quando devo perguntar de novo?', 'Tomorrow after work': 'Amanhã depois do trabalho', 'Tomorrow morning': 'Amanhã de manhã', 'Sunday morning': 'Domingo de manhã', 'In a week': 'Em uma semana', 'Reminder, due now': 'Lembrete para agora', 'Answer now': 'Responder agora', 'Help me start': 'Me ajude a começar', 'Remind me tomorrow': 'Lembrar amanhã', 'Back to our chat': 'Voltar ao chat',

  // Progress
  Progress: 'Progresso', 'Your progress': 'Seu progresso', 'Where you are': 'Onde você está', 'Key figures': 'Números principais', 'Years of work': 'Anos de trabalho', 'Team size': 'Tamanho da equipe', 'People you led': 'Pessoas que liderou', 'GMAT or GRE': 'GMAT ou GRE', 'Your score': 'Sua nota', 'As you shared it': 'Como você contou', 'Not shared yet': 'Ainda não informado', 'Target schools': 'Escolas escolhidas', 'On your list': 'Na sua lista', 'None chosen yet': 'Nenhuma escolhida ainda',
  'Your story, checked': 'Sua história, revisada', of: 'de', parts: 'partes', Work: 'Trabalho', Result: 'Resultado', 'MBA goal': 'Objetivo do MBA', Goal: 'Objetivo', Experience: 'Experiência', 'Missing, add it': 'Falta, adicione', 'Not yet': 'Ainda não', 'Next steps': 'Próximos passos', 'Other to-dos': 'Outras tarefas', 
  'Path to applying': 'Caminho até a candidatura', 'Finish your story': 'Termine sua história', 'Round 1': 'Rodada 1', 'Round 2': 'Rodada 2', 'Round 3': 'Rodada 3', 'Many Round 2 deadlines fall in early January.': 'Muitos prazos da rodada 2 caem no começo de janeiro.', "Check each school's date now.": 'Confira já a data de cada escola.', 'Dashed bars are suggestions.': 'As barras tracejadas são sugestões.', 'The thin line is today.': 'A linha fina é hoje.',
  'Your targets are set. Your strategy comes next.': 'Suas escolas estão definidas. Agora vem sua estratégia.', 'This decides which parts of your story each school sees first.': 'Isso decide quais partes da sua história cada escola vê primeiro.', 'Your targets are set. Essays come next.': 'Suas escolas estão definidas. Agora vêm as redações.', 'Start with the school you care about most.': 'Comece pela escola mais importante para você.', 'Your school list is ready. Choose your targets.': 'Sua lista de escolas está pronta. Escolha as suas.', 'Pick the few you like most. Everything after this is shaped around them.': 'Escolha as poucas de que mais gosta. Tudo depois disso gira em torno delas.',
  'Your strategy is set. Your CV comes next.': 'Sua estratégia está definida. Agora vem seu CV.', 'It should tell the same story as your application.': 'Ele deve contar a mesma história da sua candidatura.', 'Your application is taking shape.': 'Sua candidatura está tomando forma.', 'Keep your essays and next steps moving.': 'Continue avançando nas redações e nos próximos passos.', 'Your story is complete. Schools come next.': 'Sua história está completa. Agora vêm as escolas.', 'All four parts are in place, so a school list can be matched to who you are.': 'As quatro partes estão prontas, então já dá para montar uma lista de escolas com a sua cara.',
  'Confirm whether a standardized test is required and add a relevant test plan.': 'Confirme se é exigida uma prova padronizada e adicione um plano de preparação.', 'Confirm your strongest direct evaluator recommender and the achievement they can describe.': 'Confirme quem pode te recomendar melhor e qual conquista sua essa pessoa pode descrever.',
  ...Object.fromEntries(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(name => [name, month(name)])),
};

const patterns = [
  [/^Good (morning|afternoon|evening), (.+)$/, (t, part, name) => `${{ morning: 'Bom dia', afternoon: 'Boa tarde', evening: 'Boa noite' }[part]}, ${name}`],
  [/^Hi(?: ([^.?!]{1,40}))?\.$/, (t, name) => `Oi${name ? `, ${name}` : ''}.`],
  [/^(“.+”) (.+)$/, (t, quote, rest) => `${quote} ${t(rest)}`],
  [/^(.+) saved to Documents\.$/, (t, name) => `${name === 'Document' ? 'Documento' : name}: salvo em Documentos.`],
  [/^(.+) is saved but still needs review\.$/, (t, name) => `${name} está salvo, mas ainda precisa de revisão.`],
  [/^(.+) is available in Documents\.$/, (t, name) => `${name} está disponível em Documentos.`],
  [/^Welcome back, ([^.]+)\. This is where you stopped\.$/, (t, name) => `Que bom te ver de novo, ${name}. Você parou aqui.`],
  [/^Goal: university(?:, grade (\d+))?$/, (t, grade) => `Objetivo: universidade${grade ? `, ${schoolYear(grade)}` : ''}`],
  [/^Goal: ([^,]+), (\w+) round$/, (t, degree, name) => `Objetivo: ${t(degree)}, rodada de ${month(name)}`],
  [/^Goal: ([^,]+)(?:, (.+))?$/, (t, degree, when) => `Objetivo: ${t(degree)}${when ? `, ${low(t(when))}` : ''}`],
  [/^Now: (.+), step (\d) of (\d)$/, (t, doing, at, all) => `Agora: ${low(t(doing))}, passo ${at} de ${all}`],
  [/^(.+)\. Step (\d) of (\d)\.$/, (t, doing, at, all) => `${t(doing)}. Passo ${at} de ${all}.`],
  [/^[Ff]ix note (\d+) of (\d+)$/, (t, at, all) => `Corrija a nota ${at} de ${all}`],
  [/^(\d+) unread$/, (t, count) => n(count, 'não lida', 'não lidas')],
  [/^Reminders: (\d+) due, (\d+) coming up(?:, (\d+) new updates)?$/, (t, due, soon, news) => `Lembretes: ${due} para agora, ${n(soon, 'próximo', 'próximos')}${news ? `, ${n(news, 'novidade', 'novidades')}` : ''}`],
  [/^Reminder set: (.+)\. You can turn it off in the bell\.$/, (t, when) => `Lembrete criado: ${t(when)}. Você pode desativar no sininho.`],
  [/^(Today|Tomorrow), (\d+:\d+)$/, (t, which, time) => `${which === 'Today' ? 'Hoje' : 'Amanhã'}, ${time}`],
  [/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d+:\d+)$/, (t, name, time) => `${month(name)}, ${time}`],
  [new RegExp(`^(\\d{1,2} (?:${M}))( \\d{4})?(, \\d+:\\d+)?$`), (t, date, year, time) => `${day(date)}${year ? ` de ${year.trim()}` : ''}${time || ''}`],
  [new RegExp(`^By (\\d{1,2} (?:${M}))$`), (t, date) => `Até ${day(date)}`],
  [new RegExp(`^Reminder (\\d{1,2} (?:${M}))\\.$`), (t, date) => `Lembrete: ${day(date)}.`],
  [new RegExp(`^: (${M})(?: to (${M}))?$`), (t, from, to) => `: ${month(from)}${to ? ` a ${month(to)}` : ''}`],
  [/^Request sent on (.+?)\. Your plan is not active yet\.( Nothing has been charged\.)?$/, (t, date, none) => `Pedido enviado em ${day(date)}. Seu plano ainda não está ativo.${none ? ' Nada foi cobrado.' : ''}`],
  [/^We'll send this with (.+)\.$/, (t, email) => `Vamos enviar junto com ${email}.`],
  [/^Your strategist is (.+)\.$/, (t, name) => `Seu estrategista é ${name}.`],
  [/^Text read from (.+)$/, (t, file) => `Texto lido de ${file}`],
  [/^Reading (\S.*\.\w{2,5})$/, (t, file) => `Lendo ${file}`],
  [/^We could not read (.+) this time\.$/, (t, file) => `Não conseguimos ler ${file} desta vez.`],
  [/^We could not read (.+)\. Choose it again, or another file\.$/, (t, file) => `Não conseguimos ler ${file}. Escolha de novo ou use outro arquivo.`],
  [/^(\S.*\.\w{2,5}) was not read\.$/, (t, file) => `${file} não foi lido.`],
  [/^Strongest so far: (.+)\.$/, (t, what) => `Ponto mais forte até agora: ${low(t(what))}.`],
  [/^First gap: (.+)\.$/, (t, what) => `Primeiro ponto a melhorar: ${low(t(what))}.`],
  [/^You said "(.+)"\. Add the role and the sector you want\.$/, (t, goal) => `Você disse “${t(goal)}”. Acrescente o cargo e o setor que você quer.`],
  [/^Fit (\d+)$/, (t, fit) => `Compatibilidade ${fit}`],
  [/^Admits ([\d.]+)%$/, (t, rate) => `Aprova ${rate}%`],
  [/^Essay (\d+) words?$/, (t, count) => `Redação: ${n(count, 'palavra', 'palavras')}`],
  [/^See all (\d+)$/, (t, count) => `Ver todas as ${count}`],
  [/^Save (\d+) schools?$/, (t, count) => `Salvar ${n(count, 'escola', 'escolas')}`],
  [/^Outside (.+)$/, (t, place) => `Fora ${ofPlace(t(place))}`],
  [/^Not in (.+)$/, (t, place) => `Não ficam ${inPlace(t(place))}`],
  [/^Search for schools in (.+)$/, (t, place) => `Buscar escolas ${inPlace(t(place))}`],
  [/^None of the suggested schools is in (.+?)\.$/, (t, place) => `Nenhuma das escolas sugeridas fica ${inPlace(t(place))}.`],
  [/^(\d+) suggested schools? (?:is|are) not in (.+), so (?:it is|they are) left off\.$/, (t, count, place) => (count === '1' ? `1 escola sugerida não fica ${inPlace(t(place))}, então não aparece.` : `${count} escolas sugeridas não ficam ${inPlace(t(place))}, então não aparecem.`)],
  [/^(\d+) schools? in a country you ruled out (?:is|are) not shown\.$/, (t, count) => (count === '1' ? '1 escola de um país que você descartou não aparece.' : `${count} escolas de países que você descartou não aparecem.`)],
  [/^Only (\d+) schools? came through\.$/, (t, count) => (count === '1' ? 'Só chegou 1 escola.' : `Só chegaram ${count} escolas.`)],
  [/^Admit rate from (.+)$/, (t, source) => `Taxa de aprovação segundo ${source === 'the school' ? 'a escola' : source}`],
  [/^(Add|Added) (?!date\b|the\b|your\b|a\b|any\b|one\b)(.+)$/, (t, state, name) => `${state === 'Add' ? 'Adicionar' : 'Adicionada:'} ${name}`],
  [/^Add date for (.+)$/, (t, name) => `Adicionar data para ${name}`],
  [/^Due date for (.+)$/, (t, name) => `Prazo de ${name}`],
  [/^Change the date for (.+), (\d.+)$/, (t, name, date) => `Mudar a data de ${name}, ${t(date)}`],
  [/^Your next message goes into your (.+) essay\.$/, (t, school) => `Sua próxima mensagem vai para a redação de ${school}.`],
  [/^Sent on (\d+ [A-Z][a-z]+)$/, (t, at) => `Enviada em ${day(at)}`],
  [/^(\d+) days?$/, (t, count) => n(count, 'dia', 'dias')],
  [/^(an?) (GMAT|GRE|LSAT|MCAT|SAT|ACT|IELTS|TOEFL) score( and a confirmed recommender)?(\.?)$/, (t, a, test, who, end) => `uma nota do ${test}${who ? ' e um recomendador confirmado' : ''}${end}`],
  [/^My schools: (.+)\.$/, (t, names) => `Minhas escolas: ${names}.`],
  [/^(?:Start here: )tell me in a few lines about the moment that made you want ([^.]+)\.$/, (t, what) => `Comece aqui: me conte em poucas linhas o momento que te fez querer ${{ "an Executive MBA": "um Executive MBA", "an LLM": "um LLM", "to study law": "estudar Direito", "a master's": "um mestrado", "a public policy master's": "um mestrado em políticas públicas", "to study medicine": "estudar Medicina", "a PhD": "um doutorado", 'an MBA': 'um MBA', 'this degree': 'este curso', consulting: 'trabalhar com consultoria', 'product or tech': 'trabalhar com produto ou tecnologia', 'finance or investing': 'trabalhar com finanças ou investimentos', 'your own company': 'ter sua própria empresa' }[what] || what}.`],
  [/^Let's write your (MBA|application) story\.$/, (t, kind) => (kind === 'MBA' ? 'Vamos escrever sua história para o MBA.' : 'Vamos escrever a história da sua candidatura.')],
  [/^You told me: (“.+”)$/, (t, said) => `Você me disse: ${said}`],
  [/^Your story is updated \(version (\d+)\)\.$/, (t, version) => `Sua história foi atualizada (versão ${version}).`],
  [/^Feedback on your (.*?)\s*essay: (\d+) notes?(?:, (\d+) to look at)?$/, (t, school, count, open) => `Comentários sobre sua redação${school ? ` para ${school}` : ''}: ${n(count, 'nota', 'notas')}${open ? `, ${open} para revisar` : ''}`],
  [/^Feedback on your (.*?)\s*draft: (\d+) notes?(?:, (\d+) to look at)?$/, (t, school, count, open) => `Comentários sobre seu rascunho${school ? ` para ${school}` : ''}: ${n(count, 'nota', 'notas')}${open ? `, ${open} para revisar` : ''}`],
  [/^Add this to your story: (.+)$/, (t, what) => `Adicione isto à sua história: ${low(t(what))}`],
  [/^(Mark as done|Mark as not done|Remind me|Turn off): (.+)$/, (t, act, what) => `${{ 'Mark as done': 'Marcar como feito', 'Mark as not done': 'Marcar como pendente', 'Remind me': 'Me lembrar', 'Turn off': 'Desativar' }[act]}: ${t(what)}`],
  [/^([^:]{2,30}): missing\. Add in chat$/, (t, what) => `${t(what)}: falta. Adicione no chat`],
  [/^([^:]{2,30}): (.+)\. Change in chat$/, (t, what, value) => `${t(what)}: ${t(value)}. Mudar no chat`],
];

export default { code: 'pt', words: { ...catalog.words, ...wishes.words, ...pageWords, ...words }, patterns: [...catalog.patterns, ...wishes.patterns, ...patterns, ...pagePatterns] };
