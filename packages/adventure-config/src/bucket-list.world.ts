import type {
  AdventureWorld,
  CheckpointConfig,
  EnvironmentConfig,
  GrammarTopic,
  InteractiveClue,
  MiniGameConfig,
  RewardConfig,
  StoryStage,
  StoryStageType,
  WorldPosition,
} from '@bla/game-models';

/**
 * "My Bucket List" adventure. Content sources:
 *  - Product prompt (checkpoints, clues, mini-games, rewards).
 *  - design/references/bucket-list-source.pdf (John's own text — the only source for personal facts).
 * World coordinates are pixels of worlds/bucket-list/maps/world-panorama (2172×724).
 * Checkpoint scene coordinates are pixels of the 1672×941 checkpoint illustrations.
 */

const p = (x: number, y: number): WorldPosition => ({ x, y });
const SCENE = { width: 1672, height: 941 };

const scene = (id: string, ambience: EnvironmentConfig['ambience']): EnvironmentConfig => ({
  size: SCENE,
  sceneAssetId: `checkpoints.${id}.scene`,
  layers: [],
  ambience,
});

const stage = (
  cp: string,
  type: StoryStageType,
  keywords: string[],
  clueIds: string[],
  grammarTopics: GrammarTopic[],
  extra: Partial<StoryStage> = {},
): StoryStage => ({
  id: `${cp}-${type}`,
  title: { dream: 'My Dream', motivation: 'My Motivation', progress: 'My Progress', future: 'My Future Plans' }[type],
  type,
  illustration: `checkpoints.${cp}.scene`,
  keywords,
  clueIds,
  grammarTopics,
  ...extra,
});

const clue = (
  cp: string,
  slug: string,
  title: string,
  keywords: string[],
  storyStage: StoryStageType,
  position: WorldPosition,
  opts: Partial<InteractiveClue> = {},
): InteractiveClue => ({
  id: `${cp}-${slug}`,
  assetId: opts.assetId ?? 'clues.scroll',
  position,
  title,
  keywords,
  storyStageId: `${cp}-${storyStage}`,
  required: opts.required ?? true,
  ...opts,
});

const reward = (id: string, title: string, kind: RewardConfig['kind'], assetId: string, pendingAsset = false): RewardConfig => ({
  id,
  title,
  kind,
  assetId,
  pendingAsset,
});

const game = (cp: string, type: MiniGameConfig['type'], title: string, description: string, questionIds: string[], role: MiniGameConfig['role'] = 'main'): MiniGameConfig => ({
  id: `${cp}-${type}`,
  type,
  title,
  description,
  questionIds,
  role,
});

