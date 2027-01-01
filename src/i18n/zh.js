// Simplified Chinese. This file has the Advisor screen: menu, goal line, chat,
// cards, Progress and bell. The other screens are in zh-pages.js.
import { patterns as pagePatterns, words as pageWords } from './zh-pages.js';
import { zh as wishes } from './wishes.js';
import { zh as catalog } from './catalog.js';

const MONTHS = { January: '1月', February: '2月', March: '3月', April: '4月', May: '5月', June: '6月', July: '7月', August: '8月', September: '9月', October: '10月', November: '11月', December: '12月',
  Jan: '1月', Feb: '2月', Mar: '3月', Apr: '4月', Jun: '6月', Jul: '7月', Aug: '8月', Sep: '9月', Sept: '9月', Oct: '10月', Nov: '11月', Dec: '12月',
  Monday: '周一', Tuesday: '周二', Wednesday: '周三', Thursday: '周四', Friday: '周五', Saturday: '周六', Sunday: '周日' };
const month = text => MONTHS[text] || text;
const day = text => String(text).replace(/^(\d+) ([A-Z][a-z]+)/, (_, number, name) => `${month(name)}${number}日`);
const M = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec';

const words = {
  // Menu and account
  Dashboard: '总览', Advisor: '顾问', Workspace: '工作台', Community: '社区', 'Live Chat': '实时聊天', Requested: '已申请',
  'AI plan': 'AI 套餐', 'AI + Strategy': 'AI + 专属指导', 'AI + Strategy plan': 'AI + 专属指导套餐', 'Free plan': '免费套餐', Free: '免费', AI: 'AI',
  'See plans': '查看套餐', 'Request sent': '申请已发送', 'Main menu': '主菜单', Menu: '菜单', 'Account menu': '账户菜单',
  'Settings and billing': '设置与付费', Help: '帮助', Language: '语言', 'New session': '全新开始', 'Sign out': '退出登录', 'Start new': '重新开始', Cancel: '取消', Close: '关闭',
  'Start a new chat? Your CV, result, school list and essays are kept.': '开始新对话？你的简历、分析结果、选校清单和文书都会保留。',
  'Start a new session? This deletes your chat, profile, result, school list, documents, essays, tasks and reminders. It cannot be undone.': '要全新开始吗？这会删除你的对话、个人档案、分析结果、选校清单、文档、文书、任务和提醒，且无法撤销。',

  // School bubbles, the school panel and the essay beside the chat
  Chat: '聊天', 'My schools': '我的学校', 'My story': '我的故事', Files: '文件', 'My progress': '我的进度', Settings: '设置', School: '学校',
  date: '日期', day: '天', days: '天', past: '已过', Sent: '已提交', 'Date passed': '日期已过', 'Due date': '截止日期',
  'Check it on the school’s site': '请到学校官网核实', 'It is on the school’s site': '以学校官网为准',
  'Add it once, for every school': '添加一次，所有学校通用', 'Shared by all your schools': '所有学校共用', 'Opens with the AI plan': '开通 AI 套餐后可用', 'Why you, and why now': '为什么是你、为什么是现在',
  Essay: '文书', essay: '文书', Recommenders: '推荐人', 'Everyone said yes': '大家都同意了', 'Tap when everyone has said yes': '所有人都同意后点这里',
  'Send it': '提交申请', 'Tap when your application is in': '提交申请后点这里', 'Change my schools': '更换学校', 'Back to the school': '返回学校页面',
  'Draft written. Feedback is next': '初稿已写好，下一步看反馈', 'Every note looked at': '所有批注都看过了', 'Not saved. Try again.': '未保存，请重试。',
  Answered: '已回答', 'Added to your draft, in your words.': '已用你的原话添加到草稿。',
  'Your next message goes into your essay.': '你的下一条消息会写进文书。', 'Okay. Your essay stays as it is.': '好的，文书保持原样。',
  'What would you say there? Tell me like you would tell a friend.': '这里你想说什么？像跟朋友聊天那样告诉我。', 'What would you say there?': '这里你想说什么？', 'Tell me like you would tell a friend.': '像跟朋友聊天那样告诉我。',
  'It is in your essay, in your words. Read it once in place and change anything you like.': '已经用你的原话写进文书了。放在原文里读一遍，想改哪里都可以。',

  // Goal line and next step
  'Know where you stand': '了解自己的位置', 'Choose schools': '选校', 'Your story': '你的故事', Essays: '文书', 'Ready to apply': '准备提交申请',
  'Explore directions': '探索方向', 'Try one out': '试一试', 'Choose your direction': '确定你的方向',
  Done: '已完成', Now: '现在', Next: '下一步', Later: '以后', Today: '今天',
  'Set your goal: what are you applying for?': '设定目标：你要申请什么？', 'Goal: find your career direction': '目标：找到你的职业方向',
  'Say what you are applying for': '说说你要申请什么', 'Add your CV or background': '添加简历或个人经历', 'Get your analysis': '获取你的分析', 'Answer the last questions': '回答最后几个问题',
  'Your plan request is sent': '套餐申请已发送', 'Choose your plan': '选择套餐', 'Send your plan request': '发送套餐申请', 'Explore a direction with your advisor': '和顾问一起探索一个方向',
  'Name a country or your own schools': '说一个国家或你心仪的学校', 'Search for schools once more': '再搜索一次学校', 'Get your school list': '获取选校清单', 'Choose 3 to 5 schools': '选 3 到 5 所学校',
  'Check your story': '检查你的故事', 'Write your MBA story': '写你的 MBA 故事', 'Write your application story': '写你的申请故事', 'Add your CV': '添加简历', 'Start your first essay': '开始写第一篇文书', 'Practise an interview': '练习一次面试',
  'Keep testing your direction': '继续验证你的方向', 'Check your dates and send your applications': '核对日期并提交申请',

  // The first questions and their answers
  'What are you applying for?': '你要申请什么？', "Another master's degree": '其他硕士学位', 'PhD or doctorate': '博士', Undergraduate: '本科', 'Career direction': '职业方向',
  "Send me your CV and I'll show you where you stand.": '把简历发给我，我帮你看看现在的水平。', 'Upload my CV': '上传简历', "I don't have a CV": '我还没有简历', 'My CV': '我的简历',
  'PDF or Word': 'PDF 或 Word', '. Drop it here, or choose it.': '。拖到这里，或点击选择。', 'Choose file': '选择文件', 'Your CV file': '你的简历文件',
  'What do you want to do right after the program?': '毕业后你最想做什么？', Consulting: '咨询', 'Product or tech': '产品或科技', 'Finance or investing': '金融或投资', 'My own company': '自己创业',
  'Where do you want to study?': '你想去哪里读书？', USA: '美国', UK: '英国', Europe: '欧洲', 'Open to anywhere': '哪里都可以',
  'When do you want to apply?': '你打算什么时候申请？', 'This round (January)': '本轮（1月）', 'Next autumn': '明年秋季', 'This spring (Round 3)': '今年春季（第三轮）', 'This autumn': '今年秋季', 'Not sure yet': '还没想好', "I'm not sure yet.": '我还没想好。',
  'What is your job now?': '你现在做什么工作？', 'How long have you worked?': '你工作多久了？', 'Under 2 years': '不到 2 年', '2 to 4 years': '2 到 4 年', '5 to 7 years': '5 到 7 年', '8 years or more': '8 年及以上', 'What is one thing you are proud of at work?': '工作中让你最自豪的一件事是什么？',
  'I can come to that after these questions.': '回答完这几个问题后我们再聊这个。', 'I need a number of years, like “6”, or one of these.': '请告诉我工作年数，比如“6”，或从下面选一个。', 'A few words are enough, or choose “Not sure yet”.': '简单几个字就行，也可以选“还没想好”。',
  'Should I recommend schools, or do you have some in mind?': '要我推荐学校吗，还是你已经有目标了？',

  // The message box
  'Conversation with your AI advisor': '与 AI 顾问的对话', 'Answer in your own words': '用自己的话回答', 'Ask, or tell me what changed': '提问，或告诉我有什么变化', 'Type your answer': '输入你的回答', 'Send message': '发送消息', Stop: '停止',
  'Ask a question, or add your CV to start.': '提个问题，或添加简历开始。',
  'Saved to your account.': '已保存到你的账户。', 'Saving…': '保存中…', 'Not saved yet. Trying again.': '尚未保存，正在重试。', 'Your Pathway team can read this chat.': '你的 Pathway 团队可以看到这段对话。', 'Loading your account…': '正在加载你的账户…',

  // Waiting, and what to do when it did not work
  'Reading your CV': '正在阅读你的简历', 'Reading your draft': '正在阅读你的草稿', 'Building your school list': '正在生成选校清单', Thinking: '思考中', 'Writing a reply': '正在回复',
  'Your CV is saved': '简历已保存', 'Saving your CV': '正在保存简历', 'Reading your background': '正在了解你的经历', 'Writing notes on your draft': '正在批注你的草稿', 'Matching schools to your profile': '正在按你的背景匹配学校',
  'You can keep writing. Your text is not changed.': '你可以继续写，原文不会被改动。', 'This can take a few minutes.': '可能需要几分钟。', 'This can take a minute or more.': '可能需要一分钟或更久。', 'Only part of your CV was read. Check the result, or paste the rest.': '只读到了简历的一部分。请检查结果，或粘贴剩下的内容。',
  'Still working.': '还在处理中。', 'Your CV is saved, so nothing is lost if you reload.': '简历已保存，刷新页面也不会丢失。', 'Taking longer than usual.': '比平时花的时间长。',
  'Try again': '重试', 'Keep waiting': '继续等待', 'Send again': '重新发送', 'Ask for the rest': '获取剩余内容', 'This answer was cut short.': '这条回答没有说完。', 'Paste the text': '粘贴文字', 'Choose another file': '换一个文件', 'Choose your file again': '重新选择文件', 'Answer three questions instead': '改为回答三个问题',
  'Sign in again': '重新登录', 'Contact us': '联系我们', 'You are signed out.': '你已退出登录。', 'Stopped. Your draft is unchanged.': '已停止，草稿没有改动。', 'The feedback did not come through. Your draft is unchanged.': '反馈没有生成，草稿没有改动。', 'Stopped. Your message is kept.': '已停止，你的消息还在。',
  "I couldn't finish reading your CV.": '我没能读完你的简历。', 'It is saved.': '它已保存。', "I couldn't build your school list. Your profile is saved.": '没能生成选校清单。你的档案已保存。', "I couldn't build a new school list. Your earlier list is unchanged.": '没能生成新的选校清单，之前的清单保持不变。', 'Your message did not get a reply. It is kept.': '你的消息没有收到回复，内容已保留。',
  'No feedback this time. Your draft is unchanged.': '这次没有生成反馈，草稿没有改动。', 'Your CV was not checked.': '简历没有完成检查。', 'Your school list was not built.': '选校清单没有生成。', 'Your message was not answered.': '你的消息没有得到回复。', 'Generate my school list': '生成我的选校清单',

  // The result
  'Main insight': '核心发现', 'Where you stand today': '你目前的水平', 'From your CV': '来自你的简历', 'From your answers': '来自你的回答', Strong: '优势', 'To work on': '待提升',
  'Work experience': '工作经历', Leadership: '领导力', 'Growth in your role': '岗位成长', Results: '成果', 'Test score': '考试成绩', Studies: '学业', 'Your goal': '你的目标', Recommenders: '推荐人', 'International experience': '国际经历', 'Outside work': '工作之外', Research: '科研', 'Room to grow': '成长空间', 'What sets you apart': '你的独特之处', 'Why this degree': '为什么读这个学位',
  'Say what your role is and what you own': '说明你的职位和负责的内容', 'Add one example with what changed': '补充一个带来改变的例子', 'Say how your role has grown': '说说你的职责如何成长', 'Add a result with a number': '补充一个有数字的成果', 'Add your grades and studies': '添加成绩和学习经历', 'Add your score, or the date your test is booked': '添加考试成绩或已预约的考试日期', 'Say why this degree and why now': '说明为什么读这个学位、为什么是现在', 'Name the role you want afterwards': '说出毕业后想做的职位', 'Name who will recommend you': '说说谁会为你写推荐信', 'Add any work or study across countries': '补充跨国工作或学习经历', 'Add something you do outside work': '补充一件工作之外做的事', 'Add research or project work': '补充科研或项目经历',
  'This is guidance, not a prediction of admission.': '这只是参考建议，不代表录取预测。', 'Schools come first: which gap matters most depends on where you apply.': '先定学校：哪个短板最关键，取决于你申请哪里。',
  'Show schools': '查看学校', 'I have schools in mind': '我有目标学校', 'Something is wrong here': '这里有错误', 'Recommend schools for me': '给我推荐学校',
  'Your analysis is ready.': '你的分析出来了。', 'Do you want me to recommend schools, or do you have some in mind?': '要我推荐学校吗，还是你已经有目标了？', 'Your analysis is updated. Your schools are kept.': '分析已更新，你的学校保持不变。', 'Do you already have specific schools, or do you want recommendations?': '你已经有目标学校了吗，还是需要我推荐？',
  'One thing to try this week: talk to someone who does work you are curious about, and note what you liked.': '这周可以试一件事：找一位从事你感兴趣工作的人聊聊，记下你喜欢的部分。',

  // Schools
  'Schools to start with': '先从这些学校看起', 'Your schools': '你的学校', 'Still to work on for most:': '多数学校还需要提升：', 'Strong Fit': '高度匹配', Possible: '有机会', Stretch: '冲刺', Add: '添加', Added: '已添加', Helps: '加分项',
  'Pick 3 to 5.': '选 3 到 5 所。', 'Fit compares your profile with each school; it is not your chance of admission.': '匹配度是把你的背景和各校作比较，不代表录取概率。', 'Show fewer': '收起', 'Add at least one school': '至少添加一所学校',
  'Your matched schools are ready.': '匹配学校已经选好了。', 'Your target schools are saved.': '目标学校已保存。', 'Add date': '添加日期', 'Add the date each application is due, and you get a reminder a week before.': '添加每份申请的截止日期，我们会提前一周提醒你。', Change: '修改', 'See example essay feedback': '查看文书反馈示例', 'Write an essay': '写文书',
  'In a country you ruled out': '位于你排除的国家', 'Not on your current list': '不在当前清单中', 'Location not confirmed': '地点未确认', 'Official figures for this program are not verified yet.': '该项目的官方数据尚未核实。',
  'This list was made before you changed your countries.': '这份清单是在你修改国家之前生成的。', 'Build a new list': '生成新清单', 'Hide them': '隐藏', 'Show them': '显示', 'Get the rest': '获取其余部分', 'Hide the others': '隐藏其他', 'Show the others': '显示其他', 'I searched again and found none.': '我又搜索了一次，没有找到。',
  Save: '保存', 'Remove date': '删除日期', 'Remove reminder': '删除提醒', 'No reminder for this date.': '这个日期没有提醒。', 'A reminder is set 7 days before.': '已设置提前 7 天提醒。', Passed: '已过期', 'The date was not saved.': '日期未保存。',
  'a confirmed recommender': '一位确认的推荐人', 'No recommender confirmed yet': '还没有确认推荐人', 'GMAT score': 'GMAT 成绩',

  // The plan
  'With the plan you start on your MBA story: why each school should believe your goal.': '开通套餐后，先写你的 MBA 故事：为什么每所学校都该相信你的目标。', 'With the plan you start on your application story: why each school should believe your goal.': '开通套餐后，先写你的申请故事：为什么每所学校都该相信你的目标。',
  'AI plan: $150 one-time, 3 months of access.': 'AI 套餐：一次性 150 美元，可使用 3 个月。', 'Everything in Free': '包含免费套餐全部功能', 'AI guidance after your analysis': '分析之后持续的 AI 指导', 'CV and essay feedback and rewrites': '简历和文书的反馈与改写', 'Practice questions for admission tests': '入学考试练习题', 'Scholarship suggestions': '奖学金推荐', 'Community with others applying to your schools': '和申请同一学校的人交流的社区',
  'It opens at once.': '立即开通。', 'Nothing is charged now.': '现在不会收费。', 'Our team contacts you about payment.': '付款事宜我们的团队会联系你。', 'Choose AI plan': '选择 AI 套餐', 'Request AI plan': '申请 AI 套餐', 'Compare plans': '对比套餐', 'Not now': '暂时不用', 'Opening…': '开通中…', 'Sending…': '发送中…', 'Send request': '发送申请',
  'Sending a request does not charge you.': '发送申请不会收费。', 'Not sent. Try again.': '未发送，请重试。', 'The plan was not changed. Try again.': '套餐未更改，请重试。', 'Plan request': '套餐申请', 'Nothing has been charged.': '没有产生任何费用。', 'Your plan is not active yet.': '你的套餐尚未开通。', 'Add application dates': '添加申请日期',
  'While you wait, add the date each application is due. It is free, and you get a reminder a week before.': '等待期间，先添加每份申请的截止日期。这是免费的，我们会提前一周提醒你。', 'Your dates are in. There is nothing else you need to do until the plan is switched on; your work is saved.': '日期已添加。套餐开通前你无需做别的，内容都已保存。',
  'Your work is saved.': '你的内容已保存。', 'See the AI plan': '查看 AI 套餐', 'AI is your plan. Your story, essays and Community are open.': '你现在是 AI 套餐。故事、文书和社区都已开放。',
  'Your free analysis is complete, and your work is saved.': '免费分析已完成，内容已保存。', 'To continue with essays, practice tests and your next steps, choose a plan.': '想继续写文书、做模拟题、推进下一步，请选择套餐。',
  'Your AI plan is on.': 'AI 套餐已开通。', 'Your AI + Strategy plan is on.': 'AI + 专属指导套餐已开通。', 'Live Chat is open.': '实时聊天已开放。', 'We are assigning your strategist.': '正在为你分配专属规划师。', 'You will see their name in Live Chat.': '分配后你会在实时聊天里看到对方的名字。',

  // The story
  "What's the specific moment or experience that convinced you this is the right path?": '是哪个具体时刻或经历让你确信这条路适合你？', 'What concrete impact do you want to have in 5-10 years?': '5 到 10 年后，你想带来什么具体的影响？', 'Is there a gap, career pivot, or unconventional element in your background we should address?': '你的经历中有没有空档期、转行或与众不同之处需要说明？', 'What makes you distinctive compared to a typical applicant for your chosen schools?': '和目标学校的一般申请者相比，你有什么不同？',
  Draft: '草稿', Confirmed: '已确认', 'Your application story': '你的申请故事', 'Where it leads': '通向哪里', 'What proves it': '用什么证明', 'What they may question': '招生官可能质疑什么', 'Your answer:': '你的回答：',
  'Why this degree, each school and more': '为什么读这个学位、选每所学校等', 'Why this degree and more': '为什么读这个学位等', 'Why now': '为什么是现在', 'For each school': '针对每所学校', 'Lead with': '重点突出', 'Keep in the background': '淡化处理', 'More proof': '更多佐证', 'Other questions': '其他问题', 'Directions not chosen': '未选择的方向', 'The full draft': '完整草稿',
  'Yes, this is my story': '对，这就是我的故事', 'Change something': '改一改', 'Build your story': '打造你的故事', 'Build my story': '打造我的故事', 'An earlier version of your story.': '这是你故事的旧版本。', 'Your story is ready.': '你的故事写好了。', 'Does it feel true?': '像你吗？',
  'Your story is saved.': '故事已保存。', 'Your CV and essays will follow it.': '你的简历和文书会围绕它展开。', 'You can change it any time in Workspace, under Your story.': '你随时可以在工作台的“你的故事”里修改。', 'You can change it any time under Your story.': '你随时可以在“你的故事”里修改。',
  'I could not save your story just now.': '刚才没能保存你的故事。', 'Your draft is still here.': '草稿还在。', 'Please try again.': '请重试。', 'Essay feedback': '文书反馈', 'Open draft': '打开草稿',

  // Reminders and the bell
  Reminders: '提醒', Updates: '动态', 'None yet. Set one from the chat or from your next steps.': '还没有提醒。可以在聊天或下一步计划里设置。', 'Due now': '到期', 'Open in chat': '在聊天中打开', 'Got it': '知道了', 'Document saved': '文档已保存', 'Document needs review': '文档待检查', 'From your plan': '来自你的计划', 'Turn off': '关闭', 'Your next step': '你的下一步', 'Plan request sent': '套餐申请已发送',
  'Remind me later': '稍后提醒', 'Remind me': '提醒我', 'End for now': '先到这里', 'When should I ask you again?': '什么时候再问你？', 'Tomorrow after work': '明天下班后', 'Tomorrow morning': '明天早上', 'Sunday morning': '周日早上', 'In a week': '一周后', 'Reminder, due now': '提醒：到时间了', 'Answer now': '现在回答', 'Help me start': '帮我开头', 'Remind me tomorrow': '明天提醒我', 'Back to our chat': '回到对话',

  // Progress
  Progress: '进度', 'Your progress': '你的进度', 'Where you are': '你现在在哪一步', 'Key figures': '关键数据', 'Years of work': '工作年限', 'Team size': '团队规模', 'People you led': '带过的人数', 'GMAT or GRE': 'GMAT 或 GRE', 'Your score': '你的成绩', 'As you shared it': '按你提供的信息', 'Not shared yet': '尚未提供', 'Target schools': '目标学校', 'On your list': '清单中', 'None chosen yet': '还没选',
  'Your story, checked': '故事完整度', of: '/', parts: '项', Work: '工作', Result: '成果', 'MBA goal': 'MBA 目标', Goal: '目标', Experience: '经历', 'Missing, add it': '缺少，去补充', 'Not yet': '还没有', 'Next steps': '下一步', 'Other to-dos': '其他待办', 
  'Path to applying': '申请路线', 'Finish your story': '完成你的故事', 'Round 1': '第一轮', 'Round 2': '第二轮', 'Round 3': '第三轮', 'Many Round 2 deadlines fall in early January.': '很多第二轮截止日期在 1 月初。', "Check each school's date now.": '现在就核对每所学校的日期。', 'Dashed bars are suggestions.': '虚线条是建议时间。', 'The thin line is today.': '细线表示今天。',
  'Your targets are set. Your strategy comes next.': '目标已定，接下来制定策略。', 'This decides which parts of your story each school sees first.': '这决定每所学校先看到你故事的哪一部分。', 'Your targets are set. Essays come next.': '目标已定，接下来写文书。', 'Start with the school you care about most.': '从你最在意的学校开始。', 'Your school list is ready. Choose your targets.': '选校清单好了，选出你的目标。', 'Pick the few you like most. Everything after this is shaped around them.': '挑出最喜欢的几所，之后的一切都围绕它们来。',
  'Your strategy is set. Your CV comes next.': '策略已定，接下来是简历。', 'It should tell the same story as your application.': '简历应和申请讲同一个故事。', 'Your application is taking shape.': '你的申请正在成形。', 'Keep your essays and next steps moving.': '继续推进文书和下一步。', 'Your story is complete. Schools come next.': '故事完成了，接下来选校。', 'All four parts are in place, so a school list can be matched to who you are.': '四个部分都齐了，可以按你的情况匹配学校。',
  'Confirm whether a standardized test is required and add a relevant test plan.': '确认是否需要标化考试，并添加备考计划。', 'Confirm your strongest direct evaluator recommender and the achievement they can describe.': '确认最合适的直接评价人作推荐人，以及对方能描述哪项成就。',
  ...Object.fromEntries(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(name => [name, month(name)])),
};

