// Shared domain models. Pure types — safe to import from browser, SSR and server.

export interface WorldPosition {
  x: number;
  y: number;
}

export type GrammarTopic =
  | 'present-perfect'
  | 'present-perfect-continuous'
  | 'past-participles'
  | 'just'
  | 'already'
  | 'yet'
  | 'ever'
  | 'never'
  | 'since'
  | 'for'
  | 'will'
  | 'be-going-to'
  | 'may'
  | 'might'
  | 'could'
  | 'definitely';

export type MiniGameType =
  | 'sentence-builder'
  | 'dialogue'
  | 'grammar-golf'
  | 'rhythm'
  | 'memory-match'
  | 'house-builder'
  | 'cattle-collector'
  | 'passport-collector'
  | 'multiple-choice'
  | 'true-or-false'
  | 'timeline'
  | 'treasure-hunt'
  | 'millionaire';

export type CharacterOutfit = 'formal' | 'cowboy';

export interface ParallaxLayerConfig {
  id: string;
  assetId: string;
  depth: number;
  factorX: number;
  factorY: number;
  position: WorldPosition;
  scale: number;
  /** Repeat the texture horizontally to cover the world width. */
  tile?: boolean;
  alpha?: number;
}

export interface EnvironmentConfig {
  /** World size in world units (pixels of the source illustration). */
  size: { width: number; height: number };
  layers: ParallaxLayerConfig[];
  /** Main scene illustration for checkpoint close-ups. */
  sceneAssetId?: string;
  /**
   * Where clue text appears (scene pixels): a parchment board painted in the scene, or, with
   * `floating`, a framed parchment drawn over an empty area of the scene.
   */
  infoBoard?: { x: number; y: number; width: number; height: number; floating?: boolean };
  /** Head position of the character painted in the scene, for speech bubbles. */
  characterAnchor?: WorldPosition;
  /** John's half-body presenter bust in the close-up: centre x, base y (941 = bottom edge) and height, scene pixels. */
  presenterSpot?: { x: number; y: number; height: number };
  ambience?: 'birds' | 'water' | 'music' | 'farm' | 'city' | 'arena';
}

export interface InteractiveClue {
  id: string;
  assetId: string;
  /** Position inside the checkpoint scene (scene pixel coordinates). */
  position: WorldPosition;
  title: string;
  keywords: string[];
  speakingStarter?: string;
  storyStageId: string;
  required: boolean;
  rewardId?: string;
  /** The object is already painted in the scene illustration: render only a glow hotspot over it. */
  painted?: boolean;
  /** True when the illustration for this object does not exist yet (rendered as a marked hotspot). */
  pendingAsset?: boolean;
  /** Presenter order (1 = first): have been → have already → haven't … yet → am going to → will → may. */
  step?: number;
  /** Speaking help shown on the clue card: grammar label + a sentence from John's bucket list. */
  helps?: ClueHelp[];
}

export interface ClueHelp {
  label: string;
  sentence: string;
}

export type StoryStageType = 'dream' | 'motivation' | 'progress' | 'future';

export interface StoryStage {
  id: string;
  title: string;
  type: StoryStageType;
  illustration: string;
  keywords: string[];
  speakingStarter?: string;
  /** Host-only. Never sent to participants. */
  presenterNotes?: string;
  clueIds: string[];
  grammarTopics: GrammarTopic[];
}

export interface MiniGameConfig {
  id: string;
  type: MiniGameType;
  title: string;
  description: string;
  questionIds: string[];
  role: 'main' | 'secondary';
}

export interface RewardConfig {
  id: string;
  title: string;
  kind: 'collectible' | 'badge' | 'coins' | 'stars' | 'xp';
  assetId: string;
  amount?: number;
  pendingAsset?: boolean;
}

export interface CheckpointConfig {
  id: string;
  title: string;
  order: number;
  dream: string;
  /** Node position on the world map. */
  position: WorldPosition;
  /** Path from the previous checkpoint (or start) to this node, in world coordinates. */
  pathFromPrevious: WorldPosition[];
  environment: EnvironmentConfig;
  characterOutfit: CharacterOutfit;
  clues: InteractiveClue[];
  story: StoryStage[];
  miniGames: MiniGameConfig[];
  questionIds: string[];
  rewards: RewardConfig[];
  unlockRequirements: string[];
  grammarFocus: GrammarTopic[];
  speakingStarter: string;
  isFinal?: boolean;
}