// ---------------------------------------------------------------- 01 English Academy
const EA = 'english-academy';
const englishAcademy: CheckpointConfig = {
  id: EA,
  title: 'English Academy',
  order: 1,
  dream: 'Improve my English and reach at least a C1 level.',
  position: p(295, 458),
  pathFromPrevious: [p(120, 520), p(200, 480), p(295, 458)],
  environment: { ...scene(EA, 'birds'), infoBoard: { x: 1090, y: 215, width: 540, height: 300, floating: true }, characterAnchor: p(809, 603), presenterSpot: { x: 700, y: 941, height: 433 } },
  characterOutfit: 'formal',
  speakingStarter:
    'Throughout my career, I have had several opportunities to advance professionally, but my English level has been one of my biggest obstacles.',
  grammarFocus: ['present-perfect', 'present-perfect-continuous', 'past-participles', 'since', 'for'],
  clues: [
    clue(EA, 'briefcase', 'Briefcase', ['career opportunities', 'professional experience'], 'motivation', p(240, 445), { painted: true, step: 4, helps: [{ label: "Future plan · am going to", sentence: "I am going to take additional online courses to improve my vocabulary and reinforce my knowledge." }, { label: "Future plan · am going to", sentence: "I am going to continue attending English classes to improve my fluency and communication skills." }] }),
    clue(EA, 'locked-door', 'Locked door', ['biggest professional obstacle', 'English level'], 'motivation', p(835, 320), {
      assetId: 'ui.indicators.lock',
      speakingStarter: 'My English level has been my biggest obstacle…', step: 3, helps: [{ label: "Present perfect · has been", sentence: "My English level has been my biggest obstacle." }, { label: "Present perfect · haven't … yet", sentence: "I haven't reached a C1 level yet." }] }),
    clue(EA, 'laptop', 'Laptop', ['online courses', 'daily practice'], 'progress', p(465, 455), {
      painted: true,
      speakingStarter: 'I am going to take additional online courses…', step: 2, helps: [{ label: "Present perfect · have already", sentence: "I have already made progress in English, but I still have a lot to learn." }, { label: "Present perfect · have just", sentence: "I have just started thinking about learning another language: Italian or Mandarin." }] }),
    clue(EA, 'books', 'Books', ['English classes', 'improving communication'], 'progress', p(100, 545), {
      painted: true,
      speakingStarter: 'I have been working hard to improve…', step: 1, helps: [{ label: "Present perfect continuous · have been", sentence: "I have been working hard to improve my English, and I will reach my C1 level as soon as possible." }] }),
    clue(EA, 'certificate', 'Certificate', ['achieve C1 level'], 'dream', p(1340, 125), {
      painted: true,
      speakingStarter: 'I will reach my C1 level as soon as possible.',
      rewardId: 'golden-key', step: 5, helps: [{ label: "Future · will", sentence: "I will connect with people who communicate in English regularly." }, { label: "Possibility · may", sentence: "I may travel to the United States next year to gain more experience using my English." }] }),
  ],
  story: [
    stage(EA, 'dream', ['improve my English', 'reach C1'], [`${EA}-certificate`], ['present-perfect'], {
      speakingStarter: 'One of my biggest dreams is to…',
      presenterNotes: 'Source: Part 1 #1 — “reach at least C1 level”.',
    }),
    stage(EA, 'motivation', ['professional opportunities', 'English-speaking companies', 'biggest obstacle'], [`${EA}-briefcase`, `${EA}-locked-door`], ['present-perfect', 'past-participles'], {
      speakingStarter: 'Throughout my career, I have had…',
      presenterNotes: 'Part 2 #1: opportunities thanks to technical skills; English has been the biggest obstacle. Part 1 #1: had to pass up several job opportunities.',
    }),
    stage(EA, 'progress', ['English classes', 'online courses', 'continuous practice'], [`${EA}-laptop`, `${EA}-books`], ['present-perfect-continuous', 'since', 'for'], {
      speakingStarter: 'I have been working hard to…',
      presenterNotes: 'Part 2 #1: “I have been working hard to improve it.”',
    }),
    stage(EA, 'future', ['additional online courses', 'English classes', 'English-speaking environment', 'travel to the United States'], [], ['be-going-to', 'will'], {
      speakingStarter: 'I am going to…',
      presenterNotes: 'Part 4: additional online courses; continue English classes; immerse myself in English-speaking environments; connect with people who communicate in English.',
    }),
  ],
  miniGames: [
    game(EA, 'sentence-builder', 'Unlock the Words', 'Put the words in order to build a correct sentence. Each correct sentence unlocks a golden key.', ['ea-q1', 'ea-q2', 'ea-q3', 'ea-q4', 'ea-q5', 'ea-q6', 'ea-q7', 'ea-q11', 'ea-q12', 'ea-q13', 'ea-q14', 'ea-q15', 'ea-q16', 'ea-q17']),
    game(EA, 'multiple-choice', 'Fix the Mistake', 'Find and correct the grammar mistake, or answer what John said.', ['ea-q8', 'ea-q9', 'ea-q10', 'ea-q18', 'ea-q19', 'ea-q20'], 'secondary'),
  ],
  // 20 questions (14 main + 6 secondary); each visit draws up to 5 at random (questionsPerPlay).
  questionIds: ['ea-q1', 'ea-q2', 'ea-q3', 'ea-q4', 'ea-q5', 'ea-q6', 'ea-q7', 'ea-q8', 'ea-q9', 'ea-q10', 'ea-q11', 'ea-q12', 'ea-q13', 'ea-q14', 'ea-q15', 'ea-q16', 'ea-q17', 'ea-q18', 'ea-q19', 'ea-q20'],
  rewards: [
    reward('golden-key', 'Golden Key', 'collectible', 'rewards.collectibles.golden-key'),
    reward('c1-explorer-badge', 'C1 Explorer Badge', 'badge', 'ui.indicators.shield-blue'),
  ],
  unlockRequirements: [],
};

