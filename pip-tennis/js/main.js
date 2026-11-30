import { questions, shuffle, drawClue } from '../../pip-archery/js/levels.js?v=5';
import { Audio } from '../../pip-archery/js/audio.js';
import { HostLink } from '../../pip-archery/js/link.js?tennis=2';
import { balls, courts, modes, rackets, trails } from './courts.js?v=2';
import { Rally, WIDTH, clamp } from './rally.js?v=3';
import { CourtView } from './scene.js';
import { submitScore } from './scoreboard.js';

const byId = (id) => document.getElementById(id);
const make = (tag, line, cls) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (line !== undefined) el.textContent = line;
  return el;
};
const storage = 'pip-tennis-v1';
function read(key, defaults) {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(storage + key)) };
  } catch {
    return { ...defaults };
  }
}
function save(key, value) {
  try {
    localStorage.setItem(storage + key, JSON.stringify(value));
  } catch {}
}
const settings = read('-settings', {
  speed: 0.95,
  music: 0.15,
  effects: 0.65,
  quality: 'high',
  assist: true,
  voice: false,
  cinematic: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  mode: 0,
  racket: 0,
  ball: 0,
  trail: 0,
});
const records = read('-records', {});
const audio = new Audio(settings);
const ui = { aim: 0, smash: 0, cinematic: settings.cinematic };
const equipment = [
  ['racket', rackets],
  ['ball', balls],
  ['trail', trails],
];
function applyEquipment() {
  for (const [category, items] of equipment) ui[category] = (items[settings[category]] || items[0])[1];
}
applyEquipment();
const stroke = byId('stroke');
const timing = byId('timing');
const zones = byId('zones');
let view,
  rally,
  deck,
  stats,
  current,
  courtIndex,
  modeIndex,
  dialog,
  result,
  endAt,
  openedAt = 0;
let labels = [],
  frame = 0,
  last = 0,
  feedbackUntil = 0,
  mark = null,
  stateSent = '';
const host = new HostLink(
  pairState,
  pairedInput,
  new URL('../controller.html?v=3', import.meta.url),
  false,
  true,
);

document.body.classList.toggle('embedded', window.parent !== window);
function open(id) {
  if (dialog?.open) dialog.close();
  if (rally?.pending?.gesture !== undefined) rally.pending = null;
  dialog = byId(id);
  if (id === 'pair') {
    host.start();
    pairState(host.state);
  }
  if (id === 'locker') listRackets();
  if (id === 'records') listRecords();
  dialog.showModal();
  sendState();
}
document
  .querySelectorAll('[data-dialog]')
  .forEach((b) => b.addEventListener('click', () => open(b.dataset.dialog)));
document.querySelectorAll('dialog').forEach((d) =>
  d.addEventListener('close', () => {
    if (dialog !== d) return;
    dialog = null;
    sendState();
  }),
);
document.querySelectorAll('.home').forEach((b) => b.addEventListener('click', home));
const modeSelect = byId('mode');
modes.forEach(({ name }, i) => modeSelect.add(new Option(name, i)));
modeSelect.value = settings.mode;
modeSelect.onchange = () => {
  settings.mode = Number(modeSelect.value);
  save('-settings', settings);
  sendState();
};
byId('quick-play').onclick = () => play(0);
byId('replay').onclick = () => play(courtIndex);
byId('read').onclick = () => {
  const previous = settings.voice;
  settings.voice = true;
  if (current) audio.say(current.prompt.replace('___', 'blank'));
  settings.voice = previous;
};
for (const key of ['speed', 'music', 'effects', 'quality', 'assist', 'voice', 'cinematic']) {
  const field = byId(key);
  if (field.type === 'checkbox') field.checked = settings[key];
  else field.value = settings[key];
  field.oninput = () => {
    settings[key] =
      field.type === 'checkbox'
        ? field.checked
        : field.type === 'range'
          ? Number(field.value)
          : field.value;
    if (key === 'quality') view?.quality(settings.quality);
    if (key === 'cinematic') ui.cinematic = settings.cinematic;
    byId('speed-value').textContent = Math.round(settings.speed * 100) + '%';
    save('-settings', settings);
  };
}
byId('speed-value').textContent = Math.round(settings.speed * 100) + '%';

