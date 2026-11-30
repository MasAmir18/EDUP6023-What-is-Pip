import { makePeer, PROTOCOL, sessionPattern, freshToken } from '../../pip-archery/js/link.js?tennis=1';
import { SwingDetector, orientation, relativeAim } from './motion.js?v=3';

const $ = (id) => document.getElementById(id);
const parameters = new URLSearchParams(location.search);
const roomPattern = /^[a-zA-Z0-9_-]{1,120}$/;
const client = freshToken();
const detector = new SwingDetector(startMotionSwing, finishMotionSwing);
let room,
  token,
  peer,
  channel,
  state = 'idle',
  attempt = 0,
  generation = 0,
  seq = 0,
  timer,
  lastPong = 0,
  rtt = 0;
let motion = false,
  armed = false,
  listening = false,
  lastSample = -Infinity,
  lastMotion = -Infinity;
let pose = null,
  zero = null,
  aim = 0,
  lastAim = -Infinity,
  lastShot = -Infinity,
  stage = 'menu',
  swingUpdates = false,
  motionGesture = null,
  gentle = false,
  zoneCount = 0,
  zone = 0,
  aimPreference = null,
  cued = false;
const screenAngle = () => ((screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI) / 180;
const buttonsAim = () => motion && (aimPreference ?? (gentle ? 'buttons' : 'tilt')) === 'buttons';
$('vibration-option').hidden = typeof navigator.vibrate !== 'function';

function status(text) {
  $('connection').textContent = text;
}
function start(nextRoom, nextToken) {
  if (!nextRoom || !nextToken || !roomPattern.test(nextRoom) || !sessionPattern.test(nextToken)) {
    status('Check the pairing code and try again.');
    return;
  }
  stop();
  room = nextRoom;
  token = nextToken;
  state = 'connecting';
  attempt = 0;
  $('manual-code').value = room + '.' + token;
  status('Connecting to the game…');
  connect();
}
function stop() {
  generation++;
  clearTimeout(timer);
  state = 'idle';
  disarm('Motion is off.');
  if (channel?.open && room) {
    try {
      channel.send({ type: 'bye' });
    } catch {}
  }
  const oldChannel = channel,
    oldPeer = peer;
  if (oldChannel?.open)
    setTimeout(() => {
      oldChannel.close();
      oldPeer?.destroy();
    }, 120);
  else {
    oldChannel?.close();
    oldPeer?.destroy();
  }
  channel = null;
  peer = null;
  room = null;
  token = null;
  setPanel(false);
}
function setPanel(visible) {
  $('panel').hidden = !visible;
  $('manual').hidden = visible;
  if (!visible) $('latency').textContent = '— ms';
}
function connect() {
  if (!room) return;
  const g = ++generation;
  clearTimeout(timer);
  if (channel) channel.close();
  peer?.destroy();
  channel = null;
  if (!window.Peer) {
    status('Pairing is unavailable. Try reloading this page on a working connection.');
    return;
  }
  try {
    peer = makePeer();
  } catch {
    retry(g);
    return;
  }
  timer = setTimeout(() => retry(g), 8500);
  peer.on('open', () => {
    if (g !== generation) return;
    channel = peer.connect(room, { reliable: true });
    channel.on('open', () => {
      if (g !== generation) return;
      channel.send({ type: 'hello', version: PROTOCOL, token, client });
    });
    channel.on('data', (msg) => {
      if (g === generation) receive(msg);
    });
    channel.on('close', () => retry(g));
    channel.on('error', () => retry(g));
  });
  peer.on('error', () => retry(g));
}
function retry(g) {
  if (g !== generation || !room) return;
  generation++;
  clearTimeout(timer);
  attempt++;
  disarm('Motion suspended while reconnecting.');
  state = 'connecting';
  setPanel(false);
  if (attempt > 4) {
    status('Couldn’t reach the game. Open its pairing screen, check the code, and tap Connect again.');
    peer?.destroy();
    peer = null;
    channel = null;
    return;
  }
  status('Reconnecting… ' + attempt + '/4');
  timer = setTimeout(connect, Math.min(3300, 450 * 2 ** attempt));
}
function receive(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'reject') {
    stop();
    status('The game rejected this code or already has a phone connected. Scan its latest code.');
    return;
  }
  if (msg.type === 'welcome' && msg.version === PROTOCOL) {
    clearTimeout(timer);
    state = 'connected';
    attempt = 0;
    seq = 0;
    setPanel(true);
    $('session').textContent = 'Session ' + room.slice(0, 8);
    status('Connected');
    lastPong = performance.now();
    rtt = 0;
    ping();
    stage = 'menu';
    swingUpdates = false;
    motionGesture = null;
    return;
  }
  if (state !== 'connected') return;
  if (msg.type === 'pong' && Number.isFinite(msg.sent)) {
    lastPong = performance.now();
    const current = lastPong - msg.sent;
    if (current >= 0 && current < 2000) rtt = rtt ? rtt * 0.7 + current * 0.3 : current;
    $('latency').textContent = Math.round(rtt) + ' ms';
  }
  if (msg.type === 'tennis-state') {
    const previousStage = stage;
    const previousCount = zoneCount;
    const usedButtons = buttonsAim();
    stage = msg.value?.stage || 'menu';
    swingUpdates = msg.value?.swingUpdates === true;
    gentle = msg.value?.gentle === true;
    zoneCount = [3, 4].includes(msg.value?.zoneCount) ? msg.value.zoneCount : 0;
    if (stage !== previousStage) {
      detector.reset();
      motionGesture = null;
      if (stage === 'incoming') cued = false;
    }
    if (buttonsAim() !== usedButtons || zoneCount !== previousCount) {
      zone = nearestZone();
      updateAimControls();
    } else if (buttonsAim() && (previousStage === 'paused' || previousStage === 'menu')) {
      showZone();
    }
    const ready = msg.value?.ready === true;
    if (ready && !cued && armed && motion && !$('practice').open && $('vibration').checked) {
      navigator.vibrate?.(35);
      cued = true;
    }
    $('match-state').classList.toggle('ready', ready);
    $('match-state').textContent = ready
      ? 'Strike now'
      : {
          incoming: 'Ball incoming',
          outgoing: 'Watch the bounce',
          prepare: 'Waiting for serve',
          paused: 'Game paused',
          menu: 'Ready for the next match',
        }[stage] || 'Ready for the next match';
  }
  if (msg.type === 'tennis-swing' && msg.value?.accepted === false && stage === 'incoming') {
    if (msg.value.gesture === motionGesture) motionGesture = null;
    $('last-shot').textContent = 'Swing when Strike now appears.';
  }
}
function transmit(obj) {
  if (state !== 'connected' || !channel?.open) return false;
  try {
    channel.send(obj);
    return true;
  } catch {
    retry(generation);
    return false;
  }
}
function send(type, payload = {}) {
  return transmit({ type, seq: ++seq, ...payload });
}
function ping() {
  transmit({ type: 'ping', sent: performance.now() });
}
setInterval(() => {
  if (state === 'connected') {
    if (performance.now() - lastPong > 5150) retry(generation);
    else ping();
  }
}, 1100);
$('manual').addEventListener('submit', (e) => {
  e.preventDefault();
  const [r, k, ...rest] = $('manual-code').value.trim().split('.');
  if (rest.length) {
    status('Check the pairing code and try again.');
    return;
  }
  start(r, k);
});
$('disconnect').onclick = () => {
  stop();
  status('Disconnected. Scan a new code or enter one below.');
};
window.addEventListener('pagehide', stop);
const fromRoom = parameters.get('room'),
  fromKey = parameters.get('key');
