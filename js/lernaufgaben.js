// Lern-Aufgaben für Zähl-Ballons und Rechen-Sterne: Zählen, Zahlen bis 30, Plus und Minus, genau zuhören.
// Rein, ohne Browser.

export const LEARN_LEVELS = 6;
const clampLevel = (l) => Math.min(LEARN_LEVELS, Math.max(1, Math.floor(l) || 1));

const ONES = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn',
  'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
/** Zahlwort 0–30 ohne Artikel ("sieben", "einundzwanzig"). */
export function numberWord(n) {
  if (n < 20) return ONES[n];
  if (n === 20) return 'zwanzig';
  if (n === 30) return 'dreißig';
  return `${n === 21 ? 'ein' : ONES[n - 20]}undzwanzig`;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const asNoun = (n) => cap(numberWord(n)); // "die Sieben"

export const COLORS = [
  { id: 'rot', word: 'rote', one: 'roten', hex: '#e53935' },
  { id: 'blau', word: 'blaue', one: 'blauen', hex: '#1e88e5' },
  { id: 'gruen', word: 'grüne', one: 'grünen', hex: '#43a047' },
  { id: 'gelb', word: 'gelbe', one: 'gelben', hex: '#fdd835' },
];

const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

const countSay = (color, n) => (n === 1 ? `Lass genau einen ${color.one} Ballon platzen!` : `Lass genau ${numberWord(n)} ${color.word} Ballons platzen!`);
const numberSay = (n) => `Platz die ${asNoun(n)}!`;
const seqSay = (seq) => `Platz ${seq.map(numberWord).join(', ')} der Reihe nach!`;

/** Aufgabe für Zähl-Ballons. */
export function makeBalloonTask(level, rng = Math.random) {
  const l = clampLevel(level);
  if (l <= 2) {
    const color = pick(rng, COLORS);
    const n = l === 1 ? int(rng, 1, 3) : int(rng, 2, 5);
    return { kind: 'count', color, n, show: true, say: countSay(color, n) };
  }
  if (l <= 5) {
    const max = l === 3 ? 10 : l === 4 ? 20 : 30;
    const target = int(rng, 1, max);
    return { kind: 'number', target, max, show: l < 5, say: numberSay(target) };
  }
  const a = int(rng, 1, 28);
  const seq = [a, a + 1, a + 2];
  return { kind: 'sequence', seq, max: 30, show: false, say: seqSay(seq) };
}

/** Falsche Zahl in [lo, max], bevorzugt Nachbarn und vertauschte Ziffern – nie eine der verbotenen. */
function nearMiss(target, lo, max, rng, forbidden) {
  const swapped = target >= 10 ? Number(String(target).split('').reverse().join('')) : -1;
  const near = [target - 1, target + 1, target - 2, target + 2, swapped].filter((x) => x >= lo && x <= max && !forbidden.includes(x));
  if (near.length && rng() < 0.7) return pick(rng, near);
  const all = [];
  for (let x = lo; x <= max; x++) if (!forbidden.includes(x)) all.push(x);
  return pick(rng, all);
}

const RIGHT_SHARE = 0.35;
/**
 * Nächster Ballon. sinceRight = wie viele Ballons seit dem letzten richtigen; ab 2 kommt sicher ein richtiger.
 * step = bei Folgen: welche Zahl als Nächstes dran ist.
 */
export function balloonSpawn(task, sinceRight, rng = Math.random, step = 0) {
  const right = sinceRight >= 2 || rng() < RIGHT_SHARE;
  if (task.kind === 'count') {
    const color = right ? task.color : pick(rng, COLORS.filter((c) => c !== task.color));
    return { color, number: null, right };
  }
  const target = task.kind === 'sequence' ? task.seq[Math.min(step, task.seq.length - 1)] : task.target;
  const max = task.max || 30;
  const number = right ? target : nearMiss(target, 1, max, rng, [target]);
  return { color: pick(rng, COLORS), number, right: number === target };
}

/** Aufgabe für Rechen-Sterne. */
export function makeStarTask(level, rng = Math.random) {
  const l = clampLevel(level);
  if (l <= 2) {
    const answer = l === 1 ? int(rng, 1, 5) : int(rng, 1, 10);
    return { kind: 'dots', a: answer, b: 0, answer, dots: true, hintAfterMs: 0, say: 'Wie viele Punkte sind das?' };
  }
  if (l <= 5) {
    const limit = l === 3 ? 5 : 10;
    const answer = int(rng, 2, limit);
    const a = int(rng, 1, answer - 1);
    const b = answer - a;
    return { kind: 'plus', a, b, answer, dots: l < 5, hintAfterMs: l === 5 ? 8000 : 0, say: `Wie viel ist ${numberWord(a)} plus ${numberWord(b)}?` };
  }
  const a = int(rng, 2, 10);
  const b = int(rng, 1, a - 1);
  return { kind: 'minus', a, b, answer: a - b, dots: true, hintAfterMs: 0, say: `Wie viel ist ${numberWord(a)} minus ${numberWord(b)}?` };
}

/** Nächster Stern mit Zahl 0–10; ab sinceRight 2 sicher der richtige. */
export function starSpawn(task, sinceRight, rng = Math.random) {
  const right = sinceRight >= 2 || rng() < RIGHT_SHARE;
  const number = right ? task.answer : nearMiss(task.answer, 0, 10, rng, [task.answer]);
  return { number, right: number === task.answer };
}

// Sterne je Stufe (Spec 5.2/5.3)
const STAR_TABLE = {
  ballons: [[3, 6, 9], [3, 6, 9], [4, 8, 12], [4, 8, 12], [3, 7, 10], [2, 4, 6]],
  sterne: [[5, 10, 15], [5, 10, 15], [3, 6, 9], [3, 6, 9], [3, 6, 8], [3, 6, 8]],
};
export const learnStarThresholds = (id, level) => STAR_TABLE[id][clampLevel(level) - 1];
export const learnStarsFor = (id, level, score) => learnStarThresholds(id, level).filter((t) => score >= t).length;
export const nextLearnLevel = (level, stars) => (stars >= 3 ? Math.min(LEARN_LEVELS, level + 1) : level);

/** Geschwindigkeit in Bildschirmhöhen pro Sekunde; progress 0 (Start) … 1 (Zeit um). */
export function learnSpeed(id, level, progress = 0) {
  const p = Math.min(1, Math.max(0, progress));
  if (id === 'sterne' && clampLevel(level) >= 3) return 0.11; // Plus/Minus: langsam, ohne Anziehen
  return 0.16 * (1 + 0.3 * p);
}

export const LEARN_PHRASES = {
  tooFew: 'Noch nicht – zähl nochmal!',
  tooMany: 'Das war einer zu viel! Wir fangen nochmal an.',
  wrongColor: 'Das ist die falsche Farbe.',
  thatWas: (n) => `Das war die ${asNoun(n)}.`,
  solved: 'Richtig!',
  levelUp: 'Super! Beim nächsten Mal wird es schwerer.',
  ballonsIntro: 'Hör gut zu, welche Ballons platzen sollen!',
  sterneIntro: 'Fang den Stern mit der richtigen Zahl!',
};

/** Alle Sätze, die vorkommen können (für die Aufnahmen). */
export function allLearnPhrases() {
  const out = new Set(Object.values(LEARN_PHRASES).filter((x) => typeof x === 'string'));
  for (let n = 0; n <= 30; n++) out.add(LEARN_PHRASES.thatWas(n));
  for (const c of COLORS) for (let n = 1; n <= 5; n++) out.add(countSay(c, n));
  for (let n = 1; n <= 30; n++) out.add(numberSay(n));
  for (let a = 1; a <= 28; a++) out.add(seqSay([a, a + 1, a + 2]));
  out.add('Wie viele Punkte sind das?');
  for (let a = 1; a <= 9; a++) for (let b = 1; a + b <= 10; b++) out.add(`Wie viel ist ${numberWord(a)} plus ${numberWord(b)}?`);
  for (let a = 2; a <= 10; a++) for (let b = 1; b < a; b++) out.add(`Wie viel ist ${numberWord(a)} minus ${numberWord(b)}?`);
  return out;
}

/** Testmodus für Eltern: ?test&lernstufe=4 setzt Zähl-Ballons und Rechen-Sterne auf Stufe 4. */
export function parseLearnParam(search) {
  const p = new URLSearchParams(search || '');
  if (!p.has('test') || !p.has('lernstufe')) return null;
  const n = Math.floor(Number(p.get('lernstufe')));
  if (!Number.isFinite(n) || n < 1) return null;
  return Math.min(LEARN_LEVELS, n);
}