function scoreFor(index) {
  return modes
    .map((_, m) => records[index + '-' + m])
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)[0];
}
function bestScore() {
  return Math.max(0, ...Object.values(records).map((a) => a.score || 0));
}
function showCards() {
  byId('cards').replaceChildren(
    ...courts.map((court, i) => {
      const card = make('button', undefined, 'card');
      const art = make('img');
      art.src = 'assets/court-' + (i + 1) + '.webp';
      art.alt = '';
      art.width = 410;
      art.height = 268;
      const info = make('span'),
        record = scoreFor(i);
      info.append(make('b', court.name), make('small', court.difficulty + ' · ' + court.rival));
      if (record) info.append(make('em', '★'.repeat(record.stars) + ' · ' + record.score + ' pts'));
      card.append(art, info);
      card.onclick = () => play(i);
      return card;
    }),
  );
}
function listRackets() {
  const best = bestScore();
  byId('rackets').replaceChildren(
    ...equipment.flatMap(([category, items]) =>
      items.map(([name, color, needed], i) => {
        const button = make('button', undefined, 'racket');
        const label = make('span'),
          swatch = make('i', undefined, 'swatch');
        swatch.style.background = color;
        label.append(swatch, name);
        button.append(
          label,
          make(
            'small',
            best < needed
              ? needed + ' points to unlock'
              : settings[category] === i
                ? 'Equipped'
                : 'Equip',
          ),
        );
        button.disabled = best < needed;
        button.setAttribute('aria-pressed', settings[category] === i);
        button.onclick = () => {
          settings[category] = i;
          applyEquipment();
          save('-settings', settings);
          listRackets();
        };
        return button;
      }),
    ),
  );
}
function listRecords() {
  const rankings = Object.entries(records).sort((a, b) => b[1].score - a[1].score);
  byId('record-list').replaceChildren(
    ...rankings.map(([key, r]) => {
      const [c, m] = key.split('-');
      const row = make('div', undefined, 'record');
      row.append(
        make('b', courts[c].name + ' · ' + modes[m].name),
        make('span', r.score + ' pts · ' + r.accuracy + '%'),
      );
      return row;
    }),
  );
  if (!rankings.length)
    byId('record-list').append(make('p', 'Complete a match to save your first record on this device.'));
}
showCards();

