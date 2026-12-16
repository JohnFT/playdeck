import type { AnswerOption, GrammarTopic, QuestionDefinition } from '@bla/game-models';

/**
 * Question bank for "My Bucket List". Facts about John come only from
 * design/references/bucket-list-source.pdf. Answer keys live here; in live sessions
 * only the server imports this module (see docs/adr/0003-answer-keys.md).
 */

type Opt = [id: string, text: string];
const opts = (...o: Opt[]): AnswerOption[] => o.map(([id, text]) => ({ id, text }));

const mc = (
  id: string,
  checkpointId: string,
  text: string,
  options: Opt[],
  correct: string,
  grammarTopic: GrammarTopic,
  explanation: string,
  extra: Partial<QuestionDefinition> = {},
): QuestionDefinition => ({
  id,
  type: 'multiple-choice',
  text,
  options: opts(...options),
  grammarTopic,
  difficulty: 2,
  timeLimitSec: 20,
  maxPoints: 1000,
  checkpointId,
  answer: { kind: 'choice', optionId: correct },
  explanation,
  ...extra,
});

const order = (
  id: string,
  checkpointId: string,
  tokens: string[],
  accepted: string[][],
  grammarTopic: GrammarTopic,
  explanation: string,
): QuestionDefinition => ({
  id,
  type: 'sentence-order',
  text: 'Put the words in the correct order.',
  options: [],
  tokens,
  grammarTopic,
  difficulty: 2,
  timeLimitSec: 40,
  maxPoints: 1000,
  checkpointId,
  answer: { kind: 'order', accepted },
  explanation,
});


