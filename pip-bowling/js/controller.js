import { makePeer, PROTOCOL, freshToken, sessionPattern } from '../../pip-archery/js/link.js?bowling=4';
import { BowlingGesture, asRadians, sensorVector } from './gesture.js?v=5';
import { releaseSpots } from './placement.js?v=5';
import { mountTutorial, missedStep } from './tutorial.js?v=5';

const $ = (id) => document.getElementById(id);
const client = freshToken(),
  gate = new BowlingGesture(),
  bowl = $('bowl'),
  tutorial = mountTutorial($('swing-tutorial'));
const laneButtons = [$('lane-left'), $('lane-right')];
const markers = [...$('lane-track').children];
let selectedLane = 1,
  spot = null,
  rackLane = null,
  frameRoll = 1,
  practicing = false,
  lesson = null,
  replay = false;
const currentLane = () => (!practicing ? rackLane : null) ?? selectedLane;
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
  drawID = null,
  rollReply = null,
  gameStage = 'waiting',
  stageTimeout,
  replyTimeout;
let mode = 'touch',
  sample = null,
  orientationAt = -Infinity,
  motionAt = -Infinity,
  neutral = null,
  swing = 0,
  lastSend = 0,
  gravity = null,
  gyroTilt = 0,
  gyroBank = 0,
  permissionAttempt = 0;
