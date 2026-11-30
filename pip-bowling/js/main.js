import { createFrame, recordRoll } from './frame.js?v=5';
import { closestSpot, releaseSpots } from './placement.js?v=5';
import { HostLink } from '../../pip-archery/js/link.js?bowling=phone-required';
import { mountTutorial, reviewSteps } from './tutorial.js?v=5';
import { drawClue, questions } from '../../pip-archery/js/levels.js?v=5';
import { Audio } from '../../pip-archery/js/audio.js?v=5';
import { courses, balls, bonusCourse } from './courses.js?v=5';
import { BowlingPhysics, CENTERS, PIN_Z } from './physics.js?v=5';
import { Venue } from './venue.js?v=5';
import { scoreboardURL } from './scoreboard-config.js?v=5';

const $ = (id) => document.getElementById(id);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const load = (name, fallback) => {
  try {
    return JSON.parse(localStorage.getItem('pip-bowling-' + name)) ?? fallback;
  } catch {
    return fallback;
  }
};
const save = (name, value) => {
  try {
    localStorage.setItem('pip-bowling-' + name, JSON.stringify(value));
  } catch {}
};
const config = {
  graphics: 'medium',
  music: 0.5,
  effects: 0.8,
  assist: true,
  cinematic: true,
  voice: false,
  timed: false,
  ...load('settings', {}),
};
const records = load('records', {});
let paint = clamp(Number(load('paint', 0)) || 0, 0, balls.length - 1);
const audio = new Audio(config);
const range = $('range'),
  dialog = $('dialog'),
  body = $('dialog-body');
let selected = 0,
  venue,
  physics,
  list = [],
  current = 0,
  modal = '',
  phase = 'menu',
  gesture = 0,
  aim = 0,
  goalAim = 0,
  phoneAim = 0,
  phonePose = 0,
  lastPhoneStage = null,
  lastPhoneFrame = null,
  phoneLane = null,
  shotLane = null,
  phoneSpot = null,
  shotSpot = null;
let pointer = null,
  source = null,
  chargedAt = 0,
  lastX = 0,
  desktopSpin = 0,
  usingPhone = false,
  wantsPhone = false,
  paused = false,
  lastFrame = 0,
  elapsed = 0,
  deadline = 0;
let labelElements = [],
  q,
  frame = createFrame(),
  bonus = false,
  bestTotal = 0,
  shotContact = false;
let stats,
  started,
  pauseAt,
  pauseTime = 0,
  lastResults;
const maxScore = () => Math.max(0, ...Object.values(records).map((record) => record.score || 0));
document.body.classList.toggle('embedded', window.top !== window.self);
document.addEventListener('pointerdown', () => audio.start(), { once: true });
document.addEventListener('keydown', () => audio.start(), { once: true });

const host = new HostLink(
  (state, message) => {
    const linked = state === 'connected';
    const caption = linked
      ? 'Phone paired'
      : state === 'reconnecting'
        ? 'Reconnecting…'
        : 'Connect phone';
    $('menu-phone').textContent = caption;
    $('game-phone').textContent = caption;
    $('input-status').textContent = linked ? 'Phone paired' : 'Phone required';
    if (modal === 'pair') pairing(message);
    if (linked) {
      wantsPhone = true;
      syncPhone(true);
    }
  },
  (action, payload) => {
    if (action === 'aim') {
      phoneAim = payload.x * 2 - 1;
      phonePose = payload.y * 2 - 1;
      phoneLane = payload.lane ?? null;
      phoneSpot = payload.spot ?? null;
      if (wantsPhone && source !== 'pointer' && source !== 'keys') {
        usingPhone = true;
        goalAim = phoneAim;
      }
    }
    if (action === 'recenter') {
      phoneAim = 0;
      if (usingPhone) goalAim = 0;
    }
    if (action === 'draw') {
      const accepted = phase === 'ready' && !paused && !modal && !source;
      if (accepted) {
        usingPhone = true;
        wantsPhone = true;
        goalAim = phoneAim;
        const lane = frame.lane ?? payload.lane;
        begin('phone', lane, lane === null ? null : (payload.spot ?? 2));
      }
      host.event('bowling-draw', { draw: payload.draw, accepted, stage: phoneStage() });
    }
    if (action === 'release') {
      const { draw, shot } = payload;
      const accepted = source === 'phone' && shot && !paused && !modal && phase === 'ready';
      if (accepted) {
        goalAim = phoneAim;
        roll('phone', shot);
      } else if (source === 'phone') {
        cancel();
      }
      host.event('bowling-release', { draw, accepted: Boolean(accepted), stage: phoneStage() });
    }
    if (action === 'cancel' && source === 'phone') cancel();
    if (action === 'disconnect' || action === 'lost') {
      if (action === 'disconnect') wantsPhone = false;
      usingPhone = false;
      cancel();
      if (!['menu', 'results', 'celebrate'].includes(phase)) open('pair');
    }
  },
  new URL('../controller.html?v=5', import.meta.url),
  true,
);
addEventListener('pagehide', () => host.reset(false));

