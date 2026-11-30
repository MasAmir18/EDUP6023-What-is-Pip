import { makePeer, PROTOCOL, freshToken, sessionPattern } from '../../pip-archery/js/link.js?bowling=2';
import { BowlingGesture, orientationVector, relativeAim, asRadians } from './gesture.js?v=3';
import { mountTutorial, missedStep } from './tutorial.js?v=3';

const $ = (id) => document.getElementById(id);
const client = freshToken(),
  gate = new BowlingGesture(),
  bowl = $('bowl'),
  preview = $('aim'),
  tutorial = mountTutorial($('swing-tutorial'));
const laneButtons = [$('lane-left'), $('lane-right')];
const markers = [...$('lane-track').children];
let selectedLane = 1,
  practicing = false,
  lesson = null,
  replay = false;
const freeAim = () => $('free-aim').checked;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const status = (message) => {
  $('status').textContent = message;
};
let room,
  key,
  peer,
  connection,
  epoch = 0,
  sequence = 0,
  connected = false,
  desired = false;
let reconnect,
  deadline,
  lastPong = 0,
  retries = 0,
  activePointer = null,
  heldAt = 0,
  drawID = null;
let mode = 'touch',
  aim = 0.5,
  sample = null,
  lastSensor = 0,
  neutral = null,
  swing = 0,
  lastSend = 0,
  accel = 0,
  rotationRate = 0,
  spinRate = 0,
  gravity = null;
