import { makePeer, freshToken, sessionPattern, PROTOCOL } from './link.js?v=4';

const $ = (id) => document.getElementById(id);
const status = $('status'),
  controls = $('remote-controls'),
  draw = $('draw'),
  params = new URLSearchParams(location.search);
const client = freshToken(),
  clamp = (n, min, max) => Math.max(min, Math.min(max, n));
let peer,
  conn,
  room,
  key,
  connected = false,
  desired = false,
  retry = 0,
  epoch = 0,
  sequence = 0,
  drawID = null,
  pointer = null,
  drawAt = 0;
let retryTimer,
  readyTimer,
  lastPong = 0,
  x = 0.5,
  y = 0.5,
  mode = 'touch',
  sample = null,
  neutral = null,
  lastSend = 0,
  lastSensor = 0,
  gravity = null;
function message(text) {
  status.textContent = text;
}
function send(type, data = {}) {
  if (!connected || !conn?.open) return null;
  const seq = ++sequence;
  try {
    conn.send({ type, seq, ...data });
    return seq;
  } catch {
    lose(epoch);
    return null;
  }
}
function aim(force = false) {
  $('aim-dot').style.left = x * 100 + '%';
  $('aim-dot').style.top = y * 100 + '%';
  const now = performance.now();
  if ((force || now - lastSend >= 32) && (conn?.dataChannel?.bufferedAmount ?? 0) < 1800) {
    lastSend = now;
    send('aim', { x, y });
  }
}
function stopDraw(type) {
  if (drawID !== null) send(type, { draw: drawID });
  drawID = null;
  pointer = null;
  draw.classList.remove('active');
  $('tension').value = 0;
}
function lose(generation) {
  if (generation !== epoch) return;
  epoch++;
  connected = false;
  stopDraw('cancel');
  draw.disabled = true;
  const previous = conn;
  conn = null;
  previous?.close();
  clearTimeout(readyTimer);
  clearTimeout(retryTimer);
  $('latency').textContent = 'Offline';
  if (!desired) return;
  message('Connection interrupted. Reconnecting… Keep the game and this tab open.');
  if (++retry > 7) {
    desired = false;
    controls.hidden = true;
    $('manual').hidden = false;
    message('Pairing timed out. Scan a fresh QR code or enter the current pairing code.');
    return;
  }
  retryTimer = setTimeout(connect, Math.min(5500, 650 * retry));
}
function connect() {
  if (!desired) return;
  const generation = ++epoch;
  connected = false;
  sequence = 0;
  draw.disabled = true;
  if (!globalThis.Peer) {
    message('PeerJS could not load. Check your internet connection and reload.');
    return;
  }
  try {
    if (!peer || peer.destroyed) peer = makePeer();
  } catch {
    lose(generation);
    return;
  }
  readyTimer = setTimeout(() => lose(generation), 9000);
  function dial() {
    if (generation !== epoch) return;
    conn = peer.connect(room, { reliable: true, serialization: 'json' });
    conn.on('open', () => {
      if (generation === epoch) conn.send({ type: 'hello', version: PROTOCOL, token: key, client });
    });
    conn.on('data', (msg) => {
      if (generation !== epoch || !msg) return;
      if (msg.type === 'reject') {
        desired = false;
        lose(generation);
        controls.hidden = true;
        $('manual').hidden = false;
        message('This code was rejected or another phone is paired. Check the desktop pairing screen.');
      }
      if (msg.type === 'welcome' && msg.version === PROTOCOL) {
        connected = true;
        clearTimeout(readyTimer);
        retry = 0;
        lastPong = Date.now();
        controls.hidden = false;
        $('manual').hidden = true;
        draw.disabled = false;
        $('session').textContent = 'Session ' + room.slice(0, 8);
        $('latency').textContent = 'Paired';
        message('Paired. Use touch or enable motion.');
        send('ping', { sent: performance.now() });
        aim(true);
      }
      if (msg.type === 'pong') {
        lastPong = Date.now();
        $('latency').textContent = Math.round(performance.now() - msg.sent) + ' ms';
      }
      if (msg.type === 'impact' && $('vibrate').checked)
        navigator.vibrate?.(msg.value === 'correct' ? [24, 32, 35] : 22);
      if (msg.type === 'pause') stopDraw('cancel');
    });
    conn.on('close', () => lose(generation));
    conn.on('error', () => lose(generation));
  }
  if (peer.open && !peer.disconnected) dial();
  else {
    peer.once('open', dial);
    if (peer.disconnected && !peer.destroyed) peer.reconnect();
  }
  peer.once('error', (error) => {
    if (error.type !== 'disconnected') lose(generation);
  });
}
setInterval(() => {
  if (connected) {
    if (Date.now() - lastPong > 5400) lose(epoch);
    else send('ping', { sent: performance.now() });
  }
}, 1150);
function begin(nextRoom, nextKey) {
  if (!/^[\w-]{8,100}$/.test(nextRoom) || !sessionPattern.test(nextKey)) {
    message('Enter the full code shown on the game screen.');
    return;
  }
  if (desired) {
    stopDraw('cancel');
    send('bye');
    epoch++;
    clearTimeout(readyTimer);
    clearTimeout(retryTimer);
    conn?.close();
    conn = null;
    connected = false;
  }
  room = nextRoom;
  key = nextKey;
  desired = true;
  retry = 0;
  message('Connecting to the game…');
  connect();
}
$('manual').addEventListener('submit', (e) => {
  e.preventDefault();
  const value = $('code').value.trim();
  if (value.startsWith('https://') || value.startsWith('http://')) {
    try {
      const u = new URL(value);
      begin(u.searchParams.get('room') || '', u.searchParams.get('key') || '');
      return;
    } catch {}
  }
  const [r, k] = value.split('.');
  begin(r || '', k || '');
});
if (params.has('room') && params.has('key')) {
  $('code').value = params.get('room') + '.' + params.get('key');
  begin(params.get('room'), params.get('key'));
}
$('leave').onclick = () => {
  stopDraw('cancel');
  send('bye');
  desired = false;
  connected = false;
  epoch++;
  clearTimeout(retryTimer);
  clearTimeout(readyTimer);
  const old = peer;
  peer = null;
  conn = null;
  setTimeout(() => old?.destroy(), 120);
  controls.hidden = true;
  $('manual').hidden = false;
  draw.disabled = true;
  $('latency').textContent = 'Offline';
  message('Disconnected.');
};
const rad = Math.PI / 180;
const wrap = (n) => Math.atan2(Math.sin(n), Math.cos(n));
function angles(alpha, beta, gamma) {
  const a = alpha * rad,
    b = beta * rad,
    g = gamma * rad;
  // Camera-facing phone vector, projected into room yaw and pitch.
  const vx = Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g);
  const vy = Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g);
  const vz = Math.cos(b) * Math.cos(g);
  // A comfortable pointing pose can have its top edge toward the screen.
  // Use orientation Euler yaw/tilt near the upward-facing singularity.
  return Math.hypot(vx, vy) > 0.46 ? [Math.atan2(vy, vx), Math.asin(clamp(vz, -1, 1)), 1] : [a, b, 0];
}
function screenAngle() {
  return (screen.orientation?.angle ?? window.orientation ?? 0) * rad;
}
function calibrate() {
  if (mode !== 'motion' || !sample || performance.now() - lastSensor > 1500) {
    message('A motion reading is unavailable. Use touch aiming or enable motion.');
    return;
  }
  neutral = {
    alpha: sample.alpha,
    beta: sample.beta,
    gamma: sample.gamma,
    angle: screenAngle(),
    gravity,
  };
  x = y = 0.5;
  aim(true);
  send('recenter');
  message('Calibrated. Tilt gently and hold Draw to shoot.');
}
function orientation(event) {
  if (![event.alpha, event.beta, event.gamma].every(Number.isFinite)) return;
  sample = { alpha: event.alpha, beta: event.beta, gamma: event.gamma };
  lastSensor = performance.now();
  if (mode !== 'motion') return;
  $('sensor').textContent = 'Motion available';
  if (!neutral) return;
  const angle = screenAngle();
  if (Math.abs(wrap(neutral.angle - angle)) > 0.1) {
    neutral = null;
    stopDraw('cancel');
    message('Phone orientation changed. Point at the centre and recalibrate.');
    return;
  }
  const ref = angles(neutral.alpha, neutral.beta, neutral.gamma),
    now = angles(sample.alpha, sample.beta, sample.gamma);
  let dx = ref[2] && now[2] ? wrap(now[0] - ref[0]) : wrap((sample.alpha - neutral.alpha) * rad);
  let dy = ref[2] && now[2] ? now[1] - ref[1] : wrap((sample.beta - neutral.beta) * rad);
  if (gravity && neutral.gravity && Math.abs(dy) < 0.6) {
    const gravityTilt =
      Math.atan2(gravity.y, gravity.z) - Math.atan2(neutral.gravity.y, neutral.gravity.z);
    dy = dy * 0.92 + wrap(gravityTilt) * 0.08;
  }
  const rx = dx * Math.cos(angle) - dy * Math.sin(angle),
    ry = dx * Math.sin(angle) + dy * Math.cos(angle);
  const filter = (n) => (Math.abs(n) < 0.014 ? 0 : n - Math.sign(n) * 0.014);
  const sensitivity = Number($('sensitivity').value);
  const tx = clamp(0.5 + filter(rx) * sensitivity * 1.04 * ($('invert-x').checked ? -1 : 1), 0.01, 0.99);
  const ty = clamp(0.5 - filter(ry) * sensitivity * 1.25 * ($('invert-y').checked ? -1 : 1), 0.01, 0.99);
  x += (tx - x) * 0.29;
  y += (ty - y) * 0.29;
  aim();
}
addEventListener('deviceorientation', orientation, { passive: true });
addEventListener(
  'devicemotion',
  (event) => {
    const g = event.accelerationIncludingGravity;
    if (g && Number.isFinite(g.y) && Number.isFinite(g.z)) gravity = { y: g.y, z: g.z };
  },
  { passive: true },
);
$('motion').onclick = async () => {
  if (!window.DeviceOrientationEvent || !isSecureContext) {
    message('Motion needs a supported mobile browser over HTTPS. Touch aiming is ready.');
    return;
  }
  try {
    const requests = [];
    if (typeof DeviceOrientationEvent.requestPermission === 'function')
      requests.push(DeviceOrientationEvent.requestPermission());
    if (typeof window.DeviceMotionEvent?.requestPermission === 'function')
      requests.push(DeviceMotionEvent.requestPermission());
    const [orientationGrant] = await Promise.all(requests);
    if (orientationGrant === 'denied') {
      message('Motion permission was denied. Touch aiming is ready.');
      return;
    }
    mode = 'motion';
    neutral = null;
    $('instruction').textContent =
      'Point your phone at the centre of the laptop screen, then tap Calibrate.';
    $('sensor').textContent = 'Checking sensors…';
    message('Point the phone and tap Calibrate.');
    setTimeout(() => {
      if (mode === 'motion' && performance.now() - lastSensor > 1300) {
        mode = 'touch';
        $('sensor').textContent = 'Touch aiming · drag here';
        $('instruction').textContent = 'Drag across the preview to aim.';
        message('No orientation readings arrived. Check browser motion permissions or use touch.');
      }
    }, 1500);
  } catch {
    message('Motion permission was unavailable. Touch aiming is ready.');
  }
};
$('calibrate').onclick = calibrate;
$('touch').onclick = () => {
  stopDraw('cancel');
  mode = 'touch';
  neutral = null;
  $('sensor').textContent = 'Touch aiming · drag here';
  $('instruction').textContent = 'Drag across the preview to aim.';
  message('Touch aiming enabled.');
};
const preview = $('preview');
function touchAim(event) {
  const r = preview.getBoundingClientRect();
  x = clamp((event.clientX - r.left) / r.width, 0.01, 0.99);
  y = clamp((event.clientY - r.top) / r.height, 0.01, 0.99);
  aim();
}
preview.onpointerdown = (event) => {
  if (mode === 'touch') {
    preview.setPointerCapture(event.pointerId);
    touchAim(event);
  }
};
preview.onpointermove = (event) => {
  if (mode === 'touch' && preview.hasPointerCapture(event.pointerId)) touchAim(event);
};
preview.onpointerup = (event) => {
  if (mode === 'touch' && preview.hasPointerCapture(event.pointerId)) {
    touchAim(event);
    aim(true);
  }
};
draw.onpointerdown = (event) => {
  if (!connected || pointer !== null || (mode === 'motion' && !neutral)) return;
  event.preventDefault();
  draw.setPointerCapture(event.pointerId);
  pointer = event.pointerId;
  drawAt = performance.now();
  drawID = send('draw');
  if (drawID !== null) draw.classList.add('active');
};
draw.onpointerup = (event) => {
  if (event.pointerId === pointer) {
    aim(true);
    stopDraw('release');
  }
};
draw.onpointercancel = draw.onlostpointercapture = (event) => {
  if (event.pointerId === pointer) stopDraw('cancel');
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopDraw('cancel');
});
addEventListener('pagehide', () => {
  stopDraw('cancel');
  send('bye');
});
function animate(now) {
  if (drawID !== null) $('tension').value = clamp((now - drawAt) / 850, 0, 1);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