function phoneStage() {
  if (phase === 'menu') return 'menu';
  if (phase === 'results' || phase === 'celebrate') return 'finished';
  if (paused || modal) return 'paused';
  if (phase === 'rolling') return 'rolling';
  if (phase !== 'ready') return 'settling';
  return source && source !== 'phone' ? 'busy' : 'ready';
}

function syncPhone(force = false) {
  if (host.state !== 'connected') return;
  const stage = phoneStage();
  const roll = Math.min(2, frame.rolls + (frame.complete ? 0 : 1));
  const lane = roll === 2 ? frame.lane : null;
  const key = current + ':' + roll + ':' + lane;
  if (force || key !== lastPhoneFrame) {
    lastPhoneFrame = key;
    host.event('bowling-frame', { roll, lane });
  }
  if (force || stage !== lastPhoneStage) {
    lastPhoneStage = stage;
    host.event('bowling-state', stage);
  }
}

function renderVenues() {
  $('venues').replaceChildren(
    ...courses.map((course, i) => {
      const button = document.createElement('button');
      button.className = 'venue';
      button.setAttribute('aria-pressed', String(i === selected));
      const thumbnail = new URL('../assets/venue-' + (i + 1) + '.webp', import.meta.url);
      button.style.setProperty('--thumb', 'url("' + thumbnail.href + '")');
      const title = document.createElement('b'),
        sub = document.createElement('small');
      title.textContent = course.name;
      const record = records[i];
      sub.textContent = record
        ? course.difficulty + ' · ' + record.score + ' pts · ' + '★'.repeat(record.stars)
        : course.difficulty + ' · ' + course.theme.toLowerCase();
      button.append(title, sub);
      button.onclick = () => {
        selected = i;
        renderVenues();
        $('venues').children[i].focus();
      };
      return button;
    }),
  );
  $('venue-badge').textContent = courses[selected].theme.toLowerCase();
}
renderVenues();
$('play').onclick = start;

const headings = {
  help: 'How to play',
  collection: 'Ball collection',
  settings: 'Settings',
  pair: 'Connect your phone',
  leaderboard: 'Local leaderboard',
  pause: 'Paused',
  results: 'Venue results',
};
document
  .querySelectorAll('[data-open]')
  .forEach((button) => (button.onclick = () => open(button.dataset.open)));