function refreshControls() {
  const held = activePointer !== null;
  $('controls').hidden = !connected && !practicing;
  $('manual').hidden = connected || practicing;
  $('leave').hidden = !connected;
  $('practice').textContent = practicing ? 'Exit practice' : 'Swing tutorial';
  $('lane-picker').hidden = freeAim() && !practicing;
  preview.hidden = !freeAim() || practicing;
  laneButtons[0].disabled = held || selectedLane === 0;
  laneButtons[1].disabled = held || selectedLane === 3;
  $('free-aim').disabled = held || practicing;
  $('lane-status').textContent = 'Lane ' + (selectedLane + 1) + ' of 4';
  markers.forEach((marker, index) => marker.classList.toggle('active', index === selectedLane));
  bowl.disabled =
    (!connected && !practicing) ||
    (mode === 'motion' && !neutral) ||
    (practicing && ['lane', 'done'].includes(lesson));
}
function showStep(step, detail, retry = false) {
  if (lesson === step && !retry && !replay) return;
  lesson = step;
  replay = retry;
  tutorial.show(step, detail, retry);
  refreshControls();
}
function swingPractice(on) {
  stopGesture();
  practicing = on;
  lesson = null;
  replay = false;
  if (on) showStep('lane');
  else tutorial.hide();
  refreshControls();
  transmit(true);
}
$('practice').onclick = () => swingPractice(!practicing);
laneButtons.forEach((button, index) => {
  button.onclick = () => {
    if (activePointer !== null) return;
    selectedLane = clamp(selectedLane + (index === 0 ? -1 : 1), 0, 3);
    if (practicing && lesson === 'lane') showStep('hold');
    refreshControls();
    transmit(true);
  };
});
$('free-aim').onchange = () => {
  refreshControls();
  $('hint').textContent = freeAim()
    ? mode === 'motion'
      ? 'Tilt to aim, then hold and swing.'
      : 'Drag to aim, then hold and release BOWL.'
    : mode === 'motion'
      ? 'Choose a lane, then hold and swing.'
      : 'Choose a lane, then hold and release BOWL.';
  transmit(true);
};
function replaySwing(phase) {
  const step = missedStep(phase);
  const detail = {
    back: 'Keep your thumb on BOWL while you move the phone gently back.',
    forward: 'Try again. Move back, then swing forward before lifting your thumb.',
    release: 'Try again. Lift your thumb while the phone is still moving forward.',
  }[step];
  showStep(step, detail, true);
}
const screenAngle = () => asRadians(window.screen.orientation?.angle ?? window.orientation ?? 0);
function send(type, data = {}) {
  if (!connected || !connection?.open) return null;
  const seq = ++sequence;
  try {
    connection.send({ type, seq, ...data });
    return seq;
  } catch {
    lose(epoch);
    return null;
  }
}
function transmit(force = false) {
  $('aim-dot').style.left = aim * 100 + '%';
  const now = performance.now();
  if ((force || now - lastSend > 31) && (connection?.dataChannel?.bufferedAmount ?? 0) < 1100) {
    if (!practicing) {
      send('aim', { x: aim, y: 0.5 + swing * 0.47, lane: freeAim() ? null : selectedLane });
    }
    lastSend = now;
  }
}
function stopGesture(report = true, shot = null) {
  const draw = drawID;
  drawID = null;
  activePointer = null;
  swing = 0;
  gate.cancel();
  bowl.classList.remove('active');
  refreshControls();
  $('intensity').value = 0;
  if (report && draw !== null) send(shot ? 'release' : 'cancel', shot ? { draw, ...shot } : { draw });
  transmit(true);
}
function lose(gen) {
  if (gen !== epoch) return;
  epoch++;
  connected = false;
  stopGesture(false);
  const old = connection;
  connection = null;
  old?.close();
  clearTimeout(deadline);
  clearTimeout(reconnect);
  $('latency').value = 'Offline';
  if (!desired) return;
  status('Connection interrupted. Reconnecting…');
  if (++retries > 7) {
    desired = false;
    refreshControls();
    status('Pairing timed out. Scan a fresh code or use desktop controls.');
    return;
  }
  reconnect = setTimeout(dial, Math.min(4200, 650 * retries));
}
function dial() {
  if (!desired) return;
  const gen = ++epoch;
  if (!globalThis.Peer) {
    status('PeerJS did not load. Check your connection and reload.');
    return;
  }
  try {
    if (!peer || peer.destroyed) peer = makePeer();
  } catch {
    lose(gen);
    return;
  }
  deadline = setTimeout(() => lose(gen), 9500);
  const connect = () => {
    if (gen !== epoch) return;
    sequence = 0;
    const conn = peer.connect(room, { reliable: true, serialization: 'json' });
    connection = conn;
    conn.on('open', () => {
      if (gen === epoch) conn.send({ type: 'hello', version: PROTOCOL, token: key, client });
    });
    conn.on('data', (msg) => {
      if (gen !== epoch || !msg) return;
      if (msg.type === 'welcome' && msg.version === PROTOCOL) {
        clearTimeout(deadline);
        lastPong = Date.now();
        retries = 0;
        connected = true;
        refreshControls();
        $('latency').value = 'Paired';
        $('session').textContent = 'Session ' + room.slice(0, 8);
        status('Paired. Use touch or enable motion.');
        send('ping', { sent: performance.now() });
        transmit(true);
      }
      if (msg.type === 'pong') {
        lastPong = Date.now();
        $('latency').value = Math.round(performance.now() - msg.sent) + ' ms';
      }
      if (msg.type === 'reject') {
        desired = false;
        lose(gen);
        refreshControls();
        status('The code was rejected or another phone is paired.');
      }
      if (msg.type === 'pause') stopGesture();
      if (msg.type === 'impact' && $('vibrate').checked)
        navigator.vibrate?.(msg.value === 'strike' ? [25, 40, 60] : 22);
    });
    conn.on('error', () => lose(gen));
    conn.on('close', () => lose(gen));
  };
  if (peer.open && !peer.disconnected) connect();
  else {
    peer.once('open', connect);
    if (peer.disconnected && !peer.destroyed) peer.reconnect();
  }
  peer.once('error', (error) => {
    if (error.type !== 'disconnected') lose(gen);
  });
}
function reset() {
  stopGesture();
  send('bye');
  desired = false;
  connected = false;
  epoch++;
  clearTimeout(deadline);
  clearTimeout(reconnect);
  const old = peer;
  peer = null;
  connection = null;
  setTimeout(() => old?.destroy(), 150);
  refreshControls();
  $('latency').value = 'Offline';
}
$('leave').onclick = () => {
  reset();
  status('Disconnected.');
};
function begin(nextRoom, nextKey) {
  if (!/^[\w-]{8,100}$/.test(nextRoom) || !sessionPattern.test(nextKey)) {
    status('Enter the full pairing code from the game.');
    return;
  }
  if (desired) reset();
  room = nextRoom;
  key = nextKey;
  desired = true;
  retries = 0;
  status('Connecting to the game…');
  dial();
}
const params = new URLSearchParams(location.search);
if (params.has('room') && params.has('key')) {
  $('code').value = params.get('room') + '.' + params.get('key');
  begin(params.get('room'), params.get('key'));
}
$('manual').onsubmit = (e) => {
  e.preventDefault();
  const code = $('code').value.trim();
  if (/^https?:\/\//.test(code)) {
    try {
      const u = new URL(code);
      begin(u.searchParams.get('room') ?? '', u.searchParams.get('key') ?? '');
      return;
    } catch {}
  }
  const [r, k] = code.split('.');
  begin(r ?? '', k ?? '');
};
setInterval(() => {
  if (connected) {
    if (Date.now() - lastPong > 5450) lose(epoch);
    else send('ping', { sent: performance.now() });
  }
}, 1120);