const patterns = [
  [/^Good (morning|afternoon|evening), (.+)$/, (t, part, name) => `${{ morning: '早上好', afternoon: '下午好', evening: '晚上好' }[part]}，${name}`],
  [/^Hi(?: ([^.?!]{1,40}))?\.$/, (t, name) => `你好${name ? `，${name}` : ''}。`],
  [/^(“.+”) (.+)$/, (t, quote, rest) => `${quote}${t(rest)}`],
  [/^(.+) saved to Documents\.$/, (t, name) => `${name === 'Document' ? '文档' : name}已保存到“文档”。`],
  [/^(.+) is saved but still needs review\.$/, (t, name) => `${name} 已保存，但还需要检查。`],
  [/^(.+) is available in Documents\.$/, (t, name) => `${name} 可在“文档”中查看。`],
  [/^Welcome back, ([^.]+)\. This is where you stopped\.$/, (t, name) => `欢迎回来，${name}。上次你停在这里。`],
  [/^Goal: university(?:, grade (\d+))?$/, (t, grade) => `目标：大学${grade ? `，${grade} 年级` : ''}`],
  [/^Goal: ([^,]+), (\w+) round$/, (t, degree, name) => `目标：${t(degree)}，${month(name)}轮次`],
  [/^Goal: ([^,]+)(?:, (.+))?$/, (t, degree, when) => `目标：${t(degree)}${when ? `，${t(when)}` : ''}`],
  [/^Now: (.+), step (\d) of (\d)$/, (t, doing, at, all) => `当前：${t(doing)}（第 ${at}/${all} 步）`],
  [/^(.+)\. Step (\d) of (\d)\.$/, (t, doing, at, all) => `${t(doing)}。第 ${at} 步，共 ${all} 步。`],
  [/^[Ff]ix note (\d+) of (\d+)$/, (t, at, all) => `修改第 ${at} 条批注（共 ${all} 条）`],
  [/^(\d+) unread$/, (t, count) => `${count} 条未读`],
  [/^Reminders: (\d+) due, (\d+) coming up(?:, (\d+) new updates)?$/, (t, due, soon, news) => `提醒：${due} 条到期，${soon} 条即将到来${news ? `，${news} 条新动态` : ''}`],
  [/^Reminder set: (.+)\. You can turn it off in the bell\.$/, (t, when) => `已设置提醒：${t(when)}。可以在铃铛里关闭。`],
  [/^(Today|Tomorrow), (\d+:\d+)$/, (t, which, time) => `${which === 'Today' ? '今天' : '明天'} ${time}`],
  [/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d+:\d+)$/, (t, name, time) => `${month(name)} ${time}`],
  [new RegExp(`^(\\d{1,2} (?:${M}))( \\d{4})?(, \\d+:\\d+)?$`), (t, date, year, time) => `${year ? `${year.trim()}年` : ''}${day(date)}${time ? ` ${time.replace(/^, /, '')}` : ''}`],
  [new RegExp(`^By (\\d{1,2} (?:${M}))$`), (t, date) => `${day(date)}前`],
  [new RegExp(`^Reminder (\\d{1,2} (?:${M}))\\.$`), (t, date) => `提醒：${day(date)}。`],
  [new RegExp(`^: (${M})(?: to (${M}))?$`), (t, from, to) => `：${month(from)}${to ? `至${month(to)}` : ''}`],
  [/^Request sent on (.+?)\. Your plan is not active yet\.( Nothing has been charged\.)?$/, (t, date, none) => `申请已于${day(date)}发送。你的套餐尚未开通。${none ? '没有产生任何费用。' : ''}`],
  [/^We'll send this with (.+)\.$/, (t, email) => `我们会用 ${email} 发送。`],
  [/^Your strategist is (.+)\.$/, (t, name) => `你的专属规划师是 ${name}。`],
  [/^Text read from (.+)$/, (t, file) => `从 ${file} 读取的文字`],
  [/^Reading (\S.*\.\w{2,5})$/, (t, file) => `正在读取 ${file}`],
  [/^We could not read (.+) this time\.$/, (t, file) => `这次没能读取 ${file}。`],
  [/^We could not read (.+)\. Choose it again, or another file\.$/, (t, file) => `没能读取 ${file}。请重新选择，或换一个文件。`],
  [/^(\S.*\.\w{2,5}) was not read\.$/, (t, file) => `${file} 未能读取。`],
  [/^Strongest so far: (.+)\.$/, (t, what) => `目前最强项：${t(what)}。`],
  [/^First gap: (.+)\.$/, (t, what) => `首要短板：${t(what)}。`],
  [/^You said "(.+)"\. Add the role and the sector you want\.$/, (t, goal) => `你说的是“${t(goal)}”。请补充你想要的职位和行业。`],
  [/^Fit (\d+)$/, (t, fit) => `匹配度 ${fit}`],
  [/^Admits ([\d.]+)%$/, (t, rate) => `录取率 ${rate}%`],
  [/^Essay (\d+) words?$/, (t, count) => `文书：${count} 词`],
  [/^See all (\d+)$/, (t, count) => `查看全部 ${count} 项`],
  [/^Save (\d+) schools?$/, (t, count) => `保存 ${count} 所学校`],
  [/^Outside (.+)$/, (t, place) => `${t(place)}以外`],
  [/^Not in (.+)$/, (t, place) => `不在${t(place)}`],
  [/^Search for schools in (.+)$/, (t, place) => `搜索${t(place)}的学校`],
  [/^None of the suggested schools is in (.+?)\.$/, (t, place) => `推荐的学校都不在${t(place)}。`],
  [/^(\d+) suggested schools? (?:is|are) not in (.+), so (?:it is|they are) left off\.$/, (t, count, place) => `有 ${count} 所推荐学校不在${t(place)}，所以没有显示。`],
  [/^(\d+) schools? in a country you ruled out (?:is|are) not shown\.$/, (t, count) => `有 ${count} 所学校位于你排除的国家，未显示。`],
  [/^Only (\d+) schools? came through\.$/, (t, count) => `只返回了 ${count} 所学校。`],
  [/^Admit rate from (.+)$/, (t, source) => `录取率来源：${source === 'the school' ? '学校' : source}`],
  [/^(Add|Added) (?!date\b|the\b|your\b|a\b|any\b|one\b)(.+)$/, (t, state, name) => `${state === 'Add' ? '添加' : '已添加'} ${name}`],
  [/^Add date for (.+)$/, (t, name) => `为 ${name} 添加日期`],
  [/^Due date for (.+)$/, (t, name) => `${name} 的截止日期`],
  [/^Change the date for (.+), (\d.+)$/, (t, name, date) => `修改 ${name} 的日期（${t(date)}）`],
  [/^Your next message goes into your (.+) essay\.$/, (t, school) => `你的下一条消息会写进 ${school} 的文书。`],
  [/^Sent on (\d+ [A-Z][a-z]+)$/, (t, at) => `已于${day(at)}提交`],
  [/^(\d+) days?$/, (t, count) => `${count} 天`],
  [/^(an?) (GMAT|GRE|LSAT|MCAT|SAT|ACT|IELTS|TOEFL) score( and a confirmed recommender)?(\.?)$/, (t, a, test, who, end) => `${test} 成绩${who ? '和一位确认的推荐人' : ''}${end ? '。' : ''}`],
  [/^My schools: (.+)\.$/, (t, names) => `我的学校：${names}。`],
  [/^(?:Start here: )tell me in a few lines about the moment that made you want ([^.]+)\.$/, (t, what) => `从这里开始：用几句话告诉我，是哪个时刻让你想要${{ "an Executive MBA": "读 Executive MBA", "an LLM": "读 LLM", "to study law": "学法律", "a master's": "读硕士", "a public policy master's": "读公共政策硕士", "to study medicine": "学医", "a PhD": "读博士", 'an MBA': '读 MBA', 'this degree': '读这个学位', consulting: '做咨询', 'product or tech': '做产品或科技', 'finance or investing': '做金融或投资', 'your own company': '自己创业' }[what] || what}。`],
  [/^Let's write your (MBA|application) story\.$/, (t, kind) => (kind === 'MBA' ? '我们来写你的 MBA 故事。' : '我们来写你的申请故事。')],
  [/^You told me: (“.+”)$/, (t, said) => `你跟我说过：${said}`],
  [/^Your story is updated \(version (\d+)\)\.$/, (t, version) => `你的故事已更新（第 ${version} 版）。`],
  [/^Feedback on your (.*?)\s*essay: (\d+) notes?(?:, (\d+) to look at)?$/, (t, school, count, open) => `${school ? `${school} ` : ''}文书反馈：${count} 条批注${open ? `，${open} 条待查看` : ''}`],
  [/^Feedback on your (.*?)\s*draft: (\d+) notes?(?:, (\d+) to look at)?$/, (t, school, count, open) => `${school ? `${school} ` : ''}草稿反馈：${count} 条批注${open ? `，${open} 条待查看` : ''}`],
  [/^Add this to your story: (.+)$/, (t, what) => `把这个加进你的故事：${t(what)}`],
  [/^(Mark as done|Mark as not done|Remind me|Turn off): (.+)$/, (t, act, what) => `${{ 'Mark as done': '标记为完成', 'Mark as not done': '标记为未完成', 'Remind me': '提醒我', 'Turn off': '关闭' }[act]}：${t(what)}`],
  [/^([^:]{2,30}): missing\. Add in chat$/, (t, what) => `${t(what)}：缺少。去聊天里补充`],
  [/^([^:]{2,30}): (.+)\. Change in chat$/, (t, what, value) => `${t(what)}：${t(value)}。去聊天里修改`],
];

export default { code: 'zh', stop: '。', gap: '', words: { ...catalog.words, ...wishes.words, ...pageWords, ...words }, patterns: [...catalog.patterns, ...wishes.patterns, ...patterns, ...pagePatterns] };