// ---------------------------------------------------------------- 02 Tech Company
const TC = 'tech-company';
const techCompany: CheckpointConfig = {
  id: TC,
  title: 'International Tech Company',
  order: 2,
  dream: 'Work in a large international technology company with English-speaking colleagues.',
  position: p(615, 252),
  pathFromPrevious: [p(360, 458), p(450, 445), p(505, 405), p(500, 355), p(458, 318), p(472, 284), p(540, 262), p(615, 252)],
  environment: { ...scene(TC, 'city'), infoBoard: { x: 420, y: 125, width: 560, height: 250, floating: true }, characterAnchor: p(919, 603), presenterSpot: { x: 810, y: 941, height: 433 } },
  characterOutfit: 'formal',
  speakingStarter: 'One of my most urgent goals is to find a new job where I can use English every day.',
  grammarFocus: ['ever', 'never', 'present-perfect', 'be-going-to'],
  clues: [
    clue(TC, 'laptop', 'Laptop', ['software engineering experience'], 'progress', p(215, 390), { painted: true, step: 1, helps: [{ label: "Present perfect · have already", sentence: "I have already worked for large international companies, but I have always wanted to work in an English-speaking environment." }] }),
    clue(TC, 'cv', 'CV', ['technical skills', 'leadership'], 'progress', p(1035, 500), { painted: true, step: 4, helps: [{ label: "Future plan · am going to", sentence: "I'm going to connect with people who work at English-speaking companies to explore new job opportunities." }, { label: "Future plan · am going to", sentence: "I am going to start having interviews next week to practice my speaking skills." }] }),
    clue(TC, 'microphone', 'Microphone', ['interviews in English'], 'progress', p(1165, 400), { painted: true, step: 2, helps: [{ label: "Present perfect continuous · have been", sentence: "I have been looking for new opportunities. Interviews in English have been a little challenging, but I have been improving and preparing myself every day." }] }),
    clue(TC, 'team-photo', 'Team photograph', ['English-speaking colleagues'], 'motivation', p(1320, 455), { painted: true, step: 3, helps: [{ label: "Present · need to", sentence: "If I want to get a better English level, I need to work with people who speak English every day." }] }),
    clue(TC, 'job-offer', 'Job offer', ['international career opportunities'], 'future', p(1530, 420), { painted: true, rewardId: 'virtual-job-offer', step: 5, helps: [{ label: "Future · will definitely", sentence: "I will definitely go through several recruitment processes until I find the right job." }, { label: "Future plan · am going to", sentence: "I don't want to waste my time waiting for opportunities. I'm going to create my own." }] }),
  ],
  story: [
    stage(TC, 'dream', ['international company'], [], ['present-perfect']),
    stage(TC, 'motivation', ['use English every day', 'grow professionally'], [`${TC}-team-photo`], ['present-perfect'], {
      presenterNotes: 'Part 1 #2: already worked for large international companies; always wanted an English-speaking environment.',
    }),
    stage(TC, 'progress', ['large international companies', 'preparing for interviews', 'looking for new opportunities'], [`${TC}-laptop`, `${TC}-cv`, `${TC}-microphone`], ['present-perfect-continuous'], {
      presenterNotes: 'Part 2 #2: interviews in English have been challenging; improving and preparing every day.',
    }),
    stage(TC, 'future', ['connect with people at English-speaking companies', 'interviews next week', 'recruitment processes', 'create my own opportunities'], [`${TC}-cv`, `${TC}-job-offer`], ['be-going-to', 'will', 'definitely'], {
      presenterNotes: 'Part 4: going to connect with people who work at English-speaking companies; interviews next week; will definitely go through several recruitment processes; going to create my own opportunities.',
    }),
  ],
  miniGames: [
    game(TC, 'dialogue', 'Job Interview Simulator', 'Answer the recruiter with the best response. Correct answers fill the interview success meter.', ['tc-q1', 'tc-q2', 'tc-q3', 'tc-q4', 'tc-q5', 'tc-q6', 'tc-q7', 'tc-q11', 'tc-q12', 'tc-q13', 'tc-q14', 'tc-q15', 'tc-q16', 'tc-q17']),
    game(TC, 'memory-match', 'Professional Vocabulary', 'Match words and sentences with their meaning.', ['tc-q8', 'tc-q9', 'tc-q10', 'tc-q18', 'tc-q19', 'tc-q20'], 'secondary'),
  ],
  questionIds: ['tc-q1', 'tc-q2', 'tc-q3', 'tc-q4', 'tc-q5', 'tc-q6', 'tc-q7', 'tc-q8', 'tc-q9', 'tc-q10', 'tc-q11', 'tc-q12', 'tc-q13', 'tc-q14', 'tc-q15', 'tc-q16', 'tc-q17', 'tc-q18', 'tc-q19', 'tc-q20'],
  rewards: [
    reward('virtual-job-offer', 'Virtual Job Offer', 'collectible', 'rewards.collectibles.job-offer'),
    reward('international-engineer-badge', 'International Engineer Badge', 'badge', 'ui.indicators.shield-green'),
  ],
  unlockRequirements: [EA],
};