function tilt(sample, screen) {
  return sample.beta * Math.cos(screen) + sample.gamma * Math.sin(screen);
}
addEventListener(
  'deviceorientation',
  (event) => {
    if (![event.alpha, event.beta, event.gamma].every(Number.isFinite)) return;
    sample = orientationVector(event.alpha, event.beta, event.gamma);
    lastSensor = performance.now();
    if (mode !== 'motion') return;
    if (neutral) $('sensor').textContent = 'Motion release ready';
    if (!neutral) return;
    if (Math.abs(screenAngle() - neutral.angle) > 0.09) {
      stopGesture();
      neutral = null;
      bowl.disabled = true;
      status('Phone orientation changed. Calibrate again.');
      return;
    }
    if (freeAim() && !practicing) {
      const next = relativeAim(sample, neutral.sample, neutral.angle, Number($('sensitivity').value));
      aim += (($('invert').checked ? 1 - next : next) - aim) * 0.28;
    }
    if (activePointer !== null) {
      gate.update({
        tilt: tilt(sample, neutral.angle),
        accel,
        angular: rotationRate,
        rotationAxis: spinRate,
        now: lastSensor,
        assisted: $('assist').checked,
      });
      swing = gate.phase === 'back' ? -0.75 : gate.phase === 'forward' ? 0.35 + gate.power * 0.65 : 0;
      $('hint').textContent =
        gate.phase === 'forward'
          ? 'Release the button to bowl. Keep holding your phone.'
          : gate.phase === 'back'
            ? 'Now gently swing forward.'
            : 'Move your phone gently back.';
      if (practicing || lesson) {
        const step = gate.phase === 'forward' ? 'release' : gate.phase === 'back' ? 'forward' : 'back';
        // Keep retry instructions visible until the player reaches the missed step.
        if (!replay || step === lesson) showStep(step);
      }
      $('intensity').value = gate.power;
    }
    transmit();
  },
  { passive: true },
);
addEventListener(
  'devicemotion',
  (e) => {
    const a = e.acceleration,
      g = e.accelerationIncludingGravity;
    if (a && Number.isFinite(a.z)) accel = a.z;
    else if (g && Number.isFinite(g.z)) {
      if (gravity === null) gravity = g.z;
      gravity += (g.z - gravity) * 0.09;
      accel = g.z - gravity;
    }
    rotationRate = Number.isFinite(e.rotationRate?.beta) ? asRadians(e.rotationRate.beta) : 0;
    spinRate = Number.isFinite(e.rotationRate?.alpha) ? asRadians(e.rotationRate.alpha) : 0;
  },
  { passive: true },
);
$('motion').onclick = async () => {
  if (!window.DeviceOrientationEvent || !window.isSecureContext) {
    status('Motion sensors require a supported phone browser over HTTPS. Touch is available.');
    return;
  }
  try {
    const orientationPermission =
      typeof DeviceOrientationEvent.requestPermission === 'function'
        ? DeviceOrientationEvent.requestPermission()
        : Promise.resolve('granted');
    const motionPermission =
      typeof window.DeviceMotionEvent?.requestPermission === 'function'
        ? DeviceMotionEvent.requestPermission()
        : Promise.resolve('granted');
    const [orientation, motion] = await Promise.allSettled([orientationPermission, motionPermission]);
    if (orientation.status !== 'fulfilled' || orientation.value !== 'granted') {
      status('Orientation permission was unavailable. Use touch aiming.');
      return;
    }
    stopGesture();
    mode = 'motion';
    neutral = null;
    bowl.disabled = true;
    $('calibrate').disabled = false;
    $('sensor').textContent = 'Waiting for motion samples…';
    $('hint').textContent = 'Hold the phone in your natural bowling stance. Tap Calibrate.';
    if (motion.status !== 'fulfilled' || motion.value !== 'granted')
      status('Using tilt for swing detection. Point to the screen and calibrate.');
    else status('Hold your phone securely, point at the middle of the screen, and calibrate.');
  } catch {
    status('Sensor permission could not be requested. Use touch aiming.');
  }
};
$('calibrate').onclick = () => {
  if (mode !== 'motion' || !sample || performance.now() - lastSensor > 1300) {
    status('No recent sensor reading. Check your browser’s motion permissions or use touch.');
    return;
  }
  stopGesture();
  neutral = { sample, angle: screenAngle() };
  aim = 0.5;
  transmit(true);
  refreshControls();
  status('Calibrated.');
  let practised = false;
  try {
    practised = localStorage.getItem('pip-bowling-swing-practice') === 'done';
  } catch {}
  if (connected && !practised && !practicing) swingPractice(true);
  else if (practicing && lesson !== 'lane') showStep('hold');
  $('hint').textContent = 'Hold to bowl, move gently back and forward, then release the button.';
};
$('touch').onclick = () => {
  stopGesture();
  mode = 'touch';
  neutral = null;
  $('calibrate').disabled = true;
  if (practicing && lesson !== 'lane') showStep('hold');
  else if (!practicing) {
    lesson = null;
    replay = false;
    tutorial.hide();
  }
  refreshControls();
  $('sensor').textContent = 'Touch release';
  $('hint').textContent = freeAim()
    ? 'Drag to aim, then hold and release BOWL.'
    : 'Choose a lane, then hold and release BOWL.';
  status('Touch controls enabled.');
};
function touchAim(e) {
  const rect = preview.getBoundingClientRect();
  aim = clamp((e.clientX - rect.left) / rect.width, 0.01, 0.99);
  transmit();
}
preview.onpointerdown = (e) => {
  if (mode === 'touch' && freeAim() && !practicing) {
    preview.setPointerCapture(e.pointerId);
    touchAim(e);
  }
};
preview.onpointermove = (e) => {
  if (preview.hasPointerCapture(e.pointerId)) touchAim(e);
};
preview.onpointerup = (e) => {
  if (preview.hasPointerCapture(e.pointerId)) {
    touchAim(e);
    transmit(true);
  }
};
bowl.onpointerdown = (e) => {
  if (
    (!connected && !practicing) ||
    activePointer !== null ||
    (mode === 'motion' && (!neutral || performance.now() - lastSensor > 900))
  )
    return;
  e.preventDefault();
  bowl.setPointerCapture(e.pointerId);
  activePointer = e.pointerId;
  heldAt = performance.now();
  if (!practicing) {
    drawID = send('draw', { lane: freeAim() ? null : selectedLane });
    if (drawID === null) {
      stopGesture(false);
      return;
    }
  }
  if (mode === 'motion') gate.hold(tilt(sample, neutral.angle), heldAt);
  if ((practicing || lesson) && !replay) showStep(mode === 'motion' ? 'back' : 'touch');
  bowl.classList.add('active');
  refreshControls();
};
bowl.onpointerup = (e) => {
  if (e.pointerId !== activePointer) return;
  const now = performance.now();
  const phase = gate.phase;
  const shot =
    mode === 'motion' ? gate.release(now) : { power: clamp((now - heldAt) / 900, 0.12, 1), spin: 0 };
  transmit(true);
  stopGesture(true, shot);
  if (!shot) {
    replaySwing(phase);
    return;
  }
  if (practicing) {
    if (mode === 'motion') {
      try {
        localStorage.setItem('pip-bowling-swing-practice', 'done');
      } catch {}
    }
    showStep('done', 'Your practice roll is complete. Exit practice when you are ready.');
  } else {
    lesson = null;
    replay = false;
    tutorial.hide();
    $('hint').textContent =
      mode === 'motion'
        ? 'Choose a lane, then hold and swing.'
        : 'Choose a lane, then hold and release BOWL.';
  }
};
bowl.onpointercancel = bowl.onlostpointercapture = (e) => {
  if (e.pointerId === activePointer) stopGesture();
};
window.addEventListener('blur', () => stopGesture());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopGesture();
});
addEventListener('pagehide', () => {
  stopGesture();
  send('bye');
});
function frame(now) {
  if (activePointer !== null && mode === 'touch')
    $('intensity').value = clamp((now - heldAt) / 900, 0, 1);
  if (activePointer !== null && mode === 'motion' && now - lastSensor > 500) {
    const phase = gate.phase;
    stopGesture();
    replaySwing(phase);
    status('Motion readings paused. Keep this tab open and try again.');
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
