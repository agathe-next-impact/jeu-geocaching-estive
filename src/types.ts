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

export interface CadenasReveal {
  /** Pénalité de score lorsque le joueur active le « voir le code » du cadenas. */
  penalty: number;
  /** Code en clair, révélé après opt-in. Non secret côté bundle (déjà déductible par brute-force du hash). */
  code: string;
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
  /** Option d'aide payante : pour les cadenas durs (ex. Morse), révèle le code en clair. */
  cadenasReveal?: CadenasReveal;
  riddle: BoxRiddle;
}

export interface FinalChallenge {
  phraseAnswerHash: string;
  codeMystereHash: string;
  equationLabel: string;
  story?: string;
  /**
   * Connecteurs de la phrase finale (mots de liaison + ponctuation), de
   * longueur 8 : c[0] + slot[0] + c[1] + slot[1] + ... + slot[6] + c[7].
   * Permet d'intercaler 7 slots déposables au milieu des mots de liaison.
   */
  phraseConnectors?: string[];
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

export interface BoxNotes {
  /** Code à 4 chiffres trouvé sur le terrain (rempli par le joueur, sauvegardé). */
  cadenasCode: string;
  /** Valeur peinte sur la pierre, relevée dans la boîte. */
  stoneValue: string;
  /** Brouillon libre du joueur (croquis textuel, anagrammes, etc.). */
  freeText: string;
}

export interface BoxProgress {
  unlocked: boolean;
  solved: boolean;
  unlockAttempts: number;
  answerAttempts: number;
  hintsUsed: number;
  /** Le joueur a révélé le décrypteur ROT13 pour cette boîte → pénalité de score. */
  decoderUsed: boolean;
  /** Le joueur a demandé à voir le code du cadenas (option payante) → pénalité de score. */
  cadenasRevealed: boolean;
  unlockedAt?: string;
  solvedAt?: string;
  /** Notes persistées du carnet de route. */
  notes: BoxNotes;
}

export interface FinalProgress {
  phraseSolved: boolean;
  codeSolved: boolean;
  phraseAttempts: number;
  codeAttempts: number;
  solvedAt?: string;
  lastComputedCode?: number;
  /**
   * 7 emplacements de la phrase finale. Chaque case contient soit le fragment
   * déposé (« RETOURNE », « TON POINT »…), soit une chaîne vide.
   */
  phraseSlots: string[];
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
