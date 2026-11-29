// Zähl-Ballons und Rechen-Sterne: Die Stimme stellt eine Aufgabe, das Kind tippt die passenden fliegenden Dinge an.
// Zählen, Zahlen bis 30, Plus und Minus, genau zuhören. Jede gelöste Aufgabe gibt einen Punkt.
import { CHALLENGES, CHALLENGE_PHRASES, starsFor } from '../challenges.js';
import {
  makeBalloonTask, balloonSpawn, makeStarTask, starSpawn, learnSpeed, nextLearnLevel, LEARN_PHRASES,
} from '../lernaufgaben.js';
import { seededRandom } from '../pick.js';
import { sage } from '../speech.js';
import { playPop, playPling, playJubel } from '../sound.js';
import { burst } from '../confetti.js';
import { createPenalty, showPause, PENALTY_PHRASE } from '../penalty.js';

const balloonSvg = (color, number) => `<svg viewBox="0 0 60 90" class="balloon"><path d="M30 58 Q32 72 26 88" stroke="#5f6b75" stroke-width="2" fill="none"/>
  <ellipse cx="30" cy="30" rx="24" ry="29" fill="${color}" stroke="#26323d" stroke-width="2.5"/><path d="M26 58 L34 58 L30 63 Z" fill="${color}"/>
  <ellipse cx="21" cy="20" rx="6" ry="9" fill="#fff" opacity="0.45"/>
  ${number === null ? '' : `<text x="30" y="40" text-anchor="middle" font-size="${number >= 10 ? 24 : 28}" font-weight="900" fill="#fff" stroke="#26323d" stroke-width="1.5" paint-order="stroke">${number}</text>`}</svg>`;

const dot = (cls = '') => `<span class="learn-dot ${cls}"></span>`;
/** Punkte in Fünferreihen; die letzten `crossed` sind durchgestrichen (Minus). */
const dotGroup = (n, crossed = 0) => {
  const rows = [];
  for (let i = 0; i < n; i += 5) rows.push(`<span class="learn-dotrow">${Array.from({ length: Math.min(5, n - i) }, (_, k) => dot(i + k >= n - crossed ? 'crossed' : '')).join('')}</span>`);
  return `<span class="learn-dots">${rows.join('')}</span>`;
};