export interface AdventureWorld {
  id: string;
  title: string;
  description: string;
  environment: EnvironmentConfig;
  start: WorldPosition;
  checkpoints: CheckpointConfig[];
}

// ---------------- Questions ----------------

export type QuestionType =
  | 'multiple-choice'
  | 'true-false'
  | 'fill-blank'
  | 'sentence-order'
  | 'memory-match'
  | 'grammar-correction'
  | 'timeline'
  | 'dialogue'
  | 'listening'
  | 'prediction'
  | 'object-selection';

export interface AnswerOption {
  id: string;
  text: string;
  illustration?: string;
}

/** What a participant may see before the reveal. Contains no answer key. */
export interface PublicQuestion {
  id: string;
  type: QuestionType;
  text: string;
  illustration?: string;
  audio?: string;
  options: AnswerOption[];
  /** Sentence-order: shuffled tokens. Timeline: items to classify. */
  tokens?: string[];
  buckets?: { id: string; label: string }[];
  grammarTopic: GrammarTopic;
  difficulty: 1 | 2 | 3 | 4 | 5;
  timeLimitSec: number;
  maxPoints: number;
  checkpointId: string;
}

export type AnswerKey =
  | { kind: 'choice'; optionId: string }
  | { kind: 'order'; accepted: readonly (readonly string[])[] }
  | { kind: 'text'; accepted: readonly string[] }
  | { kind: 'buckets'; map: Record<string, string> }
  | { kind: 'open' };

/** Full definition. The answer key and explanation stay on the server in live sessions. */
export interface QuestionDefinition extends PublicQuestion {
  answer: AnswerKey;
  explanation: string;
}

export type AnswerResponse =
  | { kind: 'choice'; optionId: string }
  | { kind: 'order'; tokens: string[] }
  | { kind: 'text'; value: string }
  | { kind: 'buckets'; map: Record<string, string> };

// ---------------- Scoring / session ----------------

export interface ScoringConfig {
  maxPoints: number;
  accuracyShare: number;
  speedShare: number;
  streakBonusPerAnswer: number;
  streakBonusCap: number;
  finalMultiplier: number;
  /** Normalized budget each checkpoint is worth regardless of its question count. */
  checkpointBudget: number;
}

export type SessionPhase =
  | 'LOBBY'
  | 'WORLD_MAP'
  | 'TRAVELING'
  | 'CHECKPOINT_ARRIVAL'
  | 'EXPLORING'
  | 'STORYTELLING'
  | 'MINI_GAME_READY'
  | 'MINI_GAME_ACTIVE'
  | 'QUESTION_ACTIVE'
  | 'ANSWER_REVEAL'
  | 'REWARDS'
  | 'LEADERBOARD'
  | 'CHECKPOINT_COMPLETED'
  | 'NEXT_CHECKPOINT'
  | 'FINAL_ARENA'
  | 'MILLIONAIRE_READY'
  | 'MILLIONAIRE_ACTIVE'
  | 'FINAL_RESULTS'
  | 'WINNER_PODIUM'
  | 'SESSION_COMPLETED'
  | 'PAUSED'
  | 'CANCELLED';

// ---------------- Assets ----------------

export type AssetCategory =
  | 'composite-illustration'
  | 'parallax-background'
  | 'parallax-layer'
  | 'character-portrait'
  | 'sprite-sheet'
  | 'interactive-object'
  | 'landmark'
  | 'path'
  | 'interface'
  | 'reward';

export interface AssetManifestEntry {
  id: string;
  path: string;
  format: string;
  width: number;
  height: number;
  anchor: WorldPosition;
  category: AssetCategory;
  scene: string;
  source: string;
  frames: string[] | null;
  priority: 'critical' | 'lazy';
  status: 'prepared' | 'missing';
}
