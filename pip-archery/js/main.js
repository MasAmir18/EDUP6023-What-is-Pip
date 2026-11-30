import { World } from './world.js?v=4';
import { drawClue, levels, questions } from './levels.js?v=4';
import { HostLink } from './link.js?v=phone-required';
import { Audio } from './audio.js?v=4';
import { scoreboardURL } from './network-config.js?v=4';

const $ = (id) => document.getElementById(id);
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const time = () => performance.now();
const load = (name, fallback) => {
  try {
    return JSON.parse(localStorage.getItem('pip-archery-' + name)) ?? fallback;
  } catch {
    return fallback;
  }
};
const save = (name, value) => {
  try {
    localStorage.setItem('pip-archery-' + name, JSON.stringify(value));
  } catch {}
};
const settings = {
  quality: 'medium',
  music: 0.55,
  effects: 0.8,
  voice: false,
  cinematic: true,
  assist: true,
  keyboard: false,
  ...load('settings', {}),
};
const records = load('records', {});
const audio = new Audio(settings);
const dialog = $('dialog'),
  body = $('dialog-body'),
  range = $('range'),
  notice = $('notice');
const aims = { x: 0.5, y: 0.5 },
  phoneAim = { x: 0.5, y: 0.5 };
let world,
  selected = 0,
  phase = 'menu',
  modal = '',
  usingPhone = false,
  drawFrom = null,
  drawAt = 0,
  arrow = null,
  queue = [],
  questionIndex = 0,
  wind = 0,
  labels = [];
let score = 0,
  combo = 0,
  bestCombo = 0,
  correct = 0,
  wrong = 0,
  misses = 0,
  shots = 0,
  arrows = 0,
  started = 0,
  pausedAt = 0,
  pauseTotal = 0;
let last = 0,
  reaction = null,
  elapsed = 0,
  paused = false,
  locked = false,
  pointer = null,
  assist = settings.assist,
  chosen = -1;
let result = null;
document.body.classList.toggle('embedded', window.top !== window.self);
document.addEventListener('pointerdown', () => audio.start(), { once: true });
document.addEventListener('keydown', () => audio.start(), { once: true });

const host = new HostLink(
  (state, message) => {
    const connected = state === 'connected',
      reconnecting = state === 'reconnecting';
    $('connection').textContent = connected
      ? 'Phone paired'
      : reconnecting
        ? 'Reconnecting…'
        : 'Connect phone';
    $('input-status').textContent = connected
      ? 'Phone paired'
      : reconnecting
        ? 'Phone reconnecting'
        : 'Phone required';
    if (modal === 'pair') renderPair(message);
  },
  (action, point) => {
    if (action === 'aim') {
      Object.assign(phoneAim, point);
      usingPhone = true;
    }
    if (action === 'recenter') {
      phoneAim.x = phoneAim.y = 0.5;
      usingPhone = true;
    }
    if (action === 'draw') {
      Object.assign(aims, phoneAim);
      usingPhone = true;
      startDraw('phone');
    }
    if (action === 'release') {
      if (drawFrom === 'phone') {
        Object.assign(aims, phoneAim);
        finishDraw('phone');
      }
    }
    if (action === 'cancel' && drawFrom === 'phone') cancelDraw();
    if (action === 'disconnect' || action === 'lost') {
      usingPhone = false;
      cancelDraw();
      if (phase === 'play') open('pair');
    }
  },
);
addEventListener('pagehide', () => host.reset(false));
try {
  world = new World($('scene'));
  world.quality(settings.quality);

  world.load(levels[0], 0);
} catch (error) {
  console.error(error);
  $('play').disabled = true;
  $('play').textContent = 'WebGL unavailable';
  document.querySelector('.hero p').textContent =
    'Open the game in a browser with WebGL and hardware acceleration enabled.';
}