function home() {
  dialog?.close();
  dialog = null;
  rally = null;
  cancelAnimationFrame(frame);
  frame = 0;
  byId('game').hidden = true;
  byId('menu').hidden = false;
  showCards();
  sendState();
}
function play(i) {
  audio.start();
  dialog?.close();
  dialog = null;
  cancelAnimationFrame(frame);
  courtIndex = i;
  modeIndex = settings.mode;
  const court = courts[i];
  deck = questions(court);
  if (modeIndex === 2) {
    const mixed = [...new Set([...court.words, ...(courts[i - 1] || courts[1]).words])];
    deck = questions({ words: shuffle(mixed).slice(0, 6) });
    for (const question of deck)
      question.options = shuffle([
        question.word,
        ...shuffle(mixed.filter((a) => a !== question.word)).slice(0, court.zones - 1),
      ]);
  } else if (court.zones === 3) {
    for (const question of deck)
      question.options = shuffle([
        question.word,
        ...shuffle(question.options.filter((a) => a !== question.word)).slice(0, 2),
      ]);
  }
  stats = {
    answered: 0,
    correct: 0,
    incorrect: 0,
    misses: 0,
    net: 0,
    out: 0,
    missedSwings: 0,
    returns: 0,
    longest: 0,
    score: 0,
    streak: 0,
    bestStreak: 0,
    smashes: 0,
    perfect: 0,
    words: [],
    rally: 0,
    lastPower: 0,
  };
  openedAt = performance.now();
  endAt = null;
  result = null;
  mark = null;
  feedbackUntil = 0;
  Object.assign(ui, { aim: 0, hit: null, ai: null, smash: 0, victory: false });
  byId('menu').hidden = true;
  byId('game').hidden = false;
  byId('venue').textContent = court.name;
  byId('feedback').replaceChildren();
  byId('feedback').className = 'feedback';
  byId('impact').classList.remove('flash');
  view ??= new CourtView(byId('court'));
  view.quality(settings.quality);
  view.load(court, i);
  rally = new Rally(court, modes[modeIndex], settings, onRally);
  showQuestion();
  last = performance.now();
  frame = requestAnimationFrame(tick);
}
function updateHud() {
  byId('progress').textContent = 'Clue ' + (deck.indexOf(current) + 1) + '/' + deck.length;
  byId('points').textContent = stats.score + ' pts' + (stats.streak > 1 ? ' · ×' + stats.streak : '');
  byId('rally-state').textContent =
    'Rally ' + stats.rally + ' · Power ' + Math.round(stats.lastPower * 100) + '%';
}
function showQuestion() {
  current = deck[stats.answered];
  updateHud();
  byId('prompt').textContent = current.prompt;
  drawClue(byId('clue'), current.word);
  labels = current.options.map((word) => make('b', word, 'zone'));
  zones.replaceChildren(...labels);
  audio.say(current.prompt.replace('___', 'blank'));
}
function feedback(title, desc, kind) {
  const box = byId('feedback');
  box.className = 'feedback ' + kind;
  box.replaceChildren(make('strong', title), make('span', desc));
  feedbackUntil = rally.time + (modeIndex === 0 ? 2.3 : 1.65);
}
function onRally(type, data) {
  if (endAt !== null) return;
  switch (type) {
    case 'ai':
      ui.ai = { type: data.type, at: rally.time };
      audio.cue('release');
      break;
    case 'timing':
      feedback(data.label + ' swing', 'Swing while the timing bar is green.', 'miss');
      break;
    case 'windup':
      ui.hit = { type: data.type, at: rally.time };
      break;
    case 'hit':
      ui.hit = { type: data.type, at: data.windup ?? rally.time };
      if (data.type === 'smash' || data.power > 0.84) ui.smash = 0.44;
      stats.returns++;
      stats.longest = Math.max(stats.longest, data.chain);
      stats.rally = data.chain;
      stats.lastPower = data.power;
      if (data.timing > 0.87) stats.perfect++;
      updateHud();
      audio.cue('release');
      break;
    case 'bounce':
      audio.cue('impact');
      break;
    case 'miss': {
      stats.misses++;
      stats.rally = 0;
      if (data.reason === 'Into the net') stats.net++;
      else if (data.reason === 'Out of bounds') stats.out++;
      else stats.missedSwings++;
      updateHud();
      feedback(data.reason, 'Same clue. Watch for Strike now on the next ball.', 'miss');
      audio.cue('miss');
      break;
    }
    case 'answer': {
      const correct = current.options[data.index] === current.word;
      const perfect = data.timing > 0.87;
      const smash = correct && (data.power >= 0.86 || (data.type === 'smash' && data.timing >= 0.63));
      const explanation = current.explanation;
      stats.answered++;
      labels[data.index].classList.add(correct ? 'landed' : 'error');
      mark = { x: data.x, z: data.z };
      const impact = byId('impact');
      impact.classList.remove('flash');
      void impact.offsetWidth;
      impact.classList.add('flash');
      if (correct) {
        stats.correct++;
        stats.streak++;
        stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
        if (!stats.words.includes(current.word)) stats.words.push(current.word);
        if (smash) {
          stats.smashes++;
          ui.smash = 0.6;
        }
        stats.score +=
          100 + (perfect ? 15 : 0) + (smash ? 25 : 0) + Math.min(16, (stats.streak - 1) * 4);
        feedback(smash ? 'GRAMMAR SMASH' : perfect ? 'Perfect return' : 'Correct!', explanation, 'good');
        audio.cue(smash ? 'victory' : 'correct');
      } else {
        stats.incorrect++;
        stats.streak = 0;
        feedback('The answer is ' + current.word, explanation, 'miss');
        audio.cue('wrong');
      }
      updateHud();
      if (stats.answered === deck.length) endAt = rally.time + 2.15;
      else if (modeIndex === 0 && !correct) rally.readAfter = rally.time + 1.25;
      break;
    }
    case 'next':
      showQuestion();
      break;
  }
}
function tick(now) {
  const dt = Math.min(0.11, Math.max(0, (now - last) / 1000));
  last = now;
  if (!rally) return;
  if (!dialog?.open && !document.hidden && !result) {
    rally.update(dt);
    if (feedbackUntil && rally.time >= feedbackUntil) {
      byId('feedback').replaceChildren();
      feedbackUntil = 0;
    }
    if (endAt !== null) {
      ui.victory = stats.correct > 0;
      rally.pending = null;
      if (rally.time >= endAt) finish();
    }
    ui.smash = Math.max(0, ui.smash - dt);
  }
  view.draw(rally, ui, dt);
  labels.forEach((el, i) => {
    const x = WIDTH * (((i + 0.5) * 2) / labels.length - 1),
      [left, top] = view.project(x, 0.2, -9.8);
    el.style.left = left + 'px';
    el.style.top = top + 'px';
  });
  if (mark) {
    const [x, y] = view.project(mark.x, 0.04, mark.z);
    byId('impact').style.left = x + 'px';
    byId('impact').style.top = y + 'px';
  }
  const ready = !!rally.hitWindow && !rally.pending && endAt === null;
  timing.parentElement.classList.toggle('ready', ready);
  timing.textContent = ready
    ? 'Strike now'
    : endAt !== null
      ? 'Match complete'
      : rally.phase === 'incoming'
        ? 'Ball incoming'
        : rally.phase === 'outgoing'
          ? 'Watch the bounce'
          : 'Waiting for serve';
  byId('timing-bar').style.width = Math.round(rally.timing * 100) + '%';
  sendState();
  if (!result || !dialog?.open) frame = requestAnimationFrame(tick);
}
function pairs(title, data) {
  const section = make('section'),
    list = make('dl');
  section.append(make('h3', title), list);
  for (const [name, value] of data) {
    const row = make('div');
    row.append(make('dt', name), make('dd', value));
    list.append(row);
  }
  return section;
}
function finish() {
  const accuracy = Math.round((stats.correct / deck.length) * 100);
  const stars = accuracy === 100 ? 3 : accuracy >= 75 ? 2 : accuracy >= 50 ? 1 : 0;
  const time = Math.round((performance.now() - openedAt) / 1000);
  result = {
    ...stats,
    stars,
    accuracy,
    time,
    venue: courts[courtIndex].name,
    mode: modes[modeIndex].name,
    completedAt: new Date().toISOString(),
  };
  const key = courtIndex + '-' + modeIndex;
  const previous = bestScore();
  if (
    !records[key] ||
    stats.score > records[key].score ||
    (stats.score === records[key].score && accuracy > records[key].accuracy)
  ) {
    records[key] = { score: stats.score, accuracy, stars };
    save('-records', records);
  }
  const unlocked = equipment.flatMap(([, items]) =>
    items.filter((item) => item[2] > previous && item[2] <= bestScore()).map((item) => item[0]),
  );
  byId('result-lead').textContent = stars
    ? '★'.repeat(stars) + ' · ' + stats.score + ' points on ' + result.venue
    : stats.score + ' points on ' + result.venue;
  byId('result-grids').replaceChildren(
    pairs('Grammar', [
      ['Accuracy', accuracy + '%'],
      ['Correct answers', stats.correct],
      ['Incorrect answers', stats.incorrect],
      ['Prepositions mastered', stats.words.join(', ') || 'None yet'],
      ['Best streak', stats.bestStreak],
    ]),
    pairs('Tennis', [
      ['Successful returns', stats.returns],
      ['Missed returns', stats.missedSwings],
      ['Net / Out', stats.net + ' / ' + stats.out],
      ['Perfect returns', stats.perfect],
      ['Longest rally', stats.longest],
      ['Grammar Smashes', stats.smashes],
    ]),
  );
  const awards = [
    accuracy === 100 && 'Grammar Ace',
    stats.bestStreak >= 3 && 'Unbroken Streak',
    stats.perfect > 0 && 'Perfect Return',
    modeIndex === 2 && accuracy === 100 && 'Grammar Champion',
    courtIndex === 4 && stars > 0 && 'Championship trophy',
  ].filter(Boolean);
  byId('award').textContent = [
    awards.join(' · '),
    unlocked.length ? 'Unlocked ' + unlocked.join(', ') : '',
  ]
    .filter(Boolean)
    .join(' · ');
  if (stars > 0) audio.cue('victory');
  submitScore(result);
  open('results');
}
byId('download').onclick = () => {
  if (!result) return;
  const fields = {
    level: result.venue,
    mode: result.mode,
    score: result.score,
    grammarAccuracy: result.accuracy,
    correct: result.correct,
    incorrect: result.incorrect,
    physicalMisses: result.misses,
    netShots: result.net,
    outOfBounds: result.out,
    perfectReturns: result.perfect,
    longestRally: result.longest,
    grammarSmashes: result.smashes,
    durationSeconds: result.time,
    completedAt: result.completedAt,
  };
  const csv =
    Object.keys(fields).join(',') +
    '\r\n' +
    Object.values(fields)
      .map((s) => '"' + String(s).replaceAll('"', '""') + '"')
      .join(',') +
    '\r\n';
  const link = make('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  link.download = 'pip-tennis-results.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

const playable = () => Boolean(rally && endAt === null && !dialog?.open && !document.hidden);
function aim(value) {
  if (playable()) ui.aim = clamp(value, -1, 1);
}
function pointerAim(e) {
  if (!view) return;
  const [left] = view.project(-WIDTH, 0.03, -7.3),
    [right] = view.project(WIDTH, 0.03, -7.3);
  aim(((e.clientX - byId('court').getBoundingClientRect().left - left) / (right - left)) * 2 - 1);
}
function manualSwing() {
  if (playable())
    rally.swing({
      aim: ui.aim,
      power: stroke.value === 'smash' ? 0.88 : 0.67,
      spin: stroke.value === 'backhand' ? -0.35 : 0.22,
      stroke: stroke.value,
    });
}
byId('aim-left').onclick = () => aim(ui.aim - 0.23);
byId('aim-right').onclick = () => aim(ui.aim + 0.23);
byId('swing').onclick = manualSwing;
byId('court').addEventListener('pointermove', (e) => {
  if (host.state !== 'connected' && e.pointerType === 'mouse') pointerAim(e);
});
byId('court').addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !playable()) return;
  pointerAim(e);
  if (e.pointerType === 'mouse') {
    manualSwing();
    return;
  }
  e.currentTarget.setPointerCapture(e.pointerId);
});
byId('court').addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'mouse' && e.currentTarget.hasPointerCapture(e.pointerId)) {
    pointerAim(e);
    manualSwing();
  }
});
document.addEventListener('keydown', (e) => {
  if (!playable() || e.repeat || e.target.closest('input,select,button,a')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    manualSwing();
  } else if (['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'].includes(e.code)) {
    e.preventDefault();
    aim(ui.aim + (['ArrowLeft', 'KeyA'].includes(e.code) ? -0.19 : 0.19));
  } else if (e.code === 'KeyB') stroke.value = 'backhand';
  else if (e.code === 'KeyL') stroke.value = 'lob';
  else if (e.code === 'KeyS') stroke.value = 'smash';
  else if (e.code === 'KeyF') stroke.value = 'forehand';
  else if (e.code === 'Escape') open('pause');
});

