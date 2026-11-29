// Predict mode rules: judging a hit/miss guess and keeping the score.

import type { FrameSlot, Step } from './types';

export interface Guess {
  hit: boolean;
  victimSlot: number | null;
}

// A victim has to be chosen only when no frame is free.
export function framesFull(frames: (FrameSlot | null)[]): boolean {
  return frames.length > 0 && frames.every((f) => f !== null);
}

// Right means the same outcome and, on an eviction, the same frame.
export function judge(step: Step, guess: Guess): boolean {
  if (step.is_hit) return guess.hit;
  return !guess.hit && guess.victimSlot === step.evicted_from_slot;
}

// The first answer for a step wins, so going back cannot improve the score.
export function record(score: Map<number, boolean>, step: number, correct: boolean): void {
  if (!score.has(step)) score.set(step, correct);
}

// Score as "right / answered".
export function scoreText(score: Map<number, boolean>): string {
  let right = 0;
  for (const ok of score.values()) if (ok) right++;
  return `${right} / ${score.size}`;
}