function courseButtons() {
  $('course-list').replaceChildren(
    ...levels.map((level, i) => {
      const button = document.createElement('button');
      button.className = 'course';
      button.type = 'button';
      button.setAttribute('aria-pressed', String(i === selected));
      const preview = document.createElement('img');
      preview.className = 'thumb';
      preview.src = 'assets/course-' + (i + 1) + '.webp';
      preview.alt = '';
      const names = document.createElement('span'),
        title = document.createElement('b'),
        meta = document.createElement('small');
      title.textContent = level.name;
      const best = records[i];
      meta.textContent = best
        ? level.difficulty +
          ' · ' +
          best.score +
          ' pts · ' +
          '★'.repeat(best.stars) +
          '☆'.repeat(3 - best.stars)
        : level.difficulty + ' · ' + level.subtitle;
      names.append(title, meta);
      const arrow = document.createElement('span');
      arrow.className = 'arrow';
      arrow.textContent = i === selected ? '◆' : '›';
      arrow.setAttribute('aria-hidden', 'true');
      button.append(preview, names, arrow);
      button.addEventListener('click', () => select(i, true));
      return button;
    }),
  );
  $('location').textContent = levels[selected].name;
}
function select(i, focus = false) {
  if (i !== selected) world?.load(levels[i], i);
  selected = i;
  courseButtons();
  if (focus) $('course-list').children[i]?.focus();
}
courseButtons();

const titles = {
  pair: 'Connect your phone',
  settings: 'Settings',
  help: 'How to play',
  leaderboard: 'Local leaderboard',
  pause: 'Paused',
  results: 'Course results',
};
function setPause(value) {
  if (phase !== 'play' || paused === value) return;
  paused = value;
  if (value) {
    pausedAt = time();
    cancelDraw();
    host.event('pause');
  } else {
    pauseTotal += time() - pausedAt;
    range.focus({ preventScroll: true });
  }
}
function open(name, message) {
  $('close-dialog').hidden = false;
  modal = name;
  $('dialog-title').textContent =
    name === 'results' && selected === 4 ? 'Championship results' : titles[name];
  if (name === 'pair' && host.state === 'idle') {
    renderPair(message);
    host.start();
  } else if (name === 'pair') renderPair(message);
  else if (name === 'settings') renderSettings();
  else if (name === 'leaderboard') renderLeaderboard();
  else if (name === 'results') renderResults();
  else if (name === 'help') {
    body.innerHTML =
      '<p>Connect your phone before starting a course.</p><p>Study the picture and complete the sentence by shooting the target with the matching word.</p><ol><li>Aim with your mouse, drag on the range, or connect a phone and calibrate it.</li><li>Hold the pointer, Space, or the phone’s Draw button. Release to send the arrow.</li><li>If you miss, aim again. After a hit, read Pip’s explanation and continue.</li></ol><p>Use arrow keys to aim, or turn on the keyboard target buttons in Settings. Press R to centre the aim and Escape to pause. Every course is open for assessment.</p>';
  } else if (name === 'pause') {
    body.innerHTML =
      '<p>Your progress in this course is saved while this screen is open.</p><div class="dialog-actions"><button class="gold" id="resume">Resume course</button><button class="glass" id="restart">Restart course</button><button class="glass" id="back-menu">Main menu</button></div>';
    $('resume').onclick = close;
    $('restart').onclick = start;
    $('back-menu').onclick = menu;
  }
  setPause(true);
  if (!dialog.open) dialog.showModal();
}
function close() {
  if ((phase === 'play' || (phase === 'menu' && modal === 'pair')) && host.state !== 'connected') {
    open('pair');
    return;
  }
  if (dialog.open) dialog.close();
  const was = modal;
  modal = '';
  if (was === 'results') {
    menu();
    return;
  }
  setPause(false);
}
dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  close();
});
$('close-dialog').onclick = close;
for (const button of document.querySelectorAll('[data-open]'))
  button.addEventListener('click', () => open(button.dataset.open));
$('pause').onclick = () => open('pause');

