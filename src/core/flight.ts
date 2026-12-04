// When a page flight plays and how long its parts last; no DOM, so it can be tested alone.

// The inputs that decide whether two draws belong to the same run.
export interface Mark {
  version: number;
  policy: string;
  frames: number;
  cursor: number;
}

// Milliseconds for one flight: the old page lifts for `lift`, the new page starts at `arriveAt` and
// takes `arrive`, so the two overlap; everything ends at `total`.
export interface FlightTimes {
  lift: number;
  arriveAt: number;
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
// With a victim the new page sets off at 30% while the old one is still lifting out.
export function flightTimes(stepMs: number, victim: boolean): FlightTimes {
  const total = Math.round(Math.min(700, Math.max(160, stepMs * 0.75)));
  if (!victim) return { lift: 0, arriveAt: 0, arrive: total, total };
  const arriveAt = Math.round(total * 0.3);
  return { lift: Math.round(total * 0.6), arriveAt, arrive: total - arriveAt, total };
}
