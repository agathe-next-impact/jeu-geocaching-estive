import { TRIZAC_TRAIL } from '../data/trizac';
import type { BoxProgress, GameState } from '../types';

const STORAGE_KEY = 'inquistaire-auvernhat:pwa-state:v1';

function createBoxProgress(): BoxProgress {
  return {
    unlocked: false,
    solved: false,
    unlockAttempts: 0,
    answerAttempts: 0,
    hintsUsed: 0,
    decoderUsed: false,
    cadenasRevealed: false,
    notes: { cadenasCode: '', stoneValue: '', freeText: '' }
  };
}

export function createFreshState(): GameState {
  return {
    version: 1,
    trailId: TRIZAC_TRAIL.id,
    activeBoxId: TRIZAC_TRAIL.boxes[0]?.id ?? '',
    boxes: Object.fromEntries(TRIZAC_TRAIL.boxes.map((box) => [box.id, createBoxProgress()])),
    final: {
      phraseSolved: false,
      codeSolved: false,
      phraseAttempts: 0,
      codeAttempts: 0,
      phraseSlots: ['', '', '', '', '', '', '']
    }
  };
}

export function loadState(): GameState {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return createFreshState();

  try {
    const parsed = JSON.parse(raw) as GameState;
    if (parsed.version !== 1 || parsed.trailId !== TRIZAC_TRAIL.id) return createFreshState();

    for (const box of TRIZAC_TRAIL.boxes) {
      const existing = parsed.boxes[box.id] ?? createBoxProgress();
      // Migration douce : champs ajoutés après v1 -> valeur par défaut.
      if (typeof existing.decoderUsed !== 'boolean') existing.decoderUsed = false;
      if (typeof existing.cadenasRevealed !== 'boolean') existing.cadenasRevealed = false;
      if (!existing.notes) existing.notes = { cadenasCode: '', stoneValue: '', freeText: '' };
      parsed.boxes[box.id] = existing;
    }
    if (!Array.isArray(parsed.final.phraseSlots) || parsed.final.phraseSlots.length !== 7) {
      parsed.final.phraseSlots = ['', '', '', '', '', '', ''];
    }

    return parsed;
  } catch {
    return createFreshState();
  }
}

export function saveState(state: GameState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function clearState(): void {
  localStorage.removeItem(STORAGE_KEY);
}