$('close-dialog').onclick = close;
dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  close();
});
function pause(value) {
  if (!['menu', 'results', 'celebrate'].includes(phase) && value !== paused) {
    if (value) {
      pauseAt = performance.now();
      cancel();
      host.event('pause');
    } else {
      pauseTime += performance.now() - pauseAt;
      range.focus({ preventScroll: true });
    }
    paused = value;
  }
}
function close() {
  if ((!['menu', 'results', 'celebrate'].includes(phase) || (phase === 'menu' && modal === 'pair')) && host.state !== 'connected') {
    open('pair');
    return;
  }
  if (dialog.open) dialog.close();
  const previous = modal;
  modal = '';
  if (previous === 'results') {
    menu();
    return;
  }
  pause(false);
  syncPhone();
}
function open(name, message) {
  $('close-dialog').hidden = false;
  modal = name;
  $('dialog-title').textContent =
    name === 'results' && selected === 4 ? 'Championship results' : headings[name];
  if (name === 'pair') {
    pairing(message);
    if (host.state === 'idle') host.start();
  }
  if (name === 'help') {
    body.innerHTML =
      '<div id="help-tutorial"></div><p>Connect your phone before starting a venue.</p><p>Study the clue above the lanes. Bowl into the lane labelled with the preposition that fits. The next question appears automatically.</p><ol><li><b>Mouse or touch:</b> Move left or right to aim. Hold to build power, then release to bowl.</li><li><b>Keyboard:</b> Aim with A/D or the arrow keys. Hold and release Space. R centres aim and Escape pauses.</li><li><b>Phone:</b> Pair the phone and choose a lane with its arrows. Tap Enable motion, wait for Motion release ready, then hold BOWL and swing. Use touch is available without sensors.</li></ol><p>Choose a release spot before holding BOWL. Each question allows two rolls on the same rack unless you strike. A strike in the correct lane earns 50 bonus points, and a spare earns 25.</p>';
  }
  if (name === 'help') reviewSteps(mountTutorial($('help-tutorial')));
  if (name === 'pause') {
    body.innerHTML =
      '<p>Resume at the same question or return to choose another venue.</p><div class="dialog-actions"><button id="resume" class="primary">Resume game</button><button class="quiet" id="restart">Restart venue</button><button class="quiet" id="quit">Main menu</button></div>';
    $('resume').onclick = close;
    $('restart').onclick = start;
    $('quit').onclick = menu;
  }
  if (name === 'settings') settings();
  if (name === 'collection') collection();
  if (name === 'leaderboard') leaderboard();
  if (name === 'results') results();
  pause(true);
  if (!dialog.open) dialog.showModal();
  syncPhone();
}
function pairing(message) {
  const entryBlocked = phase === 'menu' && host.state !== 'connected';
  $('close-dialog').hidden = entryBlocked;
  body.replaceChildren();
  const p = document.createElement('p');
  p.setAttribute('role', 'status');
  p.textContent =
    message ||
    ({
      connected: 'Phone paired. Calibrate motion or use touch on your phone.',
      starting: 'Contacting the pairing service…',
      reconnecting: 'Phone disconnected. Waiting for it to reconnect…',
      ready: 'Scan on your phone. Enable motion and calibrate, or use touch aiming.',
      error: 'Pairing service unavailable. Generate a new code.',
    }[host.state] ??
      'Preparing a session…');
  if (host.state !== 'connected') {
    const prompt = document.createElement('p');
    prompt.textContent = 'Please connect your phone.';
    body.append(prompt);
  }
  body.append(p);
  if (host.url && host.state !== 'connected') {
    if (globalThis.qrcode) {
      const qr = globalThis.qrcode(0, 'M');
      qr.addData(host.url.href);
      qr.make();
      const box = document.createElement('div');
      box.className = 'qr';
      const img = document.createElement('img');
      img.src = qr.createDataURL(5, 9);
      img.alt = 'Scan to open the Bowling controller on your phone';
      box.append(img);
      body.append(box);
    }
    const link = document.createElement('a');
    link.href = host.url.href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Open standalone controller';
    body.append(link);
    const code = document.createElement('p');
    code.className = 'code';
    code.textContent =
      'Manual code ' + host.url.searchParams.get('room') + '.' + host.url.searchParams.get('key');
    body.append(code);
  }
  const buttons = document.createElement('div');
  buttons.className = 'dialog-actions';
  if (host.state === 'connected') {
    buttons.append(
      button(phase === 'menu' ? 'Start selected venue' : 'Resume bowling', 'primary', () => {
        wantsPhone = usingPhone = true;
        if (phase === 'menu') start();
        else close();
      }),
    );
  } else if (!['menu', 'results', 'celebrate'].includes(phase)) {
    buttons.append(button('Main menu', 'quiet', menu));
  }
  if (['idle', 'connected', 'error', 'reconnecting'].includes(host.state)) {
    const linked = host.state === 'connected';
    buttons.append(
      button(linked ? 'Disconnect phone' : 'Generate new code', 'quiet', () => {
        host.reset();
        if (!linked) host.start();
      }),
    );
  }
  if (entryBlocked) {
    const exit = document.createElement('a');
    exit.href = new URL('../../#page7', import.meta.url).href;
    exit.target = window.parent === window ? '_self' : '_parent';
    exit.textContent = 'Return to PIP';
    buttons.append(exit);
  }
  body.append(buttons);
}
function button(text, kind, action) {
  const b = document.createElement('button');
  b.textContent = text;
  b.className = kind;
  b.onclick = action;
  return b;
}
function settings() {
  body.innerHTML =
    '<div class="settings"><label>Graphics <select id="graphics"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label><label>Music <input id="music" type="range" min="0" max="1" step=".05"></label><label>Sound effects <input id="effects" type="range" min="0" max="1" step=".05"></label><label>Lane aiming guide <input id="assist" type="checkbox"></label><label>Follow the ball <input id="cinematic" type="checkbox"></label><label>Read Pip’s feedback aloud <input id="voice" type="checkbox"></label><label>Timed championship bonus <input id="timed" type="checkbox"></label><button id="fullscreen" class="quiet">Toggle fullscreen</button></div>';
  for (const key of Object.keys(config)) {
    const input = $(key);
    if (input.type === 'checkbox') input.checked = config[key];
    else input.value = config[key];
    input.oninput = () => {
      config[key] =
        input.type === 'checkbox'
          ? input.checked
          : input.type === 'range'
            ? Number(input.value)
            : input.value;
      save('settings', config);
      if (key === 'graphics') venue?.quality(config.graphics);
    };
  }
  $('fullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      $('fullscreen').textContent = 'Fullscreen unavailable here. Open the full game tab.';
    }
  };
}
function collection() {
  body.replaceChildren();
  const p = document.createElement('p');
  p.textContent = 'Set a new best venue score to unlock bowling balls.';
  body.append(p);
  const gallery = document.createElement('div');
  gallery.className = 'collection';
  const best = maxScore();
  balls.forEach((ball, i) => {
    const card = button('', 'ball-card', () => {
      paint = i;
      save('paint', i);
      collection();
    });
    card.disabled = best < ball.score;
    card.setAttribute('aria-pressed', String(i === paint));
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.setProperty('--paint', ball.color);
    const info = document.createElement('span'),
      name = document.createElement('b'),
      caption = document.createElement('small');
    name.textContent = ball.name;
    caption.textContent = card.disabled
      ? 'Unlock at ' + ball.score + ' pts'
      : i === paint
        ? 'Equipped'
        : 'Unlocked';
    info.append(name, caption);
    card.append(swatch, info);
    gallery.append(card);
  });
  body.append(gallery);
}
function leaderboard() {
  body.replaceChildren();
  const p = document.createElement('p');
  p.textContent = 'Best scores on this browser.';
  body.append(p);
  const list = document.createElement('ol');
  Object.entries(records)
    .sort(([, a], [, b]) => b.score - a.score)
    .forEach(([index, record]) => {
      if (!courses[index]) return;
      const item = document.createElement('li');
      item.textContent = courses[index].name + ' · ' + record.score + ' points';
      list.append(item);
    });
  if (!list.children.length) {
    p.textContent = 'Finish a venue to record your first score.';
    return;
  }
  body.append(list);
}