export function render(root, ctx, { id }) {
  const base = CHALLENGES.find((c) => c.id === id);
  const testSeconds = ctx.testMode ? Number(new URLSearchParams(location.search).get('seconds')) : 0;
  const challenge = testSeconds > 0 ? { ...base, seconds: testSeconds } : base;
  const isBalloons = id === 'ballons';
  const level = ctx.store.getLearnLevel(id);
  const rng = seededRandom(Date.now() & 0xffffffff);
  const penalty = createPenalty({ pauses: [3000, 4000, 5000] });

  let score = 0;
  let running = false;
  let over = false;
  let paused = false;
  let endAt = 0;
  let saidTen = false;
  let task = null;
  let step = 0;        // Folge: wie viele Zahlen schon richtig
  let popped = 0;      // Zählen: wie viele richtige Ballons geplatzt
  let sinceRight = 0;
  let solving = false; // kurze Pause zwischen zwei Aufgaben
  let raf = 0;
  let spawnTimer = 0;
  let hintTimer = 0;
  const timers = [];
  const movers = new Set();

  const screen = document.createElement('section');
  screen.className = `screen challenge-screen learn-screen mode-${challenge.mode} ch-${id}`;
  screen.innerHTML = `
    <button class="btn worlds-home" aria-label="Zurück zu den Zeit-Spielen">🏠</button>
    <div class="challenge-top">
      <div class="challenge-timer"><div class="challenge-timer-fill"></div></div>
      <div class="challenge-score">✔ <b>0</b></div>
    </div>
    <div class="learn-task"><button class="btn learn-ear" aria-label="Aufgabe nochmal hören">👂</button><div class="learn-show"></div></div>
    <div class="challenge-field"></div>
    ${isBalloons ? '<div class="learn-tray"></div><button class="btn btn-big btn-go learn-done hidden" aria-label="Fertig">✓</button>' : ''}
    <div class="challenge-overlay"><div class="challenge-count">${challenge.icon}</div></div>`;
  root.appendChild(screen);
  const field = screen.querySelector('.challenge-field');
  const fill = screen.querySelector('.challenge-timer-fill');
  const scoreEl = screen.querySelector('.challenge-score b');
  const overlay = screen.querySelector('.challenge-overlay');
  const countEl = screen.querySelector('.challenge-count');
  const show = screen.querySelector('.learn-show');
  const tray = screen.querySelector('.learn-tray');
  const doneBtn = screen.querySelector('.learn-done');

  screen.querySelector('.worlds-home').addEventListener('click', () => { playPop(); ctx.go('challenges'); });
  screen.querySelector('.learn-ear').addEventListener('click', () => { if (task) sage(task.say); });
  const shake = (el) => { el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle'); };

  // ---------- Aufgabe anzeigen ----------
  function renderTask() {
    clearTimeout(hintTimer);
    if (isBalloons) {
      if (!task.show) {
        // nur hören – bei Folgen zeigen Haken, wie weit es schon ist (ohne die Zahlen zu verraten)
        show.innerHTML = task.kind === 'sequence' ? task.seq.map((_, i) => `<span class="learn-check ${i < step ? 'on' : ''}">${i < step ? '✔' : '○'}</span>`).join('') : '';
      } else if (task.kind === 'count') {
        show.innerHTML = `<span class="learn-balloon">${balloonSvg(task.color.hex, null)}</span>${dotGroup(task.n)}`;
      } else {
        show.innerHTML = `<span class="learn-number">${task.target}</span>`;
      }
      return;
    }
    if (task.kind === 'dots') show.innerHTML = dotGroup(task.a);
    else if (task.kind === 'minus') show.innerHTML = `${dotGroup(task.a, task.b)}<span class="learn-op">${task.a} − ${task.b}</span>`;
    else if (task.dots) show.innerHTML = `${dotGroup(task.a)}<span class="learn-op">+</span>${dotGroup(task.b)}`;
    else {
      show.innerHTML = `<span class="learn-op">${task.a} + ${task.b}</span>`;
      // Hilfe nach 8 s: Punkte zum Abzählen
      hintTimer = setTimeout(() => { if (running && task && !task.dots) show.innerHTML = `<span class="learn-op">${task.a} + ${task.b}</span><span class="learn-hint">${dotGroup(task.a)}<span class="learn-op">+</span>${dotGroup(task.b)}</span>`; }, task.hintAfterMs);
    }
  }

  function newTask(withIntro = false) {
    task = isBalloons ? makeBalloonTask(level, rng) : makeStarTask(level, rng);
    step = 0;
    popped = 0;
    sinceRight = 0;
    if (tray) tray.innerHTML = '';
    if (doneBtn) doneBtn.classList.toggle('hidden', task.kind !== 'count');
    renderTask();
    sage(withIntro ? [challenge.intro, task.say] : task.say);
  }

  function solved() {
    solving = true;
    score++;
    scoreEl.textContent = String(score);
    penalty.right();
    playPling();
    sage(LEARN_PHRASES.solved);
    timers.push(setTimeout(() => { solving = false; if (running) newTask(); }, 900));
  }

  async function wrong(sentence) {
    const ms = penalty.wrong();
    if (!ms) { sage(sentence); return; }
    paused = true;
    sage(PENALTY_PHRASE);
    await showPause(screen, Math.min(ms, Math.max(0, endAt - performance.now())));
    paused = false;
    if (running && task) sage(task.say);
  }

  // ---------- Antippen ----------
  function tap(el) {
    const item = el.item;
    if (task.kind === 'count') {
      if (item.color !== task.color) { playPop(); shake(el); wrong(LEARN_PHRASES.wrongColor); return; }
      pop(el);
      popped++;
      penalty.right();
      playPop();
      tray.insertAdjacentHTML('beforeend', `<span class="learn-tray-item">${balloonSvg(task.color.hex, null)}</span>`);
      return;
    }
    const want = isBalloons ? (task.kind === 'sequence' ? task.seq[step] : task.target) : task.answer;
    if (item.number !== want) {
      playPop();
      shake(el);
      wrong([LEARN_PHRASES.thatWas(item.number), task.say]);
      return;
    }
    pop(el);
    if (task.kind === 'sequence') {
      step++;
      penalty.right();
      playPling();
      renderTask();
      if (step < task.seq.length) return;
    }
    solved();
  }

  function pop(el) {
    el.classList.add('gone');
    movers.delete(el);
    setTimeout(() => el.remove(), 300);
  }

  // Zählen: ✓ – Verzählen ist kein Raten, darum keine Denkpause
  doneBtn?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!running || paused || solving || !task || task.kind !== 'count') return;
    if (popped === task.n) { solved(); return; }
    if (popped < task.n) { playPop(); sage(LEARN_PHRASES.tooFew); return; }
    playPop();
    sage([LEARN_PHRASES.tooMany, task.say]);
    popped = 0;
    tray.innerHTML = '';
  });

  // ---------- Fliegende Dinge ----------
  function spawn() {
    const thing = isBalloons ? balloonSpawn(task, sinceRight, rng, step) : starSpawn(task, sinceRight, rng);
    sinceRight = thing.right ? 0 : sinceRight + 1;
    const el = document.createElement('button');
    el.className = 'challenge-item learn-item';
    el.setAttribute('aria-label', thing.number === null ? `${thing.color.word} Ballon` : String(thing.number));
    el.innerHTML = isBalloons
      ? balloonSvg(thing.color.hex, thing.number)
      : `<span class="learn-star">⭐<b>${thing.number}</b></span>`;
    el.item = thing;
    el.x = 0.08 + rng() * 0.84;
    el.y0 = isBalloons ? 1.05 : taskBottom();
    el.born = performance.now();
    el.speed = learnSpeed(id, level, progress());
    el.style.left = `${(el.x * 100).toFixed(1)}%`;
    el.style.top = `${el.y0 * 100}%`;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!running || paused || solving || el.classList.contains('gone')) return; // Finger und Stift
      tap(el);
    });
    field.appendChild(el);
    movers.add(el);
  }

  function frame(now) {
    const dir = isBalloons ? -1 : 1;
    for (const el of movers) {
      const y = el.y0 + dir * el.speed * ((now - el.born) / 1000);
      el.style.top = `${(y * 100).toFixed(2)}%`;
      if (y < -0.15 || y > 1.1) { movers.delete(el); el.remove(); }
    }
    if (running) raf = requestAnimationFrame(frame);
  }

  // Sterne starten unter der Aufgabenleiste, damit man sie gleich antippen kann
  const taskBottom = () => {
    const bar = screen.querySelector('.learn-task').getBoundingClientRect();
    const h = field.getBoundingClientRect().height || 1;
    return Math.min(0.4, (bar.bottom - field.getBoundingClientRect().top) / h + 0.06);
  };
  const progress = () => (running ? 1 - Math.max(0, endAt - performance.now()) / (challenge.seconds * 1000) : 0);
  const scheduleSpawn = () => {
    spawnTimer = setTimeout(() => { if (!running) return; spawn(); scheduleSpawn(); }, isBalloons ? 1100 : 1300);
  };

  function tick() {
    if (!running) return;
    const left = Math.max(0, endAt - performance.now());
    fill.style.transform = `scaleX(${left / (challenge.seconds * 1000)})`;
    screen.classList.toggle('hurry', left <= 10000);
    // nur gehörte Aufgaben danach wiederholen, sonst wären sie weg
    if (!saidTen && left <= 10000) { saidTen = true; sage(task && !task.show ? [CHALLENGE_PHRASES.tenLeft, task.say] : CHALLENGE_PHRASES.tenLeft); }
    if (left <= 0) finish();
  }

  function start() {
    overlay.classList.add('hidden');
    running = true;
    endAt = performance.now() + challenge.seconds * 1000;
    timers.push(setInterval(tick, 100));
    newTask(true);
    spawn();
    scheduleSpawn();
    raf = requestAnimationFrame(frame);
  }

  function finish() {
    running = false;
    over = true;
    clearTimeout(spawnTimer);
    clearTimeout(hintTimer);
    cancelAnimationFrame(raf);
    const stars = starsFor(challenge, score, level);
    const best = ctx.store.recordChallenge(`${id}@${level}`, score, stars >= 1 ? challenge.stickerId : null);
    const newLevel = nextLearnLevel(level, stars);
    if (newLevel > level) ctx.store.setLearnLevel(id, newLevel);
    if (stars >= 2) { burst(screen, 3000); playJubel(); }
    overlay.classList.remove('hidden');
    overlay.innerHTML = `
      <div class="challenge-result">
        <div class="challenge-result-stars">${[0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('')}</div>
        <div class="challenge-result-score">✔ ${score}</div>
        <div class="challenge-result-best">🏆 ${best}</div>
        <div class="challenge-result-buttons">
          <button class="btn btn-big btn-go challenge-again" aria-label="Nochmal">🔄</button>
          <button class="btn btn-big challenge-back" aria-label="Zu den Zeit-Spielen">⏱</button>
        </div>
      </div>`;
    overlay.querySelector('.challenge-again').addEventListener('click', () => { playPop(); ctx.go('challengePlay', { id }); });
    overlay.querySelector('.challenge-back').addEventListener('click', () => { playPop(); ctx.go('challenges'); });
    sage([CHALLENGE_PHRASES.timeUp, CHALLENGE_PHRASES.stars[stars], ...(newLevel > level ? [LEARN_PHRASES.levelUp] : [])]);
  }

  if (ctx.testMode) screen.testState = () => ({ task, step, popped, score, level });
  sage(CHALLENGE_PHRASES.countdown);
  ['3', '2', '1', 'Los!'].forEach((t, i) => timers.push(setTimeout(() => { if (!over) countEl.textContent = t; }, 400 + i * 800)));
  timers.push(setTimeout(() => { if (!over) start(); }, 400 + 4 * 800 - 300));

  return () => {
    running = false;
    over = true;
    timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
    clearTimeout(spawnTimer);
    clearTimeout(hintTimer);
    cancelAnimationFrame(raf);
  };
}
