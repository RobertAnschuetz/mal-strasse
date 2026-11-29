// Garagen-Hütchenspiel: Wo ist das Auto? Rein, ohne Browser.

const clampLevel = (l) => Math.min(12, Math.max(1, Math.floor(l) || 1));

export const SHUFFLES_PER_ROUND = 3;

const COUNTS = [3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 6];
export const garageCountFor = (level) => COUNTS[clampLevel(level) - 1];

/** Anzahl Mischschritte: Stufe 1 → 4 … Stufe 12 → 21; nach jedem Fehlversuch 40 % weniger, mindestens 1. */
export const swapsFor = (level, failedTries = 0) =>
  Math.max(1, Math.floor((3 + 1.5 * clampLevel(level)) * 0.6 ** Math.max(0, failedTries)));

/** Dauer eines Schritts in ms: 750 (Stufe 1) bis 300 (Stufe 12); nach Fehlversuch +150 ms, höchstens 1100. */
export const swapDurationFor = (level, failedTries = 0) =>
  Math.min(1100, Math.round(750 - (clampLevel(level) - 1) * (450 / 11)) + 150 * Math.max(0, failedTries));

/** Wie viele Ablenkungen beim Mischen vorbeifliegen: ab Stufe 3 eine, ab Stufe 8 zwei. */
export const distractorsFor = (level) => (clampLevel(level) >= 8 ? 2 : clampLevel(level) >= 3 ? 1 : 0);

/** Ab dieser Stufe tauschen manchmal zwei Paare gleichzeitig. */
export const doubleSwapsFrom = 7;

const otherThan = (count, not, rng) => {
  const free = Array.from({ length: count }, (_, k) => k).filter((k) => !not.includes(k));
  return free[Math.floor(rng() * free.length)];
};

/**
 * Mischfolge: Liste von Schritten, jeder Schritt = ein oder zwei Paare [platzA, platzB], die gleichzeitig tauschen.
 * start = Platz des Autos: etwa jeder zweite Schritt bewegt die Auto-Garage wirklich.
 * double = ob zwei Paare gleichzeitig tauschen dürfen (nur mit mindestens 4 Garagen).
 */
export function makeShuffle(count, swaps, rng = Math.random, { start = null, double = false } = {}) {
  let pos = start;
  return Array.from({ length: swaps }, () => {
    const a = pos !== null && rng() < 0.55 ? pos : Math.floor(rng() * count);
    const step = [[a, otherThan(count, [a], rng)]];
    if (double && count >= 4 && rng() < 0.5) {
      const c = otherThan(count, step[0], rng);
      step.push([c, otherThan(count, [...step[0], c], rng)]);
    }
    if (pos !== null) pos = trackCar(pos, [step]);
    return step;
  });
}

/** Wo steht das Auto nach allen Schritten? (Plätze werden getauscht.) */
export const trackCar = (start, steps) =>
  steps.reduce((pos, step) => step.reduce((p, [i, j]) => (p === i ? j : p === j ? i : p), pos), start);