function menu() {
  cancel();
  phase = 'menu';
  paused = false;
  modal = '';
  if (dialog.open) dialog.close();
  document.body.classList.remove('playing');
  $('menu').hidden = false;
  $('game').hidden = true;
  document.querySelector('.in-game-tools').hidden = true;
  renderVenues();
}
function start() {
  if (host.state !== 'connected') {
    open('pair');
    return;
  }
  cancel();
  if (dialog.open) dialog.close();
  modal = '';
  document.body.classList.add('playing');
  $('menu').hidden = true;
  $('game').hidden = false;
  document.querySelector('.in-game-tools').hidden = false;
  if (!venue) venue = new Venue($('court'));
  venue.resize();
  venue.quality(config.graphics);
  venue.load(courses[selected], selected);
  phase = 'ready';
  paused = false;
  pauseTime = 0;
  elapsed = 0;
  started = performance.now();
  current = 0;
  bonus = false;
  bestTotal = maxScore();
  aim = goalAim = phoneAim = 0;
  gesture = 0;
  desktopSpin = 0;
  wantsPhone = host.state === 'connected';
  usingPhone = wantsPhone;
  stats = {
    score: 0,
    streak: 0,
    bestStreak: 0,
    correct: 0,
    wrong: 0,
    misses: 0,
    unanswered: 0,
    pins: 0,
    strikes: 0,
    spares: 0,
    rolls: 0,
    bonus: false,
    seconds: 0,
  };
  list = questions(courses[selected]);
  nextFrame();
  range.focus({ preventScroll: true });
  syncPhone();
}
function nextFrame() {
  if (!bonus && current === list.length) {
    if (selected === 4 && stats.correct >= 3) {
      bonus = true;
      stats.bonus = true;
      list.push(questions(bonusCourse)[0]);
    } else {
      finish();
      return;
    }
  } else if (current === list.length) {
    finish();
    return;
  }
  q = list[current];
  phase = 'ready';
  frame = createFrame();
  $('roll-number').textContent = 'Roll 1 of 2';
  $('knockdown-effect').hidden = true;
  gesture = 0;
  $('feedback').hidden = true;
  $('progress').textContent = bonus
    ? '100-pin bonus · 25 pins per lane'
    : courses[selected].name + ' · ' + (current + 1) + ' / 4';
  $('question').textContent = q.prompt;
  drawClue($('clue'), q.word);
  $('clue').setAttribute(
    'aria-label',
    'Illustrated clue. An apple is shown relative to ' + q.prompt.split('___ ')[1],
  );
  physics = new BowlingPhysics(courses[selected], bonus);
  venue.reset(physics);
  labelElements = q.options.map((option, index) => {
    const label = document.createElement('span');
    label.className = 'lane-word';
    const number = document.createElement('span');
    number.className = 'lane-number';
    number.textContent = String(index + 1);
    label.append(number, document.createTextNode(option));
    return label;
  });
  $('lane-labels').replaceChildren(...labelElements);
  hud();
}
function hud() {
  $('score').textContent = stats.score;
  $('streak').textContent = stats.streak;
  $('pins').textContent = stats.pins;
  const answers = stats.correct + stats.wrong;
  $('accuracy').textContent = answers ? Math.round((stats.correct / answers) * 100) + '%' : '—';
}
function begin(which, lane = null, spot = null) {
  if (host.state !== 'connected' || paused || phase !== 'ready' || source) return;
  source = which;
  shotLane = lane;
  shotSpot = spot;
  chargedAt = performance.now();
  desktopSpin = 0;
  $('feedback').hidden = true;
  audio.cue('draw');
}
function cancel() {
  source = null;
  shotLane = null;
  shotSpot = null;
  pointer = null;
  gesture = 0;
  $('power').value = 0;
}
function roll(which, shot) {
  if (host.state !== 'connected' || source !== which) return;
  const power = shot?.power ?? clamp((performance.now() - chargedAt) / 930, 0.14, 1),
    spin = shot?.spin ?? desktopSpin;
  const locked = shotLane;
  const release = shotSpot ?? 2;
  cancel();
  if (paused || phase !== 'ready') return;
  const direction = which === 'phone' ? phoneAim : goalAim;
  phase = 'rolling';
  stats.rolls++;
  shotContact = false;
  physics.roll(direction, power, spin, config.assist, locked, release);
  gesture = 1;
  audio.cue('release');
  audio.tone(66, 0.85, config.effects * 0.05, 'triangle', 0, 38);
}
function say(title, detail) {
  const panel = $('feedback');
  panel.replaceChildren();
  const headline = document.createElement('b'),
    copy = document.createElement('p');
  headline.textContent = title;
  copy.textContent = detail;
  panel.append(headline, copy);
  panel.hidden = false;
  audio.say(title + '. ' + detail);
}
function animateClear(strike, points) {
  const panel = $('knockdown-effect');
  panel.className = 'knockdown-effect ' + (strike ? 'strike-effect' : 'spare-effect');
  $('knockdown-title').textContent = strike ? 'STRIKE!' : 'SPARE!';
  $('knockdown-points').textContent = points ? '+' + points + ' bonus points' : 'All pins cleared';
  panel.hidden = false;
}
function feedback(result) {
  const { lane, laneFallen, laneAdded, added } = result;
  const pinsPerLane = bonus ? 25 : 10;
  const outcome = recordRoll(frame, result, physics.lockedLane, pinsPerLane);
  const { rollNumber, grade, strike, spare, complete } = outcome;
  const correct = lane >= 0 && q.options[lane] === q.word;
  stats.pins += added;
  gesture = 0;

  if (grade) {
    if (correct) {
      stats.correct++;
      stats.streak++;
      stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
      stats.score += 100 + Math.max(0, stats.streak - 1) * 10;
    } else {
      stats.wrong++;
      stats.streak = 0;
    }
  }
  if (complete && !frame.graded) {
    stats.unanswered++;
    stats.streak = 0;
  }

  let points = 0;
  if (correct) {
    stats.score += laneAdded * 5;
    if (strike) {
      stats.strikes++;
      points = 50;
    } else if (spare) {
      stats.spares++;
      points = 25;
    }
    stats.score += points;
  }

  let title, detail;
  if (lane < 0) {
    stats.misses++;
    title = physics.lockedLane === null ? 'Gutter ball' : 'Pins not reached';
    detail = complete
      ? 'The answer is “' + q.word + '”. ' + q.explanation
      : 'Choose a release spot for roll 2.';
    audio.cue('miss');
    host.event('impact', 'miss');
  } else {
    labelElements[lane].classList.add(correct ? 'correct' : 'wrong');
    title = strike
      ? correct
        ? 'Grammar strike!'
        : 'Strike!'
      : spare
        ? correct
          ? 'Grammar spare!'
          : 'Spare!'
        : correct
          ? 'Correct lane!'
          : 'Question complete';
    const pinSummary = laneFallen + ' of ' + pinsPerLane + ' pins down.';
    detail =
      rollNumber === 1 && !complete
        ? pinSummary + ' Choose a release spot for roll 2.'
        : correct
          ? q.explanation
          : 'The answer is “' + q.word + '”. ' + q.explanation;

    if (strike || spare) {
      animateClear(strike, points);
      audio.cue(strike ? 'victory' : 'correct');
      if (spare) audio.tone(659, 0.25, config.effects * 0.11, 'sine', 0.2, 880);
      host.event('impact', strike ? 'strike' : 'spare');
    } else {
      audio.cue(correct ? 'correct' : 'wrong');
      host.event('impact', 'hit');
    }
  }
  if (!complete && lane >= 0 && !correct) title = 'Roll 1 complete';
  hud();
  say(title, detail);
  phase = complete ? 'advance' : 'feedback';
  deadline = elapsed + (strike || spare ? 3.25 : complete ? 3 : 1.75);
}
function finish() {
  stats.seconds = Math.max(0, Math.round((performance.now() - started - pauseTime) / 1000));
  if (selected === 4 && config.timed && stats.seconds <= 95 && stats.correct >= 3) stats.score += 50;
  stats.stars = stats.correct >= 4 ? 3 : stats.correct >= 2 ? 2 : 1;
  if (!records[selected] || records[selected].score < stats.score) {
    records[selected] = { score: stats.score, stars: stats.stars };
    save('records', records);
  }
  lastResults = {
    ...stats,
    venue: courses[selected].name,
    newPaint:
      maxScore() > bestTotal
        ? balls.filter((b) => b.score > bestTotal && b.score <= maxScore()).map((b) => b.name)
        : [],
  };
  if (scoreboardURL && scoreboardURL.startsWith('https://script.google.com/')) {
    fetch(scoreboardURL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(lastResults),
      mode: 'no-cors',
      keepalive: true,
    }).catch(() => {});
  }
  if (window.parent !== window) {
    window.parent.postMessage(
      { type: 'pip-score', game: 'bowling', score: stats.correct, max: stats.bonus ? 5 : 4 },
      location.origin,
    );
  }
  $('feedback').hidden = true;
  phase = selected === 4 ? 'celebrate' : 'results';
  deadline = elapsed + 1.55;
  audio.cue('victory');
  if (phase === 'results') open('results');
}
function results() {
  body.replaceChildren();
  const award = document.createElement('p');
  award.textContent =
    lastResults.venue + ' · ' + '★'.repeat(lastResults.stars) + '☆'.repeat(3 - lastResults.stars);
  body.append(award);
  if (lastResults.newPaint.length) {
    const p = document.createElement('p');
    p.textContent = 'Unlocked ' + lastResults.newPaint.join(', ') + '.';
    body.append(p);
  }
  const grid = document.createElement('div');
  grid.className = 'stats';
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
  const values = [
    ['Score', stats.score],
    ['Grammar accuracy', pct(stats.correct, stats.correct + stats.wrong)],
    ['Correct answers', stats.correct],
    ['Incorrect answers', stats.wrong],
    ['Physical misses', stats.misses],
    ['Unanswered questions', stats.unanswered],
    ['Pins knocked down', stats.pins],
    ['Grammar strikes', stats.strikes],
    ['Grammar spares', stats.spares],
    ['Best streak', stats.bestStreak],
    ['Time', stats.seconds + ' sec'],
  ];
  for (const [label, value] of values) {
    const tile = document.createElement('div');
    tile.className = 'stat';
    const heading = document.createElement('b'),
      text = document.createElement('span');
    heading.textContent = value;
    text.textContent = label;
    tile.append(heading, text);
    grid.append(tile);
  }
  body.append(grid);
  const options = document.createElement('div');
  options.className = 'dialog-actions';
  if (selected < 4)
    options.append(
      button('Next venue →', 'primary', () => {
        selected++;
        start();
      }),
    );
  options.append(button('Play again', 'quiet', start), button('Main menu', 'quiet', menu));
  body.append(options);
}
function desktopPlacement() {
  const x = goalAim * (config.assist ? 6.52 : 7.18);
  const lane =
    frame.lane ??
    [0, 1, 2, 3].find(
      (index) => Math.abs(x - physics.laneCenter(index, PIN_Z)) <= physics.course.laneWidth,
    );
  const spot =
    lane === undefined
      ? null
      : closestSpot(physics.course.laneWidth, x - physics.laneCenter(lane, PIN_Z));
  return { lane: lane ?? null, spot };
}