const stages = {
  waiting: 'Waiting for the game screen…',
  menu: 'Choose a venue and start the game on the larger screen.',
  paused: 'The game is paused. Resume it on the larger screen.',
  ready: 'Ready to bowl.',
  rolling: 'Ball rolling…',
  settling: 'Wait for the next roll.',
  busy: 'The desktop controls are active.',
  finished: 'Venue complete. Start another venue on the game screen.',
  legacy: 'Game status unavailable. If the roll does not start, refresh the game screen and pair again.',
};
const latestSensor = () => Math.max(orientationAt, motionAt);
const canRoll = () => gameStage === 'ready' || gameStage === 'legacy';
function refreshControls() {
  const held = activePointer !== null;
  const laneLocked = !practicing && rackLane !== null;
  const lane = currentLane();
  $('controls').hidden = !connected && !practicing;
  $('manual').hidden = connected || practicing;
  $('leave').hidden = !connected;
  $('practice').textContent = practicing ? 'Exit practice' : 'Swing tutorial';
  $('practice-back').hidden = !practicing || lesson !== 'done';
  $('game-status').hidden = !connected || practicing;
  const gameStatus =
    rollReply === null ? stages[gameStage] : 'Waiting for the game to confirm the roll…';
  if ($('game-status').textContent !== gameStatus) $('game-status').textContent = gameStatus;
  laneButtons[0].disabled = held || laneLocked || lane === 0;
  laneButtons[1].disabled = held || laneLocked || lane === 3;
  $('lane-status').textContent = laneLocked
    ? 'Lane ' + (lane + 1) + ' · same rack'
    : 'Lane ' + (lane + 1) + ' of 4';
  markers.forEach((marker, index) => marker.classList.toggle('active', index === lane));
  $('spot-status').textContent =
    spot === null
      ? !practicing && frameRoll === 2
        ? 'Roll 2 · Choose a new release spot.'
        : 'Choose a spot on the lane.'
      : releaseSpots[spot] + ' selected' + (!practicing ? ' · Roll ' + frameRoll + ' of 2' : '');
  spotButtons.forEach((button, index) => {
    button.disabled =
      held || rollReply !== null || (!practicing && gameStage !== 'ready' && gameStage !== 'legacy');
    button.setAttribute('aria-pressed', String(index === spot));
  });
  bowl.disabled =
    (!practicing && (!connected || (!held && (!canRoll() || rollReply !== null)))) ||
    spot === null ||
    (mode === 'motion' && !neutral) ||
    (practicing && ['lane', 'spot', 'done'].includes(lesson));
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
  spot = null;
  lesson = null;
  replay = false;
  if (on) showStep('lane');
  else tutorial.hide();
  refreshControls();
  transmit(true);
}
$('practice').onclick = () => swingPractice(!practicing);
$('practice-back').onclick = () => swingPractice(false);
laneButtons.forEach((button, index) => {
  button.onclick = () => {
    if (activePointer !== null || (!practicing && rackLane !== null)) return;
    selectedLane = clamp(selectedLane + (index === 0 ? -1 : 1), 0, 3);
    spot = null;
    if (practicing && lesson === 'lane') showStep('spot');
    refreshControls();
    transmit(true);
  };
});
const spotLabels = ['Edge', 'Left', 'Centre', 'Right', 'Edge'];
const spotButtons = releaseSpots.map((name, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'quiet';
  button.setAttribute('aria-label', 'Release ' + name.toLowerCase());
  button.textContent = spotLabels[index];
  button.onclick = () => {
    if (button.disabled) return;
    spot = index;
    if (practicing && ['lane', 'spot'].includes(lesson)) showStep('hold');
    refreshControls();
    transmit(true);
  };
  return button;
});
$('spot-buttons').append(...spotButtons);
function replaySwing(phase) {
  const step = missedStep(phase);
  const detail = {
    back: 'Keep your thumb on BOWL while you move the phone gently back.',
    forward: 'Try again. Move back, then swing forward before lifting your thumb.',
    release: 'Try again. Lift your thumb as your phone moves forward.',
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
  const now = performance.now();
  if ((force || now - lastSend > 31) && (connection?.dataChannel?.bufferedAmount ?? 0) < 1100) {
    if (!practicing) {
      send('aim', { x: 0.5, y: 0.5 + swing * 0.47, lane: currentLane(), spot });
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
  clearRollReply();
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
        gameStage = 'waiting';
        clearRollReply();
        clearTimeout(stageTimeout);
        stageTimeout = setTimeout(() => {
          if (connected && gameStage === 'waiting') updateStage('legacy');
        }, 2100);
        refreshControls();
        $('latency').value = 'Paired';
        $('session').textContent = 'Session ' + room.slice(0, 8);
        status('Phone paired. Choose a lane and use touch or motion.');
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
      if (msg.type === 'bowling-state') updateStage(msg.value);
      if (msg.type === 'bowling-frame') {
        const { roll, lane } = msg.value ?? {};
        frameRoll = roll === 2 ? 2 : 1;
        rackLane = Number.isInteger(lane) && lane >= 0 && lane < 4 ? lane : null;
        refreshControls();
      }
      if (
        msg.type === 'bowling-draw' &&
        drawID !== null &&
        msg.value?.draw === drawID &&
        !msg.value.accepted
      ) {
        stopGesture();
        updateStage(msg.value.stage);
        status('The game was not ready for that shot.');
      }
      if (msg.type === 'bowling-release' && rollReply !== null && msg.value?.draw === rollReply) {
        clearRollReply();
        if (msg.value.accepted) spot = null;
        updateStage(msg.value.stage);
        transmit(true);
        status(
          msg.value.accepted
            ? 'Roll accepted.'
            : 'The game did not accept that roll. Try again when ready.',
        );
      }
      if (msg.type === 'pause') {
        const interrupted = activePointer !== null || rollReply !== null;
        clearRollReply();
        if (!practicing && interrupted) {
          stopGesture();
          status('The held shot was cancelled when the game paused.');
        }
      }
      if (msg.type === 'impact' && $('vibrate').checked)
        navigator.vibrate?.(
          msg.value === 'strike' ? [25, 40, 60] : msg.value === 'spare' ? [34, 50, 34] : 22,
        );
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
  clearRollReply();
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
function clearRollReply() {
  clearTimeout(replyTimeout);
  rollReply = null;
}
function updateStage(stage) {
  if (!Object.prototype.hasOwnProperty.call(stages, stage)) return;
  clearTimeout(stageTimeout);
  gameStage = stage;
  refreshControls();
}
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

function angles(sample, screen) {
  if (!sample) return [0, 0];
  const { beta, gamma } = sample;
  return [
    beta * Math.cos(screen) + gamma * Math.sin(screen),
    gamma * Math.cos(screen) - beta * Math.sin(screen),
  ];
}
function swingSample(input) {
  if (mode !== 'motion' || !neutral || activePointer === null) return;
  const previous = gate.phase;
  gate.update(input);
  swing = gate.phase === 'back' ? -0.75 : gate.phase === 'forward' ? 0.35 + gate.power * 0.65 : 0;
  if (gate.phase !== previous) updateSwingInstruction();
  $('intensity').value = gate.power;
  transmit();
}
function updateSwingInstruction() {
  const step = gate.phase === 'forward' ? 'release' : gate.phase === 'back' ? 'forward' : 'back';
  $('hint').textContent = {
    back: 'Move your phone gently back.',
    forward: 'Now gently swing forward.',
    release: 'Release BOWL during the forward swing.',
  }[step];
  if ((practicing || lesson) && (!replay || step === lesson)) showStep(step);
}
addEventListener(
  'deviceorientation',
  (e) => {
    if (![e.beta, e.gamma].some(Number.isFinite)) return;
    sample = { beta: asRadians(e.beta ?? 0), gamma: asRadians(e.gamma ?? 0) };
    orientationAt = performance.now();
    if (mode !== 'motion') return;
    if (!neutral) calibrate();
    if (!neutral) return;
    if (!neutral.hasOrientation && activePointer === null) {
      neutral.hasOrientation = true;
      $('sensor').textContent = 'Motion release ready';
    }
    if (neutral.hasOrientation) {
      const [tilt, bank] = angles(sample, neutral.angle);
      swingSample({ tilt, bank, now: orientationAt });
    }
  },
  { passive: true },
);
addEventListener(
  'devicemotion',
  (e) => {
    let acceleration = sensorVector(e.acceleration);
    const withGravity = sensorVector(e.accelerationIncludingGravity);
    const rates = e.rotationRate;
    const hasRates = [rates?.beta, rates?.gamma, rates?.alpha].some(Number.isFinite);
    if (!acceleration && !withGravity && !hasRates) return;
    const now = performance.now();
    const delta = Math.min(0.075, Math.max(0, (now - motionAt) / 1000));
    motionAt = now;
    if (withGravity) {
      gravity ??= withGravity.slice();
      const follow = 1 - Math.exp(-delta / (activePointer === null ? 0.095 : 0.22));
      for (let i = 0; i < 3; i++) gravity[i] += (withGravity[i] - gravity[i]) * follow;
      acceleration ??= withGravity.map((value, i) => value - gravity[i]);
    }
    const angular = asRadians(Number.isFinite(rates?.beta) ? rates.beta : 0);
    const around = asRadians(Number.isFinite(rates?.gamma) ? rates.gamma : 0);
    const rotationAxis = asRadians(Number.isFinite(rates?.alpha) ? rates.alpha : 0);
    if (mode !== 'motion') return;
    if (!neutral) calibrate();
    if (!neutral || activePointer === null) return;
    const reading = { acceleration, angular, rotationAxis, now };
    if (!neutral.hasOrientation && hasRates) {
      gyroTilt += angular * delta;
      gyroBank += around * delta;
      reading.tilt = gyroTilt;
      reading.bank = gyroBank;
    }
    swingSample(reading);
  },
  { passive: true },
);
$('motion').onclick = async () => {
  const orientationAPI = window.DeviceOrientationEvent;
  const motionAPI = window.DeviceMotionEvent;
  if ((!orientationAPI && !motionAPI) || !window.isSecureContext) {
    status('Motion is unavailable here. Choose a lane and use touch.');
    return;
  }
  const attempt = ++permissionAttempt;
  const request = (api) => {
    if (!api) return Promise.resolve('unavailable');
    return typeof api.requestPermission === 'function'
      ? api.requestPermission()
      : Promise.resolve('granted');
  };
  try {
    const permissions = await Promise.allSettled([request(orientationAPI), request(motionAPI)]);
    if (attempt !== permissionAttempt) return;
    if (!permissions.some((item) => item.status === 'fulfilled' && item.value === 'granted')) {
      status('Motion permission was unavailable. Choose a lane and use touch.');
      return;
    }
    stopGesture();
    mode = 'motion';
    neutral = null;
    $('calibrate').disabled = false;
    $('sensor').textContent = 'Motion needs calibration';
    $('hint').textContent = 'Hold the phone comfortably and move it gently.';
    status('Waiting for the first motion reading…');
    refreshControls();
    const enabledAt = performance.now();
    if (enabledAt - latestSensor() < 600) calibrate();
    setTimeout(() => {
      if (
        attempt === permissionAttempt &&
        mode === 'motion' &&
        !neutral &&
        latestSensor() < enabledAt - 500
      ) {
        status(
          'Still waiting for sensor readings. Move the phone gently, or select Use touch to play now.',
        );
      }
    }, 1800);
  } catch {
    if (attempt === permissionAttempt)
      status('Motion permission could not be requested. Touch is available.');
  }
};
$('calibrate').onclick = calibrate;
function calibrate() {
  const now = performance.now();
  if (mode !== 'motion' || now - latestSensor() > 2600) {
    status('Move the phone gently until motion data arrives, or select Use touch.');
    return;
  }
  stopGesture();
  const heading = now - orientationAt <= 2600 ? sample : null;
  neutral = { angle: screenAngle(), hasOrientation: Boolean(heading) };
  if (!practicing) resetLesson();
  else if (lesson !== 'lane') showStep('hold');
  refreshControls();
  transmit(true);
  $('sensor').textContent = heading ? 'Motion release ready' : 'Motion release ready · acceleration';
  $('hint').textContent = 'Choose a lane and a release spot. Hold BOWL and swing back, then forward.';
  status(practicing ? 'Motion ready for practice.' : 'Motion ready. Your next roll goes to the game.');
}
function resetLesson() {
  lesson = null;
  replay = false;
  tutorial.hide();
}
$('touch').onclick = () => {
  permissionAttempt++;
  stopGesture();
  mode = 'touch';
  neutral = null;
  $('calibrate').disabled = true;
  if (practicing && !['lane', 'spot'].includes(lesson)) showStep('hold');
  else if (!practicing) resetLesson();
  refreshControls();
  $('sensor').textContent = 'Touch release';
  $('hint').textContent = 'Choose a lane and release spot, then hold and release BOWL.';
  status('Touch controls enabled.');
};
bowl.onpointerdown = (e) => {
  if (bowl.disabled || activePointer !== null || (e.button !== undefined && e.button !== 0)) return;
  e.preventDefault();
  bowl.setPointerCapture(e.pointerId);
  activePointer = e.pointerId;
  heldAt = performance.now();
  if (!practicing) {
    drawID = send('draw', { lane: currentLane(), spot });
    if (drawID === null) {
      stopGesture(false);
      return;
    }
    status('Phone paired.');
  }
  if (mode === 'motion') {
    gyroTilt = gyroBank = 0;
    const [tilt, bank] = angles(neutral.hasOrientation ? sample : null, neutral.angle);
    gate.hold(tilt, heldAt, bank, $('assist').checked);
    updateSwingInstruction();
  } else if (practicing || lesson) {
    showStep('touch');
  }
  bowl.classList.add('active');
  refreshControls();
};
bowl.onpointerup = (e) => {
  if (e.pointerId !== activePointer) return;
  const now = performance.now();
  const phase = gate.phase;
  const shot =
    mode === 'motion' ? gate.release(now) : { power: clamp((now - heldAt) / 900, 0.12, 1), spin: 0 };
  if (shot && !practicing && drawID !== null && gameStage !== 'legacy') {
    rollReply = drawID;
    replyTimeout = setTimeout(() => {
      clearRollReply();
      refreshControls();
      status('No roll confirmation. Check the game screen before trying again.');
    }, 2500);
  }
  transmit(true);
  stopGesture(true, shot);
  if (!shot) {
    replaySwing(phase);
    if (latestSensor() < heldAt)
      status('No sensor readings during the hold. Retry or choose Use touch.');
    return;
  }
  if (practicing) {
    showStep('done', 'Your practice roll is complete.');
  } else {
    resetLesson();
    $('hint').textContent =
      mode === 'motion'
        ? 'Choose a lane and release spot, then hold and swing.'
        : 'Choose a lane and release spot, then hold and release BOWL.';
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
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