/** Sentence-builder question from the words in the right order; the tiles are shown scrambled (deterministically). */
const ord = (id: string, checkpointId: string, words: string[], grammarTopic: GrammarTopic, explanation: string): QuestionDefinition => {
  const h = (w: string) => [...(id + w)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  let tokens = [...words].sort((a, b) => h(a) - h(b));
  if (tokens.join(' ') === words.join(' ')) tokens = [...words].reverse();
  return order(id, checkpointId, tokens, [words], grammarTopic, explanation);
};

const ABCD = (a: string, b: string, c: string, d: string): Opt[] => [
  ['a', a],
  ['b', b],
  ['c', c],
  ['d', d],
];

export const BUCKET_LIST_QUESTIONS: QuestionDefinition[] = [
  // 10 questions per checkpoint (7 for the main mini-game + 3 for the secondary one); each play picks 3 + 2 at random.
  // Facts from John's bucket list text (Parts 1–4). Sports: tennis and soccer (John's correction).

  // ------------------------------------------------ English Academy — Unlock the Words (main)
  ord('ea-q1', 'english-academy', ['I', 'have been', 'working', 'hard', 'to improve my English'], 'present-perfect-continuous',
    'An action that started in the past and continues now: have been + verb-ing.'),
  ord('ea-q2', 'english-academy', ['I', 'have had', 'several', 'opportunities', 'to advance professionally'], 'past-participles',
    '“Had” is the past participle of “have”: I have had.'),
  ord('ea-q3', 'english-academy', ['I', "haven't", 'reached', 'a C1 level', 'yet'], 'yet',
    '“Yet” goes at the end of negative present perfect sentences.'),
  ord('ea-q4', 'english-academy', ['I', 'am going to', 'take', 'additional', 'online courses'], 'be-going-to',
    'A decided plan: am going to + base verb.'),
  ord('ea-q5', 'english-academy', ['I', 'am going to', 'continue', 'attending', 'English classes'], 'be-going-to',
    'A decided plan: am going to + base verb.'),
  ord('ea-q6', 'english-academy', ['I', 'will', 'connect with', 'people', 'who communicate in English'], 'will',
    'Will + base verb (no “to”).'),
  ord('ea-q7', 'english-academy', ['I', 'may', 'travel to', 'the United States', 'next year'], 'may',
    'May + base verb = a possibility in the future.'),
  // ------------------------------------------------ English Academy — Fix the Mistake (secondary)
  mc('ea-q8', 'english-academy', 'Fix the mistake: “My English level have been my biggest obstacle.”',
    ABCD('My English level has been my biggest obstacle.', 'My English level have be my biggest obstacle.', 'My English level has be my biggest obstacle.', 'My English level having been my biggest obstacle.'),
    'a', 'present-perfect', '“My English level” is singular, so it takes “has been”.', { type: 'grammar-correction' }),
  mc('ea-q9', 'english-academy', 'Fix the mistake: “I have just start thinking about learning another language.”',
    ABCD('I have just start to think about another language.', 'I have just started thinking about learning another language.', 'I just have started thinking about learning another language.', 'I have started just thinking about learning another language.'),
    'b', 'just', 'have + just + past participle: I have just started.', { type: 'grammar-correction' }),
  mc('ea-q10', 'english-academy', 'Listening: Which languages would John love to learn after reaching C1?',
    ABCD('French or German', 'Italian or Mandarin', 'Portuguese or Japanese', 'Only English'), 'b', 'present-perfect',
    'Once he reaches C1, he would love to learn Italian or Mandarin.', { type: 'listening' }),

  // ------------------------------------------------ Tech Company — Job Interview Simulator (main)
  mc('tc-q1', 'tech-company', 'Recruiter: “Have you worked for large international companies?”',
    ABCD('Yes, I have. I have already worked for large international companies.', 'Yes, I did already.', 'Yes, I have already work there.', 'No, I never have worked.'),
    'a', 'already', 'Answer with “Yes, I have” + have already + past participle.', { type: 'dialogue' }),
  mc('tc-q2', 'tech-company', 'Recruiter: “How have you been preparing for interviews in English?”',
    ABCD('I have prepare every day.', 'I been preparing every day.', 'I have been improving and preparing myself every day.', 'I am prepared since every day.'),
    'c', 'present-perfect-continuous', 'Present perfect continuous: have been + verb-ing.', { type: 'dialogue' }),
  mc('tc-q3', 'tech-company', 'Recruiter: “Have interviews in English been easy for you?”',
    ABCD('They have been a little challenging, but I have been improving.', 'They has been challenging.', 'They been easy always.', 'They are be challenging.'),
    'a', 'present-perfect', 'Plural subject → have been; progress → have been improving.', { type: 'dialogue' }),
  mc('tc-q4', 'tech-company', 'Recruiter: “What are you going to do next week?”',
    ABCD('I going to start interviews.', 'I will to start interviews.', 'I am go to start interviews.', 'I am going to start having interviews to practice my speaking skills.'),
    'd', 'be-going-to', 'A plan for next week → am going to + base verb.', { type: 'dialogue' }),
  mc('tc-q5', 'tech-company', 'Recruiter: “How will you find the right job?”',
    ABCD('I definitely will to go through recruitment processes.', 'I will definitely go through several recruitment processes.', 'I will going through processes.', 'I definitely going through processes.'),
    'b', 'definitely', 'Will + definitely + base verb = I am sure.', { type: 'dialogue' }),
  mc('tc-q6', 'tech-company', 'Recruiter: “Are you going to wait for opportunities?”',
    ABCD('No. I don’t want to waste my time — I’m going to create my own.', 'No, I am going create my own.', 'No, I will creating my own.', 'Yes, I wait always.'),
    'a', 'be-going-to', 'I’m going to + base verb (create).', { type: 'dialogue' }),
  mc('tc-q7', 'tech-company', 'Recruiter: “Why do you want to work in an English-speaking environment?”',
    ABCD('Because I hate my job.', 'Because I want to use English every day.', 'Because I don’t like English.', 'Because it is easy.'),
    'b', 'present-perfect', 'To get a better English level, he needs to work with people who speak English every day.', { type: 'dialogue' }),
  // ------------------------------------------------ Tech Company — Professional Vocabulary (secondary)
  {
    id: 'tc-q8', type: 'memory-match', text: 'Match each word with its meaning.', options: [], grammarTopic: 'present-perfect',
    tokens: ['CV', 'Recruiter', 'Job offer'],
    buckets: [{ id: 'm1', label: 'A document with your experience and skills' }, { id: 'm2', label: 'A person who finds candidates for a company' }, { id: 'm3', label: 'A proposal to hire you' }],
    difficulty: 2, timeLimitSec: 40, maxPoints: 1000, checkpointId: 'tech-company',
    answer: { kind: 'buckets', map: { CV: 'm1', Recruiter: 'm2', 'Job offer': 'm3' } }, explanation: 'Professional vocabulary.',
  },
  {
    id: 'tc-q9', type: 'memory-match', text: 'Match each sentence with its meaning.', options: [], grammarTopic: 'be-going-to',
    tokens: ['I have already worked for international companies.', 'I am going to start having interviews next week.', 'I will definitely find the right job.'],
    buckets: [{ id: 'exp', label: 'Experience' }, { id: 'plan', label: 'Plan' }, { id: 'sure', label: 'Certainty' }],
    difficulty: 2, timeLimitSec: 40, maxPoints: 1000, checkpointId: 'tech-company',
    answer: { kind: 'buckets', map: { 'I have already worked for international companies.': 'exp', 'I am going to start having interviews next week.': 'plan', 'I will definitely find the right job.': 'sure' } },
    explanation: 'have already = experience · going to = plan · will definitely = certainty.',
  },
  mc('tc-q10', 'tech-company', 'Listening: What is one of John’s most urgent goals?',
    ABCD('To find a new job where he can use English every day', 'To stop working', 'To move to Europe', 'To learn golf'), 'a', 'present-perfect',
    'He wants a new job where he can use English every day.', { type: 'listening' }),

  // ------------------------------------------------ Golf Club — Grammar Golf (main)
  mc('gc-q1', 'golf-club', 'I have always ___ golf as a great opportunity to meet new people.', ABCD('consider', 'considered', 'considering', 'considers'), 'b', 'past-participles',
    'have + past participle: have considered.'),
  mc('gc-q2', 'golf-club', 'I have been ___ taking up golf.', ABCD('considering', 'consider', 'considered', 'considers'), 'a', 'present-perfect-continuous',
    'have been + verb-ing: have been considering.'),
  mc('gc-q3', 'golf-club', 'I ___ tennis and soccer.', ABCD('has played', 'have play', 'have played', 'playing'), 'c', 'present-perfect',
    'I + have + past participle (played).'),
  mc('gc-q4', 'golf-club', 'I haven’t tried golf ___.', ABCD('already', 'just', 'ever', 'yet'), 'd', 'yet', 'Negative present perfect → yet, at the end.'),
  mc('gc-q5', 'golf-club', 'Golf ___ help me build a professional and business network.', ABCD('could', 'could to', 'coulds', 'can to'), 'a', 'could',
    'Could + base verb = a possibility.'),
  mc('gc-q6', 'golf-club', 'Decision made: “I ___ learn how to play golf.”', ABCD('going to', 'am going to', 'will to', 'am will'), 'b', 'be-going-to',
    'A decided plan → am going to.'),
  mc('gc-q7', 'golf-club', 'Listening: Why does John want to learn golf?',
    ABCD('To become a professional player', 'To meet new people and expand his professional network', 'Because his doctor told him', 'To sell golf clubs'), 'b', 'present-perfect',
    'He has always thought golf is a great opportunity to meet new people and build a network.', { type: 'listening' }),
  // ------------------------------------------------ Golf Club — Future Match (secondary)
  {
    id: 'gc-q8', type: 'memory-match', text: 'Match each sentence with the right structure.', options: [], grammarTopic: 'will',
    tokens: ['I have decided: I ___ take lessons.', 'Wait, I ___ help you!'],
    buckets: [{ id: 'going', label: 'am going to' }, { id: 'will', label: 'will' }],
    difficulty: 3, timeLimitSec: 30, maxPoints: 1000, checkpointId: 'golf-club',
    answer: { kind: 'buckets', map: { 'I have decided: I ___ take lessons.': 'going', 'Wait, I ___ help you!': 'will' } }, explanation: 'Plans → going to; instant decisions → will.',
  },
  {
    id: 'gc-q9', type: 'memory-match', text: 'Match each word with its meaning.', options: [], grammarTopic: 'present-perfect',
    tokens: ['network', 'take up', 'expand'],
    buckets: [{ id: 'n', label: 'People you know who can help your career' }, { id: 't', label: 'Start a new hobby or sport' }, { id: 'e', label: 'Make something bigger' }],
    difficulty: 2, timeLimitSec: 40, maxPoints: 1000, checkpointId: 'golf-club',
    answer: { kind: 'buckets', map: { network: 'n', 'take up': 't', expand: 'e' } }, explanation: 'Vocabulary from John’s golf dream.',
  },
  mc('gc-q10', 'golf-club', 'Listening: Which sports has John played?', ABCD('Golf and tennis', 'Tennis and soccer', 'Only golf', 'Rugby and hockey'), 'b', 'present-perfect',
    'He has played tennis and soccer, and he loves working out.', { type: 'listening' }),

  // ------------------------------------------------ Music Studio — Grammar Rhythm (main)
  mc('ms-q1', 'music-studio', '🎸 I have ___ learned to play the guitar.', ABCD('yet', 'already', 'ever', 'since'), 'b', 'already',
    '“Already” goes between have and the past participle.'),
  mc('ms-q2', 'music-studio', '🥁 I haven’t learned to play the drums ___.', ABCD('already', 'just', 'yet', 'ever'), 'c', 'yet', '“Yet” in negative sentences, at the end.'),
  mc('ms-q3', 'music-studio', '🎵 I have loved music ___ years.', ABCD('for', 'since', 'yet', 'already'), 'a', 'for', 'A period of time → for.'),
  mc('ms-q4', 'music-studio', '🎸 I have played the guitar ___ I was a child.', ABCD('for', 'yet', 'since', 'already'), 'c', 'since', 'A starting point → since.'),
  mc('ms-q5', 'music-studio', '🥁 I have always ___ of learning how to play the drums.', ABCD('dream', 'dreaming', 'dreams', 'dreamed'), 'd', 'past-participles',
    'have + past participle: have dreamed.'),
  mc('ms-q6', 'music-studio', '🤘 It’s possible: I ___ start my own rock band when I am older.', ABCD('may', 'may to', 'mays', 'am may'), 'a', 'may',
    'May + base verb = possibility.'),
  mc('ms-q7', 'music-studio', '🥁 I am going to learn ___ to play the drums.', ABCD('what', 'how', 'who', 'when'), 'b', 'be-going-to', 'learn how to + verb.'),
  // ------------------------------------------------ Music Studio — Memory Match (secondary)
  {
    id: 'ms-q8', type: 'memory-match', text: 'Match each sentence with the missing word.', options: [], grammarTopic: 'already',
    tokens: ['I have ___ learned the guitar.', 'I haven’t learned the drums ___.', 'I have ___ finished a song — a minute ago!'],
    buckets: [{ id: 'already', label: 'already' }, { id: 'yet', label: 'yet' }, { id: 'just', label: 'just' }],
    difficulty: 2, timeLimitSec: 40, maxPoints: 1000, checkpointId: 'music-studio',
    answer: { kind: 'buckets', map: { 'I have ___ learned the guitar.': 'already', 'I haven’t learned the drums ___.': 'yet', 'I have ___ finished a song — a minute ago!': 'just' } },
    explanation: 'already = done · yet = not done (negative) · just = very recently.',
  },
  mc('ms-q9', 'music-studio', 'Listening: Why didn’t John buy a drum kit when he was younger?', ABCD('He didn’t like drums', 'It was expensive and he didn’t have enough money', 'He had no time', 'His band broke up'), 'b', 'past-participles',
    'Back then, a drum kit was expensive and he didn’t have enough money.', { type: 'listening' }),
  mc('ms-q10', 'music-studio', 'Listening: When would John like to start his own rock band?', ABCD('Tomorrow', 'When he is older and has more free time', 'Last year', 'Never'), 'b', 'will',
    'He would like to start his own rock band when he is older and has more free time.', { type: 'listening' }),

  // ------------------------------------------------ Summer House — Build Your Dream House (main)
  mc('sh-q1', 'summer-house', 'I have ___ finished buying my plot of land in Melgar.', ABCD('yet', 'already', 'ever', 'for'), 'b', 'already', 'Completed action → already.'),
  mc('sh-q2', 'summer-house', 'I have been paying for my plot ___ three years.', ABCD('since', 'for', 'yet', 'just'), 'b', 'for', 'Period of time → for.'),
  mc('sh-q3', 'summer-house', 'I have finally ___ it off this year.', ABCD('paid', 'pay', 'paying', 'pays'), 'a', 'past-participles', 'pay → paid (past participle).'),
  mc('sh-q4', 'summer-house', 'I haven’t started building my summer house ___.', ABCD('already', 'yet', 'just', 'since'), 'b', 'yet', 'Negative → yet, at the end.'),
  mc('sh-q5', 'summer-house', 'One of my biggest dreams ___ to have my own summer house.', ABCD('have been', 'has be', 'has been', 'is been'), 'c', 'present-perfect',
    '“One of my dreams” is singular → has been.'),
  mc('sh-q6', 'summer-house', 'I ___ start construction by the end of next year.', ABCD('am going to', 'going to', 'will to', 'am will'), 'a', 'be-going-to',
    'A decided plan for next year → am going to + base verb.'),
  mc('sh-q7', 'summer-house', 'Listening: Where is John’s plot of land?', ABCD('Bogotá', 'Medellín', 'Melgar', 'Cartagena'), 'c', 'present-perfect',
    'His plot of land is in Melgar.', { type: 'listening' }),
  // ------------------------------------------------ Summer House — Achievement Timeline (secondary)
  {
    id: 'sh-q8', type: 'timeline', text: 'Sort the statements.', options: [], grammarTopic: 'present-perfect',
    tokens: ['I have paid off my plot of land.', "I haven't built my house yet.", 'I am going to start construction next year.'],
    buckets: [{ id: 'completed', label: 'Completed achievement' }, { id: 'unfinished', label: 'Unfinished goal' }, { id: 'future', label: 'Future plan' }],
    difficulty: 2, timeLimitSec: 40, maxPoints: 1000, checkpointId: 'summer-house',
    answer: { kind: 'buckets', map: { 'I have paid off my plot of land.': 'completed', "I haven't built my house yet.": 'unfinished', 'I am going to start construction next year.': 'future' } },
    explanation: 'Present perfect for completed achievements; “yet” for unfinished ones; future forms for plans.',
  },
  mc('sh-q9', 'summer-house', 'Listening: Why does John want a summer house?', ABCD('To sell it', 'To spend quality time with his loved ones', 'To work alone', 'To keep his cattle'), 'b', 'present-perfect',
    'He loves relaxing and traveling with his relatives and friends.', { type: 'listening' }),
  mc('sh-q10', 'summer-house', 'Fix the mistake: “I have payed it off this year.”', ABCD('I have paid it off this year.', 'I has paid it off this year.', 'I have pay it off this year.', 'I paying it off this year.'), 'a', 'past-participles',
    'pay → paid (irregular).', { type: 'grammar-correction' }),

  // ------------------------------------------------ Cattle Farm — Grow Your Herd (main)
  mc('cf-q1', 'cattle-farm', 'I have been investing in cattle ___ five years.', ABCD('since', 'for', 'yet', 'already'), 'b', 'for', 'Duration → for.'),
  mc('cf-q2', 'cattle-farm', 'I haven’t reached my goal of 200 head of cattle ___.', ABCD('yet', 'already', 'just', 'since'), 'a', 'yet', 'Negative → yet, at the end.'),
  mc('cf-q3', 'cattle-farm', 'I have been ___ an application to manage cattle farming operations.', ABCD('develop', 'developed', 'developing', 'develops'), 'c', 'present-perfect-continuous',
    'have been + verb-ing.'),
  mc('cf-q4', 'cattle-farm', 'I have ___ implemented several features.', ABCD('yet', 'already', 'ever', 'for'), 'b', 'already', 'have + already + past participle.'),
  mc('cf-q5', 'cattle-farm', 'My plan: I ___ implement my application on my cousin’s farm.', ABCD('am going to', 'going to', 'will to', 'am will'), 'a', 'be-going-to',
    'A decided plan → am going to.'),
  mc('cf-q6', 'cattle-farm', 'I will ___ have more control over my investments.', ABCD('yet', 'definitely', 'already', 'since'), 'b', 'definitely', 'will + definitely + base verb.'),
  mc('cf-q7', 'cattle-farm', 'My application ___ become Colombia’s next tech unicorn!', ABCD('might', 'might to', 'mights', 'is might'), 'a', 'might',
    'Might + base verb = a possibility (not sure).'),
  // ------------------------------------------------ Cattle Farm — My Own Farm (secondary)
  mc('cf-q8', 'cattle-farm', 'Listening: Why does John want to buy his own farm near Bogotá?',
    ABCD('To stop sharing his profits with the landowners', 'To build his summer house there', 'To sell all his cattle', 'To open a golf club'), 'a', 'present-perfect',
    'Without his own land, he has had to share his profits with the landowners. “That has been my situation so far.”', { type: 'listening' }),
  mc('cf-q9', 'cattle-farm', 'It’s possible: I ___ try to implement my application on several farms.', ABCD('may', 'may to', 'am may', 'mays'), 'a', 'may',
    'May + base verb = possibility.'),
  mc('cf-q10', 'cattle-farm', 'Listening: What has John always dreamed of?', ABCD('Becoming a singer', 'Achieving financial freedom', 'Living in Europe', 'Selling his app'), 'b', 'present-perfect',
    'He has always dreamed of achieving financial freedom.', { type: 'listening' }),

  // ------------------------------------------------ European Adventure — Passport Adventure (main)
  mc('eu-q1', 'european-adventure', 'I haven’t had the opportunity to travel abroad ___.', ABCD('already', 'yet', 'just', 'ever'), 'b', 'yet', 'Negative → yet, at the end.'),
  mc('eu-q2', 'european-adventure', 'Listening: Who does John want to travel with?', ABCD('Alone', 'His family and friends', 'His coworkers', 'A tour group'), 'b', 'will',
    'He wouldn’t like to travel alone: he wants to go with his family and friends.', { type: 'listening' }),
  mc('eu-q3', 'european-adventure', 'I would love to ___ several European countries.', ABCD('visit', 'visiting', 'visited', 'visits'), 'a', 'will', 'would love to + base verb.'),
  mc('eu-q4', 'european-adventure', 'I ___ placed this dream last on my bucket list.', ABCD('has', 'have', 'having', 'am'), 'b', 'present-perfect', 'I + have + past participle.'),
  mc('eu-q5', 'european-adventure', 'I have always ___ that hard work and effort come first.', ABCD('believe', 'believing', 'believed', 'believes'), 'c', 'past-participles',
    'have + past participle: have believed.'),
  mc('eu-q6', 'european-adventure', 'Together, we ___ create unforgettable memories.', ABCD('will', 'will to', 'wills', 'are will'), 'a', 'will', 'Will + base verb.'),
  mc('eu-q7', 'european-adventure', 'Listening: What is the most important thing for John when he travels?',
    ABCD('Buying souvenirs', 'Sharing the experience with his loved ones', 'Staying in expensive hotels', 'Traveling fast'), 'b', 'will',
    'For him, the most important thing is to share these experiences with his loved ones.', { type: 'listening' }),
  // ------------------------------------------------ European Adventure — Travel Itinerary (secondary)
  mc('eu-q8', 'european-adventure', 'We ___ visit Spain — it’s possible, but we haven’t decided.', ABCD('may', 'definitely will', 'have visited', 'visited'), 'a', 'may',
    'Possibility → may / might.'),
  mc('eu-q9', 'european-adventure', 'Listening: What does John want to achieve before traveling to Europe?',
    ABCD('Financial stability and his most important goals', 'A new passport only', 'Learning Mandarin', 'Nothing'), 'a', 'present-perfect',
    'Hard work comes first: once he achieves financial stability and his most important goals, he will travel.', { type: 'listening' }),
  mc('eu-q10', 'european-adventure', 'Fix the mistake: “I haved placed this dream last.”', ABCD('I has placed this dream last.', 'I have placed this dream last.', 'I have place this dream last.', 'I having placed this dream last.'), 'b', 'present-perfect',
    'have + past participle (placed), not “haved”.', { type: 'grammar-correction' }),

  // ------------------------------------------------ Millionaire final — its own questions (never asked in the checkpoints)
  // yet · already · definitely · might · may · could · will · going to. Facts from the PDF; difficulty 1 → 3.
  mc('mf-q1', 'millionaire-arena', 'I haven’t had the chance to try golf ___.', ABCD('yet', 'already', 'just', 'ever'), 'a', 'yet',
    '“Yet” goes at the end of negative present perfect sentences.', { difficulty: 1 }),
  mc('mf-q2', 'millionaire-arena', 'I have ___ learned to play the guitar.', ABCD('yet', 'already', 'since', 'ever'), 'b', 'already',
    '“Already” goes between have and the past participle: I have already learned.', { difficulty: 1 }),
  mc('mf-q3', 'millionaire-arena', 'My plan: I ___ take additional online courses.', ABCD('am going', 'going to', 'am going to', 'will to'), 'c', 'be-going-to',
    'A plan already decided → am going to + base verb.', { difficulty: 1 }),
  mc('mf-q4', 'millionaire-arena', 'I ___ connect with people who communicate in English regularly.', ABCD('wills', 'am will', 'will to', 'will'), 'd', 'will',
    'Will + base verb, no “to”.', { difficulty: 1 }),
  mc('mf-q5', 'millionaire-arena', 'My livestock app isn’t ready to launch ___.', ABCD('already', 'yet', 'just', 'since'), 'b', 'yet',
    'Negative sentence → yet, at the end.', { difficulty: 2 }),
  mc('mf-q6', 'millionaire-arena', 'I have ___ finished buying my plot of land in Melgar.', ABCD('already', 'yet', 'ever', 'for'), 'a', 'already',
    'Something done sooner than expected → already.', { difficulty: 2 }),
  mc('mf-q7', 'millionaire-arena', 'I ___ learn Italian or Mandarin — I haven’t decided yet.', ABCD('am going to definitely', 'will definitely', 'might', 'have'), 'c', 'might',
    'Not decided, only possible → might.', { difficulty: 2 }),
  mc('mf-q8', 'millionaire-arena', 'Playing golf ___ help me meet new people and expand my network.', ABCD('could to', 'could', 'coulds', 'can to'), 'b', 'could',
    'Could + base verb expresses a possibility.', { difficulty: 2 }),
  mc('mf-q9', 'millionaire-arena', 'When I am older, I ___ start my own rock band. It’s possible!', ABCD('may', 'may to', 'have started', 'am starting yesterday'), 'a', 'may',
    'May + base verb = something possible in the future.', { difficulty: 2 }),
  mc('mf-q10', 'millionaire-arena', 'I am sure: I will ___ keep improving my English.', ABCD('yet', 'already', 'ever', 'definitely'), 'd', 'definitely',
    'Will definitely = 100% sure.', { difficulty: 2 }),
  mc('mf-q11', 'millionaire-arena', 'Which sentence is correct?',
    ABCD('I haven’t reached yet my goal of 200 head of cattle.', 'I yet haven’t reached my goal of 200 head of cattle.', 'I haven’t reached my goal of 200 head of cattle yet.', 'I have reached my goal of 200 head of cattle yet.'), 'c', 'yet',
    '“Yet” goes at the end, in a negative sentence.', { difficulty: 3 }),
  mc('mf-q12', 'millionaire-arena', 'Which sentence is correct?',
    ABCD('I have implemented already several features.', 'I have already implemented several features.', 'I already have implement several features.', 'I have yet implemented several features.'), 'b', 'already',
    'have + already + past participle.', { difficulty: 3 }),
  mc('mf-q13', 'millionaire-arena', 'It’s my plan for the end of next year: I ___ start building my summer house.', ABCD('might to', 'could to', 'am will', 'am going to'), 'd', 'be-going-to',
    'A decided plan → going to.', { difficulty: 3 }),
  mc('mf-q14', 'millionaire-arena', 'Choose the correct word order.',
    ABCD('I definitely will to travel to Europe.', 'I will definitely travel to Europe with my family and friends.', 'I will to definitely travel to Europe.', 'I am definitely travel to Europe.'), 'b', 'definitely',
    'Will + definitely + base verb.', { difficulty: 3 }),
  mc('mf-q15', 'millionaire-arena', 'Which sentence is the MOST certain?', ABCD('I might reach C1.', 'I could reach C1.', 'I will definitely reach C1.', 'I may reach C1.'), 'c', 'definitely',
    'Might / may / could = possible; will definitely = sure.', { difficulty: 3 }),
];

export const QUESTIONS_BY_ID: ReadonlyMap<string, QuestionDefinition> = new Map(BUCKET_LIST_QUESTIONS.map((q) => [q.id, q]));
