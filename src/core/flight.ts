// When a page flight plays and how long its parts last; no DOM, so it can be tested alone.

// The inputs that decide whether two draws belong to the same run.
export interface Mark {
  version: number;
  policy: string;
  frames: number;
  cursor: number;
}

// Milliseconds for each part of one flight; they add up to `total`.
export interface FlightTimes {
  shake: number;
  leave: number;
  arrive: number;
  total: number;
}

// Flights play only for one step forward on the same inputs, never after a jump or a reset.
export function shouldFly(prev: Mark | null, next: Mark): boolean {
  return (
    prev !== null &&
    prev.version === next.version &&
    prev.policy === next.policy &&
    prev.frames === next.frames &&
    next.cursor === prev.cursor + 1
  );
}

// Three quarters of a step, kept between 160 and 700 ms so 4x playback still finishes before the next step.
export function flightTimes(stepMs: number, victim: boolean): FlightTimes {
  const total = Math.round(Math.min(700, Math.max(160, stepMs * 0.75)));
  if (!victim) return { shake: 0, leave: 0, arrive: total, total };
  const shake = Math.round(total * 0.2);
  const leave = Math.round(total * 0.35);
  return { shake, leave, arrive: total - shake - leave, total };
}