if (fromRoom && fromKey) {
  if (document.readyState === 'complete') start(fromRoom, fromKey);
  else window.addEventListener('load', () => start(fromRoom, fromKey), { once: true });
}

function indicator(value, immediate = false) {
  aim = value;
  $('pointer').style.left = 50 + aim * 48 + '%';
  const now = performance.now();
  if (!immediate && (now - lastAim < 32 || (channel?.dataChannel?.bufferedAmount || 0) > 16000)) return;
  lastAim = now;
  send('aim', { x: (aim + 1) / 2, y: 0.5 });
}
function showZone() {
  $('aim-zone').value = zoneCount ? 'Zone ' + (zone + 1) + ' of ' + zoneCount : 'Choose a court';
  $('zone-left').disabled = !zoneCount || zone === 0;
  $('zone-right').disabled = !zoneCount || zone === zoneCount - 1;
  if (zoneCount) indicator(((zone + 0.5) * 2) / zoneCount - 1, true);
}
function nearestZone() {
  return Math.max(0, Math.ceil(((aim + 1) * zoneCount) / 2) - 1);
}
function updateAimControls() {
  const buttons = buttonsAim();
  $('aim-method').value = buttons ? 'buttons' : 'tilt';
  $('locked-aim').hidden = !buttons;
  $('recenter').hidden = buttons;
  if (buttons) showZone();
}
$('zone-left').onclick = () => {
  zone--;
  showZone();
};
$('zone-right').onclick = () => {
  zone++;
  showZone();
};
$('aim-method').onchange = () => {
  aimPreference = $('aim-method').value;
  if (!buttonsAim()) resetAim();
  else {
    zone = nearestZone();
    detector.reset();
  }
  updateAimControls();
};
function disarm(text) {
  armed = false;
  detector.reset();
  $('arm').textContent = listening ? 'Arm motion' : 'Enable and arm motion';
  if (text) $('sensor').textContent = text;
}
function arm() {
  armed = true;
  lastSample = performance.now();
  detector.reset();
  $('arm').textContent = 'Disarm motion';
  $('sensor').textContent = 'Motion armed. Hold your phone securely.';
}
$('arm').onclick = async () => {
  if (armed) {
    disarm('Motion disarmed.');
    return;
  }
  if (!window.DeviceMotionEvent && !window.DeviceOrientationEvent) {
    $('sensor').textContent = 'This browser has no motion sensor access. Use Touch.';
    return;
  }
  const button = $('arm');
  button.disabled = true;
  try {
    if (!listening) {
      const sources = [window.DeviceMotionEvent, window.DeviceOrientationEvent].filter(Boolean);
      const replies = await Promise.allSettled(
        sources.map((sensor) =>
          typeof sensor.requestPermission === 'function' ? sensor.requestPermission() : 'granted',
        ),
      );
      if (!replies.some((r) => r.status === 'fulfilled' && r.value === 'granted')) {
        $('sensor').textContent = 'Sensor access denied. Check browser permissions or use Touch.';
        return;
      }
      window.addEventListener('devicemotion', onMotion, { passive: true });
      window.addEventListener('deviceorientation', onOrientation, { passive: true });
      listening = true;
    }
    if (motion && state === 'connected' && !document.hidden) arm();
  } catch {
    $('sensor').textContent = 'Motion access could not start. Use Touch if permissions are unavailable.';
  } finally {
    button.disabled = false;
  }
};
function sample(e, nextPose, at) {
  lastSample = at;
  if (!armed || !motion || document.hidden || state !== 'connected') return;
  if (stage !== 'incoming' && !$('practice').open) return;
  detector.feed({
    time: at,
    aim,
    screen: screenAngle(),
    sensitivity: Number($('sensitivity').value),
    gentle,
    orientation: nextPose,
    event: e,
  });
}
function onMotion(e) {
  const names = ['x', 'y', 'z'],
    has = (v, axes) => v && axes.some((k) => Number.isFinite(v[k]));
  if (
    !has(e.acceleration, names) &&
    !has(e.accelerationIncludingGravity, names) &&
    !has(e.rotationRate, ['alpha', 'beta', 'gamma'])
  )
    return;
  const now = performance.now();
  lastMotion = now;
  sample(e, pose, now);
}
function onOrientation(e) {
  const current = orientation(e);
  if (!current) return;
  pose = current;
  const now = performance.now();
  if (!zero) zero = pose.slice();
  if (armed && motion && !buttonsAim() && !detector.candidate && now - lastShot > 285) {
    const wanted = relativeAim(pose, zero, screenAngle());
    indicator(aim * 0.64 + wanted * 0.36);
  }
  if (now - lastMotion > 180) sample(null, pose, now);
}
function showShot(shot) {
  $('swing-power').value = shot.power;
  const name = shot.stroke.charAt(0).toUpperCase() + shot.stroke.slice(1);
  const message = name + ' · ' + Math.round(shot.power * 100) + '% power';
  $('last-shot').textContent = $('practice').open ? message + ' · Practice' : message;
}
function startMotionSwing(shot) {
  motionGesture = null;
  lastShot = performance.now();
  $('swing-power').value = shot.power;
  $('last-shot').textContent = 'Swing detected';
  if ($('practice').open || !swingUpdates || stage !== 'incoming') return;
  const gesture = seq + 1;
  if (send('swing-start', { ...shot, latency: rtt })) motionGesture = gesture;
}
function finishMotionSwing(shot) {
  if (state !== 'connected' || document.hidden) return;
  if ($('practice').open) {
    showShot(shot);
  } else if (!swingUpdates) {
    sendSwing(shot);
  } else if (motionGesture !== null) {
    const gesture = motionGesture;
    motionGesture = null;
    const { power, spin, stroke } = shot;
    if (send('swing-power', { gesture, power, spin, stroke })) showShot(shot);
  }
}
function sendSwing(shot) {
  if (state !== 'connected' || document.hidden) return;
  if (stage === 'incoming' && send('swing', { ...shot, latency: rtt })) showShot(shot);
  else $('last-shot').textContent = 'Wait for the incoming ball.';
}
function resetAim() {
  zero = pose?.slice() || null;
  detector.reset();
  $('touch-aim').value = '0';
  lastAim = -Infinity;
  indicator(0);
  send('recenter');
  if (motion && !buttonsAim())
    $('sensor').textContent = armed
      ? 'Aim calibrated. Motion armed.'
      : 'Aim centered. Arm motion when ready.';
}
$('recenter').onclick = resetAim;
$('sensitivity').oninput = () =>
  ($('sensitivity-value').value = Math.round(Number($('sensitivity').value) * 100) + '%');
