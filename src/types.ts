export type RiddleType =
  | 'observation'
  | 'rot13'
  | 'morse'
  | 'alphabet'
  | 'substitution'
  | 'image';

export interface TrailPoint {
  lat: number;
  lng: number;
}

export interface BoxRiddle {
  type: RiddleType;
  title: string;
  prompt: string;
  answerHash: string;
  collectedWord: string;
  hints: string[];
}

export interface TrailBox {
  id: string;
  order: number;
  name: string;
  plusCode?: string;
  point: TrailPoint;
  radiusMeters: number;
  unlockCodeHash: string;
  icon?: string;
  lore?: string;
  localFact?: string;
  fieldMission?: string;
  visualTag?: string;
  /** Photo optimisée du lieu (WebP), servie depuis `public/`. Absente → seul le LQIP s'affiche. */
  image?: string;
  /** Texte alternatif de la photo du lieu. */
  imageAlt?: string;
  /** Placeholder très léger (LQIP) affiché flou pendant le chargement et en cas de photo manquante. */
  blurDataURL?: string;
  riddle: BoxRiddle;
}

export interface FinalChallenge {
  phraseAnswerHash: string;
  codeMystereHash: string;
  equationLabel: string;
  story?: string;
}

export interface TrailConfig {
  id: string;
  name: string;
  commune: string;
  start: TrailPoint;
  startLabel: string;
  defaultZoom: number;
  tagline?: string;
  intro?: string;
  boxes: TrailBox[];
  final: FinalChallenge;
}

export interface BoxProgress {
  unlocked: boolean;
  solved: boolean;
  unlockAttempts: number;
  answerAttempts: number;
  hintsUsed: number;
  unlockedAt?: string;
  solvedAt?: string;
}

export interface FinalProgress {
  phraseSolved: boolean;
  codeSolved: boolean;
  phraseAttempts: number;
  codeAttempts: number;
  solvedAt?: string;
  lastComputedCode?: number;
}

export interface GameState {
  version: 1;
  trailId: string;
  startedAt?: string;
  completedAt?: string;
  activeBoxId: string;
  lastKnownPosition?: TrailPoint;
  boxes: Record<string, BoxProgress>;
  final: FinalProgress;
}

export interface ScoreBreakdown {
  boxesPoints: number;
  finalPoints: number;
  timeBonus: number;
  total: number;
}