function localAim(clientX) {
  wantsPhone = false;
  usingPhone = false;
  // Map the pointer across the visible pin deck. The projected guide updates as the camera moves.
  const reach = config.assist ? 6.52 : 7.18;
  const [left] = venue.project(-reach, 0.35, PIN_Z);
  const [right] = venue.project(reach, 0.35, PIN_Z);
  goalAim = clamp(((clientX - left) / Math.max(1, right - left)) * 2 - 1, -1, 1);
  if (source === 'pointer') desktopSpin = clamp((clientX - lastX) / 90, -0.75, 0.75);
  lastX = clientX;
}
range.onpointermove = (e) => {
  if (
    phase === 'ready' &&
    !paused &&
    source !== 'phone' &&
    (pointer === null || pointer === e.pointerId)
  )
    localAim(e.clientX);
};
range.onpointerdown = (e) => {
  if (e.button !== 0 || phase !== 'ready' || paused || source) return;
  e.preventDefault();
  range.focus({ preventScroll: true });
  localAim(e.clientX);
  pointer = e.pointerId;
  range.setPointerCapture(pointer);
  const { lane, spot } = desktopPlacement();
  begin('pointer', lane, spot);
};
range.onpointerup = (e) => {
  if (e.pointerId === pointer) {
    localAim(e.clientX);
    roll('pointer');
  }
};
range.onpointercancel = range.onlostpointercapture = (e) => {
  if (e.pointerId === pointer) cancel();
};
document.addEventListener('keydown', (e) => {
  if (phase === 'menu' || phase === 'results' || dialog.open) return;
  if (e.code === 'Escape') {
    e.preventDefault();
    open('pause');
    return;
  }
  if (/^(BUTTON|INPUT|SELECT)$/.test(document.activeElement?.tagName)) return;
  const side = ['ArrowLeft', 'KeyA'].includes(e.code)
    ? -1
    : ['ArrowRight', 'KeyD'].includes(e.code)
      ? 1
      : 0;
  if (side && source !== 'phone') {
    e.preventDefault();
    usingPhone = false;
    wantsPhone = false;
    goalAim = clamp(goalAim + side * (e.shiftKey ? 0.14 : 0.058), -1, 1);
  }
  if (e.code === 'KeyR') {
    wantsPhone = false;
    usingPhone = false;
    goalAim = 0;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) {
      wantsPhone = false;
      usingPhone = false;
      const { lane, spot } = desktopPlacement();
      begin('keys', lane, spot);
    }
  }
});
document.addEventListener('keyup', (e) => {
  if (e.code === 'Space' && source === 'keys') {
    e.preventDefault();
    roll('keys');
  }
});
window.addEventListener('blur', () => {
  if (source !== 'phone') cancel();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && source !== 'phone') cancel();
});

