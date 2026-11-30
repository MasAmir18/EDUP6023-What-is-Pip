import { iceServers } from './network-config.js?v=4';

const PROTOCOL = 1;
const id = () =>
  crypto
    .getRandomValues(new Uint32Array(3))
    .reduce((str, n) => str + n.toString(16).padStart(8, '0'), '');
export const makePeer = () =>
  new globalThis.Peer(iceServers.length ? { config: { iceServers, sdpSemantics: 'unified-plan' } } : {});
export const sessionPattern = /^[a-f0-9]{24}$/;
export const freshToken = id;

function swingSample(msg) {
  if (
    !Number.isFinite(msg.power) ||
    !Number.isFinite(msg.spin) ||
    !['forehand', 'backhand', 'lob', 'smash'].includes(msg.stroke)
  )
    return null;
  return {
    power: Math.min(1, Math.max(0, msg.power)),
    spin: Math.min(1, Math.max(-1, msg.spin)),
    stroke: msg.stroke,
  };
}

export class HostLink {
  constructor(
    update,
    input,
    controllerURL = new URL('../controller.html', import.meta.url),
    shotReplies = false,
    acceptSwings = false,
  ) {
    this.update = update;
    this.input = input;
    this.controllerURL = controllerURL;
    this.shotReplies = shotReplies;
    this.acceptSwings = acceptSwings;
    this.state = 'idle';
    this.epoch = 0;
    this.monitor = setInterval(() => {
      if (this.active && Date.now() - this.active.last > 5200) this.drop(this.active, false);
    }, 950);
  }
  signal(state, message) {
    this.state = state;
    this.update(state, message);
  }
  start() {
    if (this.peer && ['starting', 'ready', 'connected', 'reconnecting'].includes(this.state)) return;
    this.reset(false);
    if (!globalThis.Peer) {
      this.signal(
        'error',
        'PeerJS is unavailable. Check your internet connection or play with desktop controls.',
      );
      return;
    }
    this.signal('starting', 'Contacting the pairing service…');
    const generation = this.epoch;
    try {
      this.peer = makePeer();
    } catch {
      this.signal('error', 'The pairing service could not start.');
      return;
    }
    this.startTimer = setTimeout(() => {
      if (this.epoch === generation && this.state === 'starting') {
        this.reset(false);
        this.signal('error', 'The pairing service timed out. Try again or use desktop controls.');
      }
    }, 10500);
    this.peer.on('open', (peerId) => {
      if (generation !== this.epoch) return;
      clearTimeout(this.startTimer);
      if (!this.url) {
        this.token = id();
        this.url = new URL(this.controllerURL);
        this.url.searchParams.set('room', peerId);
        this.url.searchParams.set('key', this.token);
      }
      if (!this.active) this.signal('ready', 'Scan the QR code with your phone camera.');
    });
    this.peer.on('connection', (conn) => {
      if (generation !== this.epoch) {
        conn.close();
        return;
      }
      this.accept(conn);
    });
    this.peer.on('disconnected', () => {
      const peer = this.peer;
      if (generation !== this.epoch || !peer || peer.destroyed) return;
      setTimeout(() => {
        if (generation === this.epoch && peer.disconnected && !peer.destroyed) peer.reconnect();
      }, 1000);
    });
    this.peer.on('error', (error) => {
      if (generation !== this.epoch || this.active) return;
      if (error.type === 'peer-unavailable') return;
      clearTimeout(this.startTimer);
      this.signal('error', 'Pairing service interrupted. Try again or use desktop controls.');
    });
  }
  accept(conn) {
    const client = {
      conn,
      last: Date.now(),
      sequence: 0,
      draw: null,
      authed: false,
      generation: this.epoch,
    };
    const timeout = setTimeout(() => {
      if (!client.authed) conn.close();
    }, 6500);
    conn.on('data', (msg) => {
      if (client.generation !== this.epoch || !msg || typeof msg !== 'object') return;
      if (!client.authed) {
        if (
          msg.type !== 'hello' ||
          msg.version !== PROTOCOL ||
          msg.token !== this.token ||
          typeof msg.client !== 'string' ||
          !sessionPattern.test(msg.client) ||
          this.active
        ) {
          if (conn.open) conn.send({ type: 'reject' });
          setTimeout(() => conn.close(), 250);
          return;
        }
        clearTimeout(timeout);
        client.authed = true;
        client.last = Date.now();
        this.active = client;
        conn.send({ type: 'welcome', version: PROTOCOL });
        this.signal('connected', 'Phone paired. Calibrate or switch to touch aiming on your phone.');
        return;
      }
      if (this.active !== client) return;
      client.last = Date.now();
      if (msg.type === 'ping') {
        conn.send({ type: 'pong', sent: msg.sent });
        return;
      }
      if (msg.type === 'bye') {
        this.drop(client, true);
        return;
      }
      if (!Number.isSafeInteger(msg.seq) || msg.seq <= client.sequence) return;
      client.sequence = msg.seq;
      const lane = Number.isInteger(msg.lane) && msg.lane >= 0 && msg.lane < 4 ? msg.lane : null;
      const spot = Number.isInteger(msg.spot) && msg.spot >= 0 && msg.spot <= 4 ? msg.spot : null;
      if (msg.type === 'aim' && Number.isFinite(msg.x) && Number.isFinite(msg.y)) {
        this.input('aim', {
          x: Math.min(0.99, Math.max(0.01, msg.x)),
          y: Math.min(0.99, Math.max(0.01, msg.y)),
          ...(Object.prototype.hasOwnProperty.call(msg, 'lane') ? { lane } : {}),
          ...(this.shotReplies ? { spot } : {}),
        });
      } else if (msg.type === 'draw' && client.draw === null) {
        client.draw = msg.seq;
        const draw = this.shotReplies
          ? { draw: msg.seq, lane, spot }
          : lane === null
            ? undefined
            : { lane };
        this.input('draw', draw);
      } else if ((msg.type === 'release' || msg.type === 'cancel') && client.draw === msg.draw) {
        client.draw = null;
        const shot =
          Number.isFinite(msg.power) && Number.isFinite(msg.spin)
            ? { power: Math.min(1, Math.max(0, msg.power)), spin: Math.min(1, Math.max(-1, msg.spin)) }
            : undefined;
        this.input(msg.type, this.shotReplies ? { draw: msg.draw, shot } : shot);
      } else if (this.acceptSwings && (msg.type === 'swing' || msg.type === 'swing-start')) {
        const sample = swingSample(msg);
        if (
          !sample ||
          ![msg.x, msg.age, msg.latency].every(Number.isFinite) ||
          msg.age < 0 ||
          msg.age > 360 ||
          msg.latency < 0
        )
          return;
        this.input('swing', {
          ...sample,
          aim: Math.min(1, Math.max(-1, msg.x)),
          latency: Math.min(0.15, (msg.age + msg.latency / 2) / 1000),
          ...(msg.type === 'swing-start' ? { gesture: msg.seq } : {}),
        });
      } else if (this.acceptSwings && msg.type === 'swing-power') {
        const sample = swingSample(msg);
        if (!sample || !Number.isSafeInteger(msg.gesture) || msg.gesture < 1 || msg.gesture >= msg.seq)
          return;
        this.input('swing-power', { ...sample, gesture: msg.gesture });
      } else if (msg.type === 'recenter') {
        this.input('recenter');
      }
    });
    conn.on('close', () => {
      clearTimeout(timeout);
      this.drop(client, false);
    });
    conn.on('error', () => this.drop(client, false));
  }
  event(type, value) {
    if (this.active?.conn.open) {
      try {
        this.active.conn.send({ type, value });
      } catch {
        this.drop(this.active, false);
      }
    }
  }
  drop(client, explicit) {
    if (this.active !== client) return;
    this.active = null;
    client.conn.close();
    this.input(explicit ? 'disconnect' : 'lost');
    this.signal(
      explicit ? 'ready' : 'reconnecting',
      explicit
        ? 'Phone disconnected. Scan the code to connect again.'
        : 'Phone connection lost. Reconnecting…',
    );
  }
  reset(notify = true) {
    const wasActive = Boolean(this.active);
    const old = this.peer;
    this.epoch++;
    this.active = null;
    this.peer = null;
    this.url = null;
    this.token = null;
    clearTimeout(this.startTimer);
    old?.destroy();
    if (wasActive && notify) this.input('disconnect');
    this.signal('idle', 'Phone is optional. Mouse and keyboard are ready.');
  }
}
export { PROTOCOL };