function pairState(state, message) {
  const paired = state === 'connected';
  document.body.classList.toggle('connected', paired);
  byId('match-connection').hidden = !paired;
  document
    .querySelectorAll('.pair-label')
    .forEach((a) => (a.textContent = paired ? 'Phone connected' : 'Connect phone'));
  if (message) byId('pair-status').textContent = message;
  byId('pair-retry').hidden = paired || state === 'ready';
  byId('pair-retry').disabled = state === 'starting';
  byId('pair-retry').textContent =
    state === 'starting' ? 'Starting…' : state === 'idle' ? 'Start pairing' : 'Restart pairing';
  byId('pair-remove').hidden = !paired;
  byId('qr').hidden = paired || !host.url;
  byId('pair-code').hidden = paired || !host.url;
  if (!paired && host.url) {
    const string = host.url.href;
    byId('code').textContent = host.url.searchParams.get('room') + '.' + host.token;
    byId('controller-link').href = string;
    const target = byId('qr');
    if (target.dataset.url !== string && globalThis.qrcode) {
      const qr = globalThis.qrcode(0, 'M');
      qr.addData(string);
      qr.make();
      const canvas = make('canvas'),
        n = qr.getModuleCount(),
        size = 4,
        pad = 4;
      canvas.width = canvas.height = (n + pad * 2) * size;
      canvas.setAttribute('aria-label', 'QR code for phone pairing');
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#142d26';
      for (let row = 0; row < n; row++)
        for (let col = 0; col < n; col++)
          if (qr.isDark(row, col)) ctx.fillRect((col + pad) * size, (row + pad) * size, size, size);
      target.replaceChildren(canvas);
      target.dataset.url = string;
    }
  }
  stateSent = '';
  sendState();
}
byId('pair-retry').onclick = () => {
  host.reset(false);
  host.start();
};
byId('pair-remove').onclick = () => {
  if (host.active) host.drop(host.active, true);
};
byId('copy-code').onclick = async () => {
  try {
    await navigator.clipboard.writeText(byId('code').textContent);
    byId('copy-code').textContent = 'Copied';
  } catch {
    byId('pair-status').textContent = 'Select the manual code above to copy it.';
  }
};
function sendState() {
  if (host.state !== 'connected') return;
  const stage = playable() ? rally.phase : rally ? 'paused' : 'menu';
  const ready = stage === 'incoming' && !!rally.hitWindow && !rally.pending;
  const gentle = modes[rally ? modeIndex : settings.mode]?.gentle === true;
  const zoneCount = rally?.court.zones ?? 0;
  const signature = [stage, ready, gentle, zoneCount].join(':');
  if (signature === stateSent) return;
  stateSent = signature;
  host.event('tennis-state', { stage, ready, gentle, zoneCount, swingUpdates: true });
}
function pairedInput(type, data) {
  if (type === 'aim') {
    aim(data.x * 2 - 1);
    return;
  }
  if (type === 'recenter') {
    aim(0);
    return;
  }
  if (type === 'disconnect' || type === 'lost') {
    const interrupted = type === 'lost' && playable();
    if (interrupted || rally?.pending?.gesture !== undefined) rally.pending = null;
    if (interrupted) open('pair');
    return;
  }
  if (type === 'swing-power') {
    if (playable()) rally.refineSwing(data);
    return;
  }
  if (type === 'swing') {
    const accepted = playable() && rally.swing(data);
    if (accepted) aim(data.aim);
    host.event('tennis-swing', { accepted, gesture: data.gesture });
    if (accepted) sendState();
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && rally) rally.pending = null;
  sendState();
});