// ---------------------------------------------------------------- 03 Golf Club
const GC = 'golf-club';
const golfClub: CheckpointConfig = {
  id: GC,
  title: 'Golf Club',
  order: 3,
  dream: 'Learn how to play golf.',
  position: p(870, 362),
  pathFromPrevious: [p(680, 258), p(760, 300), p(820, 340), p(870, 362)],
  environment: { ...scene(GC, 'birds'), infoBoard: { x: 720, y: 140, width: 540, height: 270, floating: true }, characterAnchor: p(809, 603), presenterSpot: { x: 700, y: 941, height: 433 } },
  characterOutfit: 'formal',
  speakingStarter: 'I have always thought that playing golf could help me meet new people and build a professional network.',
  grammarFocus: ['will', 'be-going-to'],
  clues: [
    clue(GC, 'football', 'Football', ['passion for sports'], 'motivation', p(100, 640), { painted: true, step: 2, helps: [{ label: "Present perfect · have practiced", sentence: "I have practiced different kinds of sports: I have played tennis and soccer, and I love working out." }] }),
    clue(GC, 'golf-club', 'Golf club', ['learn a new sport'], 'dream', p(350, 650), { painted: true, rewardId: 'golden-golf-club', step: 1, helps: [{ label: "Present perfect continuous · have been", sentence: "I have been considering taking up golf." }] }),
    clue(GC, 'handshake', 'Handshake', ['meet new people'], 'motivation', p(1510, 450), { painted: true, step: 4, helps: [{ label: "Present perfect · have always", sentence: "I have always considered golf a great opportunity to meet new people and expand my professional network." }] }),
    clue(GC, 'business-card', 'Business card', ['professional and business networking'], 'motivation', p(1560, 590), { painted: true, step: 5, helps: [{ label: "Possibility · could", sentence: "I have always thought that I could meet new people and build a professional and business network while doing something I love." }] }),
    clue(GC, 'calendar', 'Calendar', ['future golf lessons'], 'future', p(1300, 560), { painted: true, step: 3, helps: [{ label: "Present perfect · haven't … yet", sentence: "I haven't had the chance to try golf yet." }] }),
  ],
  story: [
    stage(GC, 'dream', ['learn how to play golf'], [`${GC}-golf-club`], ['present-perfect']),
    stage(GC, 'motivation', ['passion for sports', 'meet new people'], [`${GC}-football`, `${GC}-handshake`, `${GC}-business-card`], ['present-perfect'], {
      presenterNotes: 'Part 2 #3: has played tennis and soccer; loves working out.',
    }),
    stage(GC, 'progress', ['different sports', 'interest in golf'], [], ['present-perfect-continuous'], {
      presenterNotes: 'Part 2 #3: “I have been considering taking up golf.” Part 1 #3: hasn’t had the chance to try it yet.',
    }),
    stage(GC, 'future', ['meet new people', 'professional and business network'], [`${GC}-calendar`], ['will', 'be-going-to']),
  ],
  miniGames: [
    game(GC, 'grammar-golf', 'Grammar Golf', 'Pick the hole with the correct answer and take the shot.', ['gc-q1', 'gc-q2', 'gc-q3', 'gc-q4', 'gc-q5', 'gc-q6', 'gc-q7', 'gc-q11', 'gc-q12', 'gc-q13', 'gc-q14', 'gc-q15', 'gc-q16', 'gc-q17']),
    game(GC, 'memory-match', 'Future Match', 'Match words and structures, and answer what John said.', ['gc-q8', 'gc-q9', 'gc-q10', 'gc-q18', 'gc-q19', 'gc-q20'], 'secondary'),
  ],
  questionIds: ['gc-q1', 'gc-q2', 'gc-q3', 'gc-q4', 'gc-q5', 'gc-q6', 'gc-q7', 'gc-q8', 'gc-q9', 'gc-q10', 'gc-q11', 'gc-q12', 'gc-q13', 'gc-q14', 'gc-q15', 'gc-q16', 'gc-q17', 'gc-q18', 'gc-q19', 'gc-q20'],
  rewards: [
    reward('golden-golf-club', 'Golden Golf Club', 'collectible', 'rewards.collectibles.golden-golf-club'),
    reward('golf-champion-badge', 'Golf Champion Badge', 'badge', 'ui.indicators.star-badge'),
  ],
  unlockRequirements: [TC],
};

// ---------------------------------------------------------------- 04 Music Studio
const MS = 'music-studio';
const musicStudio: CheckpointConfig = {
  id: MS,
  title: 'Music Studio',
  order: 4,
  dream: 'Learn how to play the drums and eventually create a rock band.',
  position: p(1085, 540),
  pathFromPrevious: [p(800, 385), p(745, 420), p(745, 470), p(800, 505), p(900, 525), p(1000, 535), p(1085, 540)],
  environment: { ...scene(MS, 'music'), infoBoard: { x: 480, y: 120, width: 540, height: 240, floating: true }, characterAnchor: p(869, 603), presenterSpot: { x: 760, y: 941, height: 433 } },
  characterOutfit: 'formal',
  speakingStarter: 'I have played the guitar since I was a child, but I have always wanted to learn how to play the drums.',
  grammarFocus: ['just', 'already', 'yet', 'present-perfect'],
  clues: [
    clue(MS, 'childhood-guitar', 'Childhood guitar', ['passion for music since childhood'], 'motivation', p(165, 520), { painted: true, step: 1, helps: [{ label: "Present perfect · have loved … for", sentence: "I have loved music for years." }] }),
    clue(MS, 'guitar', 'Guitar', ['what I have already learned'], 'progress', p(330, 420), { painted: true, step: 2, helps: [{ label: "Present perfect · have already", sentence: "I have already learned to play instruments such as the guitar." }] }),
    clue(MS, 'price-tag', 'Price tag', ['instruments were expensive'], 'motivation', p(420, 380), { painted: true, step: 4, helps: [{ label: "Past simple · back then", sentence: "Back then, buying a drum kit was expensive and I didn't have enough money." }, { label: "Future plan · am going to", sentence: "Now I am going to learn how to play the drums." }] }),
    clue(MS, 'drum-kit', 'Drum kit', ["what I haven't learned yet"], 'dream', p(970, 440), { painted: true, rewardId: 'golden-drumsticks', step: 3, helps: [{ label: "Present perfect · have always", sentence: "I have always dreamed of learning how to play the drums." }, { label: "Present perfect · haven't … yet", sentence: "I haven't learned to play the drums yet." }] }),
    clue(MS, 'stage', 'Concert stage', ['create a rock band'], 'future', p(1380, 220), { painted: true, step: 5, helps: [{ label: "Future · will", sentence: "I will play the drums with my own rock band one day." }, { label: "Future wish · would like to", sentence: "I would like to start my own rock band when I am older and have more free time." }] }),
  ],
  story: [
    stage(MS, 'dream', ['learn to play the drums'], [`${MS}-drum-kit`], ['yet']),
    stage(MS, 'motivation', ['love music', 'instruments'], [`${MS}-childhood-guitar`, `${MS}-price-tag`], ['present-perfect', 'for'], {
      presenterNotes: 'Part 2 #4: back then, a drum kit was expensive and there wasn’t enough money.',
    }),
    stage(MS, 'progress', ['learned to play the guitar', 'loved music for years'], [`${MS}-guitar`], ['already']),
    stage(MS, 'future', ['drum kit', 'learn the drums', 'rock band'], [`${MS}-stage`], ['will', 'be-going-to'], {
      presenterNotes: 'Part 2 #4: would like to start a rock band when older and with more free time.',
    }),
  ],
  miniGames: [
    game(MS, 'rhythm', 'Grammar Rhythm', 'Complete sentences with just, already and yet. Each correct answer activates an instrument.', ['ms-q1', 'ms-q2', 'ms-q3', 'ms-q4', 'ms-q5', 'ms-q6', 'ms-q7', 'ms-q11', 'ms-q12', 'ms-q13', 'ms-q14', 'ms-q15', 'ms-q16', 'ms-q17']),
    game(MS, 'memory-match', 'Memory Match', 'Match expressions with the right sentences, and answer what John said.', ['ms-q8', 'ms-q9', 'ms-q10', 'ms-q18', 'ms-q19', 'ms-q20'], 'secondary'),
  ],
  questionIds: ['ms-q1', 'ms-q2', 'ms-q3', 'ms-q4', 'ms-q5', 'ms-q6', 'ms-q7', 'ms-q8', 'ms-q9', 'ms-q10', 'ms-q11', 'ms-q12', 'ms-q13', 'ms-q14', 'ms-q15', 'ms-q16', 'ms-q17', 'ms-q18', 'ms-q19', 'ms-q20'],
  rewards: [
    reward('golden-drumsticks', 'Golden Drumsticks', 'collectible', 'rewards.collectibles.golden-drumsticks'),
    reward('music-master-badge', 'Music Master Badge', 'badge', 'ui.indicators.shield-red'),
  ],
  unlockRequirements: [GC],
};