function renderPair(message) {
  const entryBlocked = phase === 'menu' && host.state !== 'connected';
  $('close-dialog').hidden = entryBlocked;
  const state = host.state;
  body.replaceChildren();
  const detail = document.createElement('p');
  detail.setAttribute('role', 'status');
  detail.textContent =
    message ||
    ({
      starting: 'Contacting the pairing service…',
      ready: 'Scan the QR code with your phone camera.',
      connected: 'Phone paired. Enable motion and calibrate, or aim by touch.',
      reconnecting: 'Phone connection lost. Reconnecting…',
      error: 'The pairing service is unavailable. Try again.',
    }[state] ??
      'Starting secure pairing…');
  if (state !== 'connected') {
    const prompt = document.createElement('p');
    prompt.textContent = 'Please connect your phone.';
    body.append(prompt);
  }
  body.append(detail);
  if (host.url && state !== 'connected') {
    const pairing = document.createElement('div');
    pairing.className = 'qr';
    if (globalThis.qrcode) {
      const qr = globalThis.qrcode(0, 'M');
      qr.addData(host.url.href);
      qr.make();
      const img = document.createElement('img');
      img.src = qr.createDataURL(5, 8);
      img.alt = 'Scan to open this session on your phone';
      pairing.append(img);
      body.append(pairing);
    }
    const href = document.createElement('a');
    href.className = 'pair-url';
    href.href = host.url.href;
    href.target = '_blank';
    href.rel = 'noopener';
    href.textContent = 'Open controller ↗';
    body.append(href);
    const code = document.createElement('p');
    code.textContent =
      'Manual code ' + host.url.searchParams.get('room') + '.' + host.url.searchParams.get('key');
    code.style.overflowWrap = 'anywhere';
    body.append(code);
  }
  const actions = document.createElement('div');
  actions.className = 'dialog-actions';
  if (state === 'connected' || phase === 'play') {
    const proceed = document.createElement('button');
    proceed.className = 'glass';
    proceed.textContent =
      state === 'connected'
        ? phase === 'menu'
          ? 'Start selected course'
          : 'Back to game'
        : 'Main menu';
    proceed.onclick = state !== 'connected' ? menu : phase === 'menu' ? start : close;
    actions.append(proceed);
  }
  if (['idle', 'error', 'reconnecting', 'connected'].includes(state)) {
    const reset = document.createElement('button');
    reset.className = 'glass';
    reset.textContent = state === 'connected' ? 'Disconnect phone' : 'Generate a new code';
    reset.onclick = () => {
      host.reset();
      if (state !== 'connected') host.start();
    };
    actions.append(reset);
  }
  if (entryBlocked) {
    const exit = document.createElement('a');
    exit.href = new URL('../../#page7', import.meta.url).href;
    exit.target = window.parent === window ? '_self' : '_parent';
    exit.textContent = 'Return to PIP';
    actions.append(exit);
  }
  body.append(actions);
}
function renderSettings() {
  body.innerHTML =
    '<div class="settings"><label>Graphics <select id="quality"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label><label>Music <input id="music" type="range" min="0" max="1" step=".05"></label><label>Sound effects <input id="effects" type="range" min="0" max="1" step=".05"></label><label>Read feedback aloud <input type="checkbox" id="voice"></label><label>Follow arrow on release <input type="checkbox" id="cinematic"></label><label>Wider targets and steadier wind <input type="checkbox" id="assist"></label><label>Show keyboard target buttons <input type="checkbox" id="keyboard"></label><button class="glass" id="fullscreen">Toggle fullscreen</button></div>';
  for (const key of Object.keys(settings)) {
    const input = $(key);
    if (!input) continue;
    if (input.type === 'checkbox') input.checked = settings[key];
    else input.value = settings[key];
    input.oninput = () => {
      settings[key] =
        input.type === 'checkbox'
          ? input.checked
          : input.type === 'range'
            ? Number(input.value)
            : input.value;
      save('settings', settings);
      if (key === 'quality') world?.quality(settings.quality);
      if (key === 'keyboard') $('keyboard-targets').hidden = !settings.keyboard;
    };
  }
  $('fullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen)
        await document.documentElement.requestFullscreen();
      else throw new Error('Fullscreen unavailable');
    } catch {
      $('fullscreen').textContent = 'Fullscreen unavailable here. Open the full game.';
    }
  };
}
function renderLeaderboard() {
  body.replaceChildren();
  const intro = document.createElement('p');
  intro.textContent = 'Best completed score on this browser for each course.';
  body.append(intro);
  const items = document.createElement('ol');
  const sorted = Object.entries(records).sort(([, a], [, b]) => b.score - a.score);
  if (!sorted.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Play a course to record your first score.';
    body.append(empty);
    return;
  }
  for (const [i, r] of sorted) {
    if (!levels[i]) continue;
    const li = document.createElement('li');
    li.textContent = levels[i].name + ' · ' + r.score + ' points · ' + '★'.repeat(r.stars);
    items.append(li);
  }
  body.append(items);
}
function menu() {
  phase = 'menu';
  paused = false;
  locked = false;
  reaction = null;
  arrow = null;
  cancelDraw();
  modal = '';
  if (dialog.open) dialog.close();
  world?.clearTargets();
  world?.clearArrows();
  $('game').hidden = true;
  $('menu').hidden = false;
  $('menu-footer').hidden = false;
  document.body.classList.remove('playing');
  courseButtons();
}
function start() {
  if (host.state !== 'connected') {
    open('pair');
    return;
  }
  if (!world) return;
  audio.start();
  if (dialog.open) dialog.close();
  modal = '';
  phase = 'play';
  paused = false;
  locked = false;
  reaction = null;
  arrow = null;
  drawFrom = null;
  score = combo = bestCombo = correct = wrong = misses = shots = questionIndex = 0;
  started = time();
  pauseTotal = 0;
  elapsed = 0;
  assist = settings.assist;
  aims.x = aims.y = phoneAim.x = phoneAim.y = 0.5;
  usingPhone = host.state === 'connected';
  queue = questions(levels[selected]);
  $('menu').hidden = true;
  $('menu-footer').hidden = true;
  $('game').hidden = false;
  $('keyboard-targets').hidden = !settings.keyboard;
  document.body.classList.add('playing');
  nextQuestion();
  range.focus({ preventScroll: true });
}
$('play').onclick = start;
function nextQuestion() {
  world.clearArrows();
  arrow = null;
  locked = false;
  chosen = -1;
  reaction = null;
  hideNotice();
  if (questionIndex === queue.length) {
    finish();
    return;
  }
  const q = queue[questionIndex];
  $('progress').textContent = levels[selected].name + ' · ' + (questionIndex + 1) + ' / ' + queue.length;
  $('question').textContent = q.prompt;
  drawClue($('clue'), q.word);
  $('clue').setAttribute(
    'aria-label',
    'Illustrated clue. An apple is shown relative to ' +
      (q.word === 'between' || q.word === 'among' ? 'baskets.' : q.prompt.split('___ ')[1]),
  );
  wind = levels[selected].wind * (Math.random() > 0.5 ? 1 : -1) * (0.65 + Math.random() * 0.35);
  arrows = 3;
  updateHUD();
  world.setTargets(q.options, assist);
  labels = q.options.map((word) => {
    const label = document.createElement('span');
    label.className = 'target-label';
    label.textContent = word;
    return label;
  });
  $('labels').replaceChildren(...labels);
  $('keyboard-targets').replaceChildren(
    ...q.options.map((word, i) => {
      const button = document.createElement('button');
      button.className = 'glass';
      button.textContent = i + 1 + ' · ' + word;
      button.onclick = () => aimAt(i, true);
      return button;
    }),
  );
}
function updateHUD() {
  $('score').textContent = score;
  $('combo').textContent = combo;
  $('arrows').textContent = arrows;
  $('wind').textContent = (wind >= 0 ? '→ ' : '← ') + Math.abs(wind).toFixed(1);
}
function hideNotice() {
  notice.hidden = true;
  notice.classList.remove('miss');
  notice.replaceChildren();
}
function showNotice(title, detail, action, miss = false) {
  notice.replaceChildren();
  notice.classList.toggle('miss', miss);
  notice.hidden = false;
  const h = document.createElement('h3');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = detail;
  notice.append(h, p);
  if (action) {
    const button = document.createElement('button');
    button.className = 'gold';
    button.textContent = questionIndex + 1 === queue.length ? 'Finish course' : 'Next question →';
    button.onclick = () => {
      questionIndex++;
      nextQuestion();
      if (phase === 'play') range.focus({ preventScroll: true });
    };
    notice.append(button);
    button.focus({ preventScroll: true });
  }
}
function startDraw(source) {
  if (host.state !== 'connected' || phase !== 'play' || paused || locked || arrow || drawFrom) return;
  hideNotice();
  drawFrom = source;
  drawAt = time();
  audio.cue('draw');
}
function cancelDraw() {
  drawFrom = null;
  pointer = null;
  $('draw-meter').value = 0;
}
function finishDraw(source) {
  if (drawFrom !== source) return;
  const tension = clamp((time() - drawAt) / 850, 0, 1);
  cancelDraw();
  if (host.state !== 'connected' || paused || phase !== 'play' || locked || arrow) return;
  if (chosen >= 0 && !usingPhone) {
    const p = world.targetPoint(world.targets[chosen]);
    aims.x = p.x / innerWidth;
    aims.y = p.y / innerHeight;
  }
  arrow = world.launch(aims.x, aims.y, tension, actualWind(), assist || chosen >= 0);
  if (!arrow) return;
  shots++;
  arrows--;
  updateHUD();
  audio.cue('release');
}
function actualWind() {
  return wind * (selected >= 3 ? 1 + Math.sin(elapsed * 0.72) * 0.37 : 1);
}
function impact(res) {
  arrow = null;
  if (res.miss) {
    misses++;
    audio.cue('miss');
    host.event('impact', 'miss');
    if (arrows <= 0) {
      arrows = 3;
      world.clearArrows();
      updateHUD();
      showNotice(
        'Three more practice arrows',
        'Keep going. Misses affect shooting accuracy only.',
        false,
        true,
      );
      return;
    }
    updateHUD();
    showNotice(
      'Missed the target',
      'Adjust your aim and try again. A miss counts only toward shooting accuracy.',
      false,
      true,
    );
    return;
  }
  locked = true;
  audio.cue('impact');
  const question = queue[questionIndex],
    right = res.target.word === question.word;
  const index = world.targets.indexOf(res.target);
  res.target.core.color.set(right ? 0x80dc83 : 0xd89c66);
  labels[index].classList.add(right ? 'hit' : 'wrong');
  reaction = { correct: right, age: 0 };
  host.event('impact', right ? 'correct' : 'wrong');
  if (right) {
    correct++;
    combo++;
    bestCombo = Math.max(bestCombo, combo);
    score += 100 + (res.ratio < 0.23 ? 25 : 0) + Math.max(0, combo - 1) * 10;
  } else {
    wrong++;
    combo = 0;
  }
  updateHUD();
  audio.cue(right ? 'correct' : 'wrong');
  const feedback = right
    ? question.explanation
    : 'The answer is “' + question.word + '”. ' + question.explanation;
  showNotice(right ? 'Nice shot!' : 'Good try!', feedback, true);
  audio.say(feedback);
}
function finish() {
  const seconds = Math.round((time() - started - pauseTotal) / 1000);
  const stars = correct === queue.length ? 3 : correct >= Math.ceil(queue.length / 2) ? 2 : 1;
  score += 50;
  result = {
    course: levels[selected].name,
    score,
    stars,
    correct,
    wrong,
    misses,
    shots,
    bestCombo,
    seconds,
  };
  if (!records[selected] || records[selected].score < score) {
    records[selected] = { score, stars };
    save('records', records);
  }
  if (scoreboardURL && /^https:\/\/script\.google\.com\//.test(scoreboardURL)) {
    fetch(scoreboardURL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(result),
      mode: 'no-cors',
      keepalive: true,
    }).catch(() => {});
  }
  if (window.parent !== window) {
    window.parent.postMessage(
      { type: 'pip-score', game: 'archery', score: correct, max: queue.length },
      location.origin,
    );
  }
  phase = 'results';
  reaction = { correct: true, age: 0 };
  audio.cue('victory');
  open('results');
}
function renderResults() {
  body.innerHTML =
    '<p id="award"></p><div class="results" id="results-stats"></div><div class="dialog-actions"><button id="main-menu" class="glass">Main menu</button><button id="replay" class="glass">Play again</button></div>';
  const percent = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
  $('award').textContent =
    (selected === 4 ? '🏆 ' : '') +
    result.course +
    ' · ' +
    '★'.repeat(result.stars) +
    '☆'.repeat(3 - result.stars);
  const items = [
    ['Course score', result.score],
    ['Grammar accuracy', percent(result.correct, result.correct + result.wrong)],
    ['Shooting accuracy', percent(result.correct + result.wrong, result.shots)],
    ['Missed shots', result.misses],
    ['Correct answers', result.correct],
    ['Incorrect answers', result.wrong],
    ['Best combo', result.bestCombo],
    ['Time', result.seconds + ' sec'],
  ];
  for (const [label, value] of items) {
    const el = document.createElement('div'),
      title = document.createElement('span'),
      number = document.createElement('b');
    title.textContent = label;
    number.textContent = value;
    el.append(number, title);
    $('results-stats').append(el);
  }
  if (selected < 4) {
    const next = document.createElement('button');
    next.className = 'gold';
    next.textContent = 'Next course →';
    next.onclick = () => {
      select(selected + 1);
      start();
    };
    body.querySelector('.dialog-actions').prepend(next);
  }
  $('main-menu').onclick = menu;
  $('replay').onclick = start;
}
function pointerAim(event) {
  usingPhone = false;
  chosen = -1;
  aims.x = clamp(event.clientX / innerWidth, 0.005, 0.995);
  aims.y = clamp(event.clientY / innerHeight, 0.005, 0.995);
}
range.onpointermove = (event) => {
  if (!paused && phase === 'play' && (pointer === null || pointer === event.pointerId))
    pointerAim(event);
};
range.onpointerdown = (event) => {
  if (event.button !== 0 || pointer !== null || drawFrom || paused || locked || arrow) return;
  event.preventDefault();
  range.focus({ preventScroll: true });
  pointerAim(event);
  pointer = event.pointerId;
  range.setPointerCapture(pointer);
  startDraw('pointer');
};
range.onpointerup = (event) => {
  if (event.pointerId === pointer) {
    pointerAim(event);
    finishDraw('pointer');
  }
};
range.onpointercancel = range.onlostpointercapture = (event) => {
  if (event.pointerId === pointer) cancelDraw();
};
function aimAt(index, shoot = false) {
  if (locked || paused || phase !== 'play' || !world.targets[index]) return;
  usingPhone = false;
  chosen = index;
  const p = world.targetPoint(world.targets[index]);
  aims.x = p.x / innerWidth;
  aims.y = p.y / innerHeight;
  if (shoot && !arrow && !drawFrom) {
    startDraw('keyboard');
    drawAt -= 780;
    finishDraw('keyboard');
  }
}
document.addEventListener('keydown', (e) => {
  if (phase !== 'play' || dialog.open) return;
  if (e.code === 'Escape') {
    e.preventDefault();
    open('pause');
    return;
  }
  if (/^(BUTTON|INPUT|SELECT)$/.test(document.activeElement?.tagName)) return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) startDraw('keyboard');
  }
  if (e.code === 'KeyR') {
    usingPhone = false;
    chosen = -1;
    aims.x = aims.y = 0.5;
  }
  if (e.code.startsWith('Arrow')) {
    e.preventDefault();
    usingPhone = false;
    chosen = -1;
    const step = e.shiftKey ? 0.045 : 0.018;
    aims.x = clamp(
      aims.x + (e.code === 'ArrowLeft' ? -step : e.code === 'ArrowRight' ? step : 0),
      0.005,
      0.995,
    );
    aims.y = clamp(
      aims.y + (e.code === 'ArrowUp' ? -step : e.code === 'ArrowDown' ? step : 0),
      0.005,
      0.995,
    );
  }
  if (/^Digit[1-4]$/.test(e.code) && settings.keyboard) aimAt(Number(e.code.slice(-1)) - 1);
});
document.addEventListener('keyup', (e) => {
  if (e.code === 'Space' && drawFrom === 'keyboard') {
    e.preventDefault();
    finishDraw('keyboard');
  }
});
window.addEventListener('blur', () => {
  if (drawFrom !== 'phone') cancelDraw();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && phase === 'play' && !dialog.open) open('pause');
});
function loop(now) {
  const delta = Math.min(0.04, (now - (last || now)) / 1000);
  last = now;
  if (world) {
    if (!paused) elapsed += delta;
    if (phase === 'play') {
      if (!paused) {
        if (usingPhone) {
          const smooth = 1 - Math.exp(-delta * 16);
          aims.x += (phoneAim.x - aims.x) * smooth;
          aims.y += (phoneAim.y - aims.y) * smooth;
        }
        if (reaction) reaction.age += delta;
        world.moveTargets(elapsed);
        if (arrow) {
          const hit = world.step(arrow, delta, assist || chosen >= 0);
          if (hit) impact(hit);
        }
      }
      if (chosen >= 0 && world.targets[chosen] && !usingPhone && !arrow) {
        const p = world.targetPoint(world.targets[chosen]);
        aims.x = p.x / innerWidth;
        aims.y = p.y / innerHeight;
      }
    } else if (phase === 'results' && reaction) reaction.age += delta;
    const draw = drawFrom ? clamp((now - drawAt) / 850, 0, 1) : 0;
    $('draw-meter').value = draw;
    world.draw(now / 1000, delta, {
      playing: phase === 'play',
      aim: aims,
      draw,
      reaction,
      flight: arrow,
      cinematic: settings.cinematic,
      champion: phase === 'results' && selected === 4,
      walk: elapsed,
    });
    if (phase === 'play') {
      for (let i = 0; i < labels.length; i++) {
        const point = world.labelPoint(world.targets[i]);
        labels[i].style.left = point.x + 'px';
        labels[i].style.top = point.y + 'px';
        labels[i].hidden = !point.visible;
      }
      const reticle = $('reticle');
      reticle.hidden = paused || locked || Boolean(arrow);
      reticle.style.left = aims.x * 100 + '%';
      reticle.style.top = aims.y * 100 + '%';
    }
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Present pairing before the player can enter an unpaired game menu.
open('pair');
