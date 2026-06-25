import { TRIZAC_TRAIL } from '../data/trizac';
import type { GameState, ScoreBreakdown } from '../types';

export function allBoxesSolved(state: GameState): boolean {
  return TRIZAC_TRAIL.boxes.every((box) => state.boxes[box.id]?.solved);
}

export function collectedPhrase(state: GameState): string {
  return TRIZAC_TRAIL.boxes
    .filter((box) => state.boxes[box.id]?.solved)
    .sort((a, b) => a.order - b.order)
    .map((box) => box.riddle.collectedWord)
    .join(' ');
}

export function elapsedMinutes(state: GameState): number | undefined {
  if (!state.startedAt) return undefined;
  const end = state.completedAt ? Date.parse(state.completedAt) : Date.now();
  return Math.max(0, Math.round((end - Date.parse(state.startedAt)) / 60_000));
}

export function computeTimeBonus(minutes?: number): number {
  if (minutes === undefined) return 0;
  if (minutes <= 90) return 150;
  if (minutes <= 120) return 100;
  if (minutes <= 180) return 50;
  return 0;
}

export function computeScore(state: GameState): ScoreBreakdown {
  const boxesPoints = TRIZAC_TRAIL.boxes.reduce((sum, box) => {
    const progress = state.boxes[box.id];
    if (!progress?.solved) return sum;

    const base = 100;
    const noUnlockErrorBonus = progress.unlockAttempts <= 1 ? 20 : 0;
    const hintsPenalty = progress.hintsUsed * 15;
    const attemptsPenalty = Math.max(0, progress.answerAttempts - 1) * 5;

    return sum + Math.max(20, base + noUnlockErrorBonus - hintsPenalty - attemptsPenalty);
  }, 0);

  const finalPoints = (state.final.phraseSolved ? 200 : 0) + (state.final.codeSolved ? 100 : 0);
  const timeBonus = state.final.phraseSolved && state.final.codeSolved ? computeTimeBonus(elapsedMinutes(state)) : 0;

  return {
    boxesPoints,
    finalPoints,
    timeBonus,
    total: boxesPoints + finalPoints + timeBonus
  };
}