// ---------------------------------------------------------------- 05 Summer House
const SH = 'summer-house';
const summerHouse: CheckpointConfig = {
  id: SH,
  title: 'Summer House',
  order: 5,
  dream: 'Build my own summer house in Melgar.',
  position: p(1385, 320),
  pathFromPrevious: [p(1150, 535), p(1240, 515), p(1320, 470), p(1335, 420), p(1300, 380), p(1310, 345), p(1385, 320)],
  environment: { ...scene(SH, 'water'), infoBoard: { x: 450, y: 130, width: 500, height: 260, floating: true }, characterAnchor: p(809, 603), presenterSpot: { x: 700, y: 941, height: 433 } },
  characterOutfit: 'formal',
  speakingStarter: 'One of my biggest dreams has been to have my own summer house where I can spend time with my loved ones.',
  grammarFocus: ['just', 'already', 'yet', 'present-perfect', 'be-going-to'],
  clues: [
    clue(SH, 'family-photo', 'Family photograph', ['spend time with loved ones'], 'motivation', p(130, 430), { painted: true, step: 3, helps: [{ label: "Present perfect · has been", sentence: "One of my biggest dreams has been to have my own summer house where I can spend quality time with my loved ones." }] }),
    clue(SH, 'plot', 'Plot of land', ['my investment in Melgar'], 'progress', p(300, 250), { painted: true, step: 2, helps: [{ label: "Present perfect · have already", sentence: "I have already finished buying my plot of land in Melgar. I have finally paid it off this year." }] }),
    clue(SH, 'receipt', 'Payment receipt', ['three years of payments'], 'progress', p(360, 470), { painted: true, step: 1, helps: [{ label: "Present perfect continuous · have been", sentence: "I have been paying for my plot of land in Melgar for three years." }] }),
    clue(SH, 'blueprint', 'Blueprint', ['future house design'], 'future', p(280, 680), { painted: true, rewardId: 'golden-house-key', step: 4, helps: [{ label: "Present · one step closer", sentence: "I am now one step closer to achieving my dream. This is my opportunity to start building it." }] }),
    clue(SH, 'equipment', 'Construction equipment', ['future construction plans'], 'future', p(1480, 430), { painted: true, step: 5, helps: [{ label: "Future plan · am going to", sentence: "I am going to start construction by the end of next year." }] }),
  ],
  story: [
    stage(SH, 'dream', ['build my own summer house'], [], ['present-perfect']),
    stage(SH, 'motivation', ['quality time with family and friends'], [`${SH}-family-photo`], ['present-perfect']),
    stage(SH, 'progress', ['bought a plot of land', 'finished the payments'], [`${SH}-plot`, `${SH}-receipt`], ['already', 'present-perfect-continuous', 'for'], {
      presenterNotes: 'Part 2 #5: paying for the plot in Melgar for 3 years; paid it off this year.',
    }),
    stage(SH, 'future', ['start construction by the end of next year', 'one step closer'], [`${SH}-blueprint`, `${SH}-equipment`], ['be-going-to'], {
      presenterNotes: 'Part 2 #5: going to start construction by the end of next year.',
    }),
  ],
  miniGames: [
    game(SH, 'house-builder', 'Build Your Dream House', 'Every correct answer adds a new part of the house.', ['sh-q1', 'sh-q2', 'sh-q3', 'sh-q4', 'sh-q5', 'sh-q6', 'sh-q7', 'sh-q11', 'sh-q12', 'sh-q13', 'sh-q14', 'sh-q15', 'sh-q16', 'sh-q17']),
    game(SH, 'timeline', 'Achievement Timeline', 'Sort John’s achievements and plans.', ['sh-q8', 'sh-q9', 'sh-q10', 'sh-q18', 'sh-q19', 'sh-q20'], 'secondary'),
  ],
  questionIds: ['sh-q1', 'sh-q2', 'sh-q3', 'sh-q4', 'sh-q5', 'sh-q6', 'sh-q7', 'sh-q8', 'sh-q9', 'sh-q10', 'sh-q11', 'sh-q12', 'sh-q13', 'sh-q14', 'sh-q15', 'sh-q16', 'sh-q17', 'sh-q18', 'sh-q19', 'sh-q20'],
  rewards: [
    reward('golden-house-key', 'Golden House Key', 'collectible', 'rewards.collectibles.golden-house-key'),
    reward('dream-builder-badge', 'Dream Builder Badge', 'badge', 'ui.indicators.star-badge'),
  ],
  unlockRequirements: [MS],
};