function selectMotion(value) {
  motion = value;
  if (!value) {
    disarm('Motion is off.');
    $('practice').open = false;
  }
  document.querySelector('.sensor-controls').hidden = !value;
  $('touch-controls').hidden = value;
  $('motion-tab').setAttribute('aria-pressed', value);
  $('touch-tab').setAttribute('aria-pressed', !value);
  if (!buttonsAim()) resetAim();
  updateAimControls();
}
$('motion-tab').onclick = () => selectMotion(true);
$('touch-tab').onclick = () => selectMotion(false);
$('touch-aim').oninput = (e) => indicator(Number(e.target.value));
document.querySelectorAll('[data-shot]').forEach(
  (button) =>
    (button.onclick = () => {
      if (!motion)
        sendSwing({
          x: aim,
          stroke: button.dataset.shot,
          power: button.dataset.shot === 'smash' ? 0.9 : 0.7,
          spin: 0,
          age: 0,
        });
    }),
);
$('practice').addEventListener('toggle', () => detector.reset());
selectMotion(true);
setInterval(() => {
  if (armed && performance.now() - lastSample > 2200) {
    disarm('No motion data received. Try rearming or use Touch.');
  }
}, 850);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && armed) disarm('Motion paused. Arm again to resume.');
});
window.addEventListener('blur', () => {
  if (armed) disarm('Motion paused. Arm again to resume.');
});
screen.orientation?.addEventListener('change', () => {
  if (!buttonsAim()) resetAim();
});
