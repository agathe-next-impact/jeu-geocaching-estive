import { TRIZAC_TRAIL } from '../data/trizac';
import type { GameState } from '../types';

export interface Rank {
  key: string;
  label: string;
  icon: string;
  /** Sceaux nécessaires pour atteindre ce rang (le final débloque le dernier). */
  threshold: number;
}

export interface Badge {
  key: string;
  label: string;
  icon: string;
  hint: string;
  earned: boolean;
}

const RANKS: Rank[] = [
  { key: 'apprenti', label: 'Apprenti', icon: '🔰', threshold: 0 },
  { key: 'limier', label: 'Fin limier', icon: '🐾', threshold: 2 },
  { key: 'inquistaire', label: 'Inquistaire', icon: '🔎', threshold: 5 },
  { key: 'gardien', label: 'Gardien du Pioulat', icon: '🏅', threshold: 7 }
];

export function solvedCount(state: GameState): number {
  return TRIZAC_TRAIL.boxes.filter((box) => state.boxes[box.id]?.solved).length;
}

/** Erreurs cumulées : tentatives ratées de code, d'énigme, de phrase et de code mystère. */
export function totalErrors(state: GameState): number {
  const boxErrors = TRIZAC_TRAIL.boxes.reduce((sum, box) => {
    const p = state.boxes[box.id];
    if (!p) return sum;
    const unlockFails = Math.max(0, p.unlockAttempts - (p.unlocked ? 1 : 0));
    const answerFails = Math.max(0, p.answerAttempts - (p.solved ? 1 : 0));
    return sum + unlockFails + answerFails;
  }, 0);
  const phraseFails = Math.max(0, state.final.phraseAttempts - (state.final.phraseSolved ? 1 : 0));
  const codeFails = Math.max(0, state.final.codeAttempts - (state.final.codeSolved ? 1 : 0));
  return boxErrors + phraseFails + codeFails;
}

export function computeRank(state: GameState): { current: Rank; next?: Rank } {
  const solved = state.final.codeSolved ? 7 : solvedCount(state);
  let current = RANKS[0];
  let next: Rank | undefined = RANKS[1];
  for (let i = 0; i < RANKS.length; i += 1) {
    if (solved >= RANKS[i].threshold) {
      current = RANKS[i];
      next = RANKS[i + 1];
    }
  }
  return { current, next };
}

export function computeBadges(state: GameState): Badge[] {
  const solved = solvedCount(state);
  const totalHints = TRIZAC_TRAIL.boxes.reduce((sum, box) => sum + (state.boxes[box.id]?.hintsUsed ?? 0), 0);
  const decoderEverUsed = TRIZAC_TRAIL.boxes.some((box) => state.boxes[box.id]?.decoderUsed);
  const cadenasEverRevealed = TRIZAC_TRAIL.boxes.some((box) => state.boxes[box.id]?.cadenasRevealed);
  const unlockedBoxes = TRIZAC_TRAIL.boxes.filter((box) => state.boxes[box.id]?.unlocked);
  const cleanUnlocks =
    unlockedBoxes.length > 0 && unlockedBoxes.every((box) => state.boxes[box.id].unlockAttempts <= 1);
  const finished = state.final.codeSolved;

  return [
    {
      key: 'sans-filet',
      label: 'Sans filet',
      icon: '🪢',
      hint: 'Aucune aide utilisée',
      earned: solved > 0 && totalHints === 0 && !decoderEverUsed && !cadenasEverRevealed
    },
    {
      key: 'oeil-salers',
      label: 'Œil de Salers',
      icon: '👁️',
      hint: 'Aucun code faux',
      earned: cleanUnlocks
    },
    {
      key: 'pas-de-velours',
      label: 'Pas de velours',
      icon: '🐾',
      hint: 'Fini avec moins de 3 erreurs',
      earned: finished && totalErrors(state) < 3
    },
    {
      key: 'gardien-estives',
      label: 'Gardien des estives',
      icon: '🏔️',
      hint: 'Enquête terminée',
      earned: finished
    }
  ];
}