// ---------------------------------------------------------------- 06 Cattle Farm
const CF = 'cattle-farm';
const cattleFarm: CheckpointConfig = {
  id: CF,
  title: 'Cattle Farm',
  order: 6,
  dream: 'Own my cattle farm, reach 200 head of cattle and achieve financial freedom.',
  position: p(1680, 488),
  pathFromPrevious: [p(1440, 345), p(1520, 410), p(1600, 470), p(1680, 488)],
  environment: { ...scene(CF, 'farm'), infoBoard: { x: 300, y: 110, width: 560, height: 250, floating: true }, characterAnchor: p(789, 603), presenterSpot: { x: 680, y: 941, height: 433 } },
  characterOutfit: 'cowboy',
  speakingStarter: 'I have been investing in cattle for five years, and one of my biggest goals is to own my own farm.',
  grammarFocus: ['since', 'for', 'present-perfect-continuous', 'will', 'may', 'might', 'definitely'],
  clues: [
    clue(CF, 'cow', 'Cow', ['my investment in cattle', 'goal: 200 head'], 'progress', p(220, 400), { painted: true, step: 1, helps: [{ label: "Topic 1 · My investment and my goal · have been", sentence: "I have been investing in cattle for five years, but I still have a long way to go." }, { label: "Present perfect · haven't … yet", sentence: "I haven't reached my goal of owning 200 head of cattle yet." }, { label: "Goal · would like to", sentence: "I would like to reach a point where my investment starts generating a steady income." }] }),
    clue(CF, 'laptop', 'Laptop', ['my livestock application'], 'progress', p(230, 620), { painted: true, step: 2, helps: [{ label: "Topic 2 · My application · have been", sentence: "I have been developing an application to manage cattle farming operations for a few months." }, { label: "Present perfect · have already / just", sentence: "I have already implemented several features, and I have just completed a major part of the project." }, { label: "Present · … yet", sentence: "The application isn't ready to launch yet." }] }),
    clue(CF, 'map', 'Map', ['scale my application'], 'future', p(940, 560), { assetId: 'clues.compass', step: 4, helps: [{ label: "Topic 4 · Scale my app · am going to", sentence: "I am going to implement my application on my cousin's farm, where I keep my livestock." }, { label: "Future · will definitely", sentence: "I will definitely have more control over my investments and make more informed decisions." }, { label: "Possibility · may", sentence: "I may try to implement my application on several farms near my cousin's farm." }, { label: "Possibility · might", sentence: "My application might become Colombia's next tech unicorn, and I may receive investment offers." }] }),
    clue(CF, 'farmhouse', 'Farmhouse', ['my own farm near Bogotá'], 'future', p(1270, 320), { painted: true, step: 3, helps: [{ label: "Topic 3 · My own farm · has been", sentence: "When you don’t own any land yet, you have to share your profits with the landowners. That has been my situation so far." }, { label: "Present perfect continuous · have been", sentence: "I have been thinking about buying my own livestock farm near Bogotá, where I can raise my cattle and manage my business independently." }] }),
    clue(CF, 'treasure', 'Treasure chest', ['financial freedom'], 'motivation', p(1000, 760), { assetId: 'rewards.collectibles.treasure-chest', rewardId: 'golden-cowboy-hat', required: false, helps: [{ label: "Motivation · have always dreamed", sentence: "I have always dreamed of achieving financial freedom. A job alone is not enough to achieve this goal." }] }),
  ],
  story: [
    stage(CF, 'dream', ['own my cattle farm'], [`${CF}-cow`], ['present-perfect']),
    stage(CF, 'motivation', ['financial freedom', 'sustainable business'], [`${CF}-treasure`], ['present-perfect'], {
      presenterNotes: 'Part 2 #7 & #9: a job alone is not enough; without land you share profits with landowners.',
    }),
    stage(CF, 'progress', ['five years of investing', 'cattle management app'], [`${CF}-cow`, `${CF}-laptop`], ['present-perfect-continuous', 'for', 'since'], {
      presenterNotes: 'Part 1 #8: developing the app for a few months; just completed a major part; not ready to launch yet.',
    }),
    stage(CF, 'future', ["implement the app on my cousin's farm", 'more control over my investments', 'several farms nearby', 'tech unicorn', 'buy my own farm'], [`${CF}-map`, `${CF}-farmhouse`], ['will', 'may', 'might', 'definitely'], {
      presenterNotes: 'Part 4: going to implement the app on my cousin’s farm; will definitely have more control over my investments; may try it on several farms nearby; might become Colombia’s next tech unicorn and may receive investment offers. Part 1 #9: own farm near Bogotá.',
    }),
  ],
  miniGames: [
    game(CF, 'cattle-collector', 'Grow Your Herd', 'Earn cattle for your pasture with every correct answer. Goal: 200 head.', ['cf-q1', 'cf-q2', 'cf-q3', 'cf-q4', 'cf-q5', 'cf-q6', 'cf-q7', 'cf-q11', 'cf-q12', 'cf-q13', 'cf-q14', 'cf-q15', 'cf-q16', 'cf-q17']),
    game(CF, 'multiple-choice', 'My Own Farm', 'Listen to John and answer questions about his farm and his future.', ['cf-q8', 'cf-q9', 'cf-q10', 'cf-q18', 'cf-q19', 'cf-q20'], 'secondary'),
  ],
  questionIds: ['cf-q1', 'cf-q2', 'cf-q3', 'cf-q4', 'cf-q5', 'cf-q6', 'cf-q7', 'cf-q8', 'cf-q9', 'cf-q10', 'cf-q11', 'cf-q12', 'cf-q13', 'cf-q14', 'cf-q15', 'cf-q16', 'cf-q17', 'cf-q18', 'cf-q19', 'cf-q20'],
  rewards: [
    reward('golden-cowboy-hat', 'Golden Cowboy Hat', 'collectible', 'rewards.collectibles.golden-cowboy-hat'),
    reward('cattle-king-badge', 'Cattle King Badge', 'badge', 'ui.indicators.shield-green'),
  ],
  unlockRequirements: [SH],
};