function loop(now) {
  const delta = Math.min(0.25, (now - (lastFrame || now)) / 1000);
  lastFrame = now;
  syncPhone();
  if (venue && physics && phase !== 'menu') {
    if (!paused) {
      elapsed += delta;
      aim += (goalAim - aim) * (1 - Math.exp(-delta * 16));
      if (phase === 'rolling') {
        const result = physics.tick(delta, elapsed);
        if (physics.contact !== null && !shotContact) {
          shotContact = true;
          [160, 235, 294].forEach((note, i) =>
            audio.tone(note, 0.14, config.effects * 0.13, 'triangle', i * 0.043, note * 0.59),
          );
        }
        if (result) feedback(result);
      } else if (phase === 'ready') physics.moveObstacles(elapsed);
      if (phase === 'feedback' && elapsed >= deadline) {
        physics.sweepPins();
        $('roll-number').textContent = 'Roll 2 of 2';
        phase = 'ready';
        $('feedback').hidden = true;
        labelElements.forEach((label) => label.classList.remove('correct', 'wrong'));
      }
      if (phase === 'advance' && elapsed >= deadline) {
        current++;
        nextFrame();
      }
      if (phase === 'celebrate' && elapsed >= deadline) {
        phase = 'results';
        open('results');
      }
    }
    const power =
      source === 'phone' ? Math.max(0, phonePose) : source ? clamp((now - chargedAt) / 930, 0, 1) : 0;
    if (source === 'phone') gesture = phonePose;
    else if (source) gesture = -power * 0.82;
    else gesture *= Math.exp(-delta * 5);
    $('power').value = power;
    $('gesture-status').textContent =
      phase === 'rolling'
        ? 'Ball rolling'
        : phase === 'ready'
          ? source === 'phone'
            ? phonePose > 0
              ? 'Forward swing'
              : phonePose < -0.1
                ? 'Backswing'
                : 'Hold and swing'
            : source
              ? 'Building power'
              : 'Aim and hold to bowl'
          : 'Pins settling';
    const placement =
      phase === 'rolling'
        ? { lane: physics.lockedLane, spot: physics.releaseSpot }
        : source
          ? { lane: shotLane, spot: shotSpot }
          : usingPhone
            ? { lane: frame.lane ?? phoneLane, spot: phoneSpot }
            : desktopPlacement();
    const { lane, spot } = placement;
    $('release-label').textContent =
      phase === 'ready' && lane !== null
        ? spot === null
          ? 'Choose a release spot'
          : 'Release: ' + releaseSpots[spot]
        : '';
    venue.draw(delta, elapsed, physics, {
      lane,
      spot,
      aim,
      power,
      phase,
      gesture,
      spin: desktopSpin,
      assist: config.assist,
      cinematic: config.cinematic,
      paint: balls[paint].color,
    });
    for (let i = 0; i < labelElements.length; i++) {
      const stagger = venue.camera.aspect < 0.84 && i % 2 ? 1.04 : 0;
      const [x, y, z] = venue.project(physics.laneCenter(i, PIN_Z), 2.81 + stagger, -26.8);
      const label = labelElements[i];
      label.classList.toggle('selected', i === lane);
      label.style.left = x + 'px';
      label.style.top = y + 'px';
      label.hidden = z > 1;
    }
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Present pairing before the player can enter an unpaired game menu.
open('pair');