// ---------------------------------------------------------------- 07 European Adventure
const EU = 'european-adventure';
const europeanAdventure: CheckpointConfig = {
  id: EU,
  title: 'European Adventure',
  order: 7,
  dream: 'Travel around Europe with my family and friends.',
  position: p(1884, 268),
  pathFromPrevious: [p(1760, 485), p(1850, 465), p(1895, 420), p(1860, 380), p(1870, 330), p(1884, 268)],
  environment: { ...scene(EU, 'city'), infoBoard: { x: 560, y: 120, width: 420, height: 260, floating: true }, characterAnchor: p(1330, 440), presenterSpot: { x: 1565, y: 640, height: 280 } },
  characterOutfit: 'formal',
  speakingStarter: 'I have always dreamed of traveling around Europe with my family and friends.',
  grammarFocus: ['will', 'be-going-to', 'may', 'might', 'definitely', 'ever', 'never'],
  clues: [
    clue(EU, 'passport', 'Passport', ['travel around Europe'], 'dream', p(320, 740), { painted: true, rewardId: 'golden-passport', step: 2, helps: [{ label: "Present perfect · have placed", sentence: "I have placed this dream last on my bucket list." }] }),
    clue(EU, 'family-photo', 'Family photograph', ['family and friends'], 'motivation', p(740, 700), { painted: true, step: 4, helps: [{ label: "Wish · wouldn't like to", sentence: "I wouldn't like to travel alone. For me, the most important thing is to share these experiences with my loved ones." }] }),
    clue(EU, 'ticket', 'Airplane ticket', ['future travel plans'], 'future', p(985, 680), { painted: true, step: 3, helps: [{ label: "Present perfect · haven't … yet", sentence: "I haven't had the opportunity to travel abroad yet." }] }),
    clue(EU, 'globe', 'Globe', ['discover different cultures'], 'motivation', p(420, 300), { painted: true, step: 1, helps: [{ label: "Present perfect · have always", sentence: "I have always believed that hard work and effort come first, and then we can enjoy the rewards." }] }),
    clue(EU, 'camera', 'Camera', ['unforgettable memories'], 'future', p(1360, 480), { painted: true, step: 5, helps: [{ label: "Future · would love to", sentence: "Once I achieve financial stability, I would love to visit several European countries with my family and friends, discover new cultures, and create unforgettable memories together." }] }),
  ],
  story: [
    stage(EU, 'dream', ['travel around Europe'], [`${EU}-passport`], ['present-perfect']),
    stage(EU, 'motivation', ['new cultures', 'share experiences with loved ones'], [`${EU}-family-photo`, `${EU}-globe`], ['present-perfect']),
    stage(EU, 'progress', ["haven't traveled abroad yet", 'hard work first'], [], ['yet', 'ever', 'never'], {
      presenterNotes: 'Confirmed facts only (Part 1 #10, Part 2 #10): has not had the opportunity to travel abroad yet; placed this dream last because hard work comes first. Do not claim trips that have not happened.',
    }),
    stage(EU, 'future', ['financial stability first', 'visit European cities', 'unforgettable memories'], [`${EU}-ticket`, `${EU}-camera`], ['will', 'be-going-to', 'may', 'might', 'definitely']),
  ],
  miniGames: [
    game(EU, 'passport-collector', 'Passport Adventure', 'Every correct answer unlocks a destination stamp.', ['eu-q1', 'eu-q2', 'eu-q3', 'eu-q4', 'eu-q5', 'eu-q6', 'eu-q7', 'eu-q11', 'eu-q12', 'eu-q13', 'eu-q14', 'eu-q15', 'eu-q16', 'eu-q17']),
    game(EU, 'multiple-choice', 'Travel Itinerary', 'Plan the trip with the right future expressions.', ['eu-q8', 'eu-q9', 'eu-q10', 'eu-q18', 'eu-q19', 'eu-q20'], 'secondary'),
  ],
  questionIds: ['eu-q1', 'eu-q2', 'eu-q3', 'eu-q4', 'eu-q5', 'eu-q6', 'eu-q7', 'eu-q8', 'eu-q9', 'eu-q10', 'eu-q11', 'eu-q12', 'eu-q13', 'eu-q14', 'eu-q15', 'eu-q16', 'eu-q17', 'eu-q18', 'eu-q19', 'eu-q20'],
  rewards: [
    reward('golden-passport', 'Golden Passport', 'collectible', 'rewards.collectibles.golden-passport'),
    reward('world-explorer-badge', 'World Explorer Badge', 'badge', 'ui.indicators.shield-blue'),
  ],
  unlockRequirements: [CF],
};

// ---------------------------------------------------------------- 08 Millionaire Arena
const MA = 'millionaire-arena';
const millionaireArena: CheckpointConfig = {
  id: MA,
  title: 'Millionaire Arena',
  order: 8,
  dream: 'Final challenge.',
  position: p(2072, 168),
  pathFromPrevious: [p(1950, 255), p(2040, 225), p(2090, 195), p(2072, 168)],
  environment: { size: SCENE, sceneAssetId: 'checkpoints.millionaire-arena.approach', layers: [], ambience: 'arena' },
  characterOutfit: 'formal',
  speakingStarter: '',
  grammarFocus: [],
  clues: [],
  story: [],
  miniGames: [game(MA, 'millionaire', 'Millionaire Challenge', 'Fifteen questions, rising difficulty, double points.', [])],
  questionIds: [],
  rewards: [reward('final-trophy', 'Final Trophy', 'collectible', 'rewards.collectibles.champion-trophy')],
  unlockRequirements: [EA, TC, GC, MS, SH, CF, EU],
  isFinal: true,
};

/** Each checkpoint has 20 questions; a visit shows at most this many at random (main mini-game first, then the secondary one). */
export const MAX_QUESTIONS_PER_PLAY = 5;

/** How a visit's questions are split between the main and the secondary mini-game: 5 → 3 + 2, 4 → 2 + 2, 1 → 1 + 0, 0 → none. */
export function questionsPerPlay(total: number = MAX_QUESTIONS_PER_PLAY): { main: number; secondary: number } {
  const n = Number.isFinite(total) ? Math.min(MAX_QUESTIONS_PER_PLAY, Math.max(0, Math.round(total))) : MAX_QUESTIONS_PER_PLAY;
  const main = Math.ceil(n / 2);
  return { main, secondary: n - main };
}

export const BUCKET_LIST_WORLD: AdventureWorld = {
  id: 'bucket-list',
  title: 'My Bucket List Adventure',
  description: "John's seven dreams, one golden path, and a final challenge.",
  start: p(60, 560),
  environment: {
    size: { width: 2172, height: 724 },
    ambience: 'birds',
    // Back-to-front. The terrain is the flattened approved panorama (sky and mountains are baked into it),
    // so the only far layer that can sit behind it is extra sky above its faded top edge. The prepared
    // mountains/hills strips are NOT used here: drawn above the panorama's own sky they read as floating.
    // True mid-layers require the panorama to be delivered as separate layers (docs/ASSET_PREPARATION.md).
    layers: [
      { id: 'sky', assetId: 'worlds.bucket-list.sky.sky', depth: 1, factorX: 0.15, factorY: 0.3, position: p(-1000, -150), scale: 3.6 },
      { id: 'terrain', assetId: 'worlds.bucket-list.maps.world-panorama', depth: 7, factorX: 1, factorY: 1, position: p(0, 0), scale: 1 },
      { id: 'foreground', assetId: 'worlds.bucket-list.foreground.vegetation', depth: 11, factorX: 1.35, factorY: 1.15, position: p(-200, 600), scale: 2.4, tile: true },
    ],
  },
  checkpoints: [englishAcademy, techCompany, golfClub, musicStudio, summerHouse, cattleFarm, europeanAdventure, millionaireArena],
};
