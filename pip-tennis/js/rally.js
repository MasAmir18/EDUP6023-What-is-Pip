export const WIDTH = 5.3,
  DEPTH = 11.7,
  NET = 0.92,
  RADIUS = 0.125;
const GRAVITY = 13,
  STEP = 1 / 120;
const POWER_GRACE = 0.06;
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const approach = (value, goal, difference) => value + clamp(goal - value, -difference, difference);

export function targetZone(x, z, count) {
  if (x < -WIDTH || x >= WIDTH || z < -DEPTH || z > -0.43) return -1;
  return Math.min(count - 1, Math.floor(((x + WIDTH) / (2 * WIDTH)) * count));
}
export function makeBall(from, to, duration, spin = 0) {
  const x = from.x,
    y = from.y,
    z = from.z;
  return {
    x,
    y,
    z,
    vx: (to.x - x) / duration - (spin * 0.47 * duration) / 2,
    vy: (RADIUS - y) / duration + (GRAVITY * duration) / 2,
    vz: (to.z - z) / duration,
    spin,
    bounces: 0,
  };
}
export function stepBall(ball, dt) {
  const old = { x: ball.x, y: ball.y, z: ball.z };
  const sideways = ball.spin * 0.47;
  ball.x += ball.vx * dt + (sideways * dt * dt) / 2;
  ball.z += ball.vz * dt;
  ball.y += ball.vy * dt - (GRAVITY * dt * dt) / 2;
  ball.vx += sideways * dt;
  ball.vy -= GRAVITY * dt;
  if (old.z * ball.z <= 0 && old.z !== ball.z) {
    const f = old.z / (old.z - ball.z),
      y = old.y + (ball.y - old.y) * f,
      x = old.x + (ball.x - old.x) * f;
    if (Math.abs(x) < 6.1 && y < NET + RADIUS) {
      ball.x = x;
      ball.y = y;
      ball.z = 0;
      return { kind: 'net', x, y, z: 0 };
    }
  }
  if (ball.y <= RADIUS && ball.vy < 0) {
    const f = clamp((old.y - RADIUS) / Math.max(0.0001, old.y - ball.y), 0, 1);
    const x = old.x + (ball.x - old.x) * f,
      z = old.z + (ball.z - old.z) * f;
    ball.y = RADIUS + (RADIUS - ball.y) * 0.62;
    ball.vy = -ball.vy * 0.62;
    ball.vz *= 0.91;
    ball.vx *= 0.88;
    ball.bounces++;
    return { kind: 'bounce', x, y: RADIUS, z, number: ball.bounces };
  }
  return null;
}
export function intercept(ball, z) {
  const t = clamp((z - ball.z) / (ball.vz || 0.001), 0, 2.2);
  return ball.x + ball.vx * t + ball.spin * 0.235 * t * t;
}

export class Rally {
  constructor(court, mode, settings, listener, random = Math.random) {
    Object.assign(this, { court, mode, settings, listener, random });
    this.pip = { x: 0, z: 8.6 };
    this.ai = { x: 0, z: -8.8 };
    this.time = 0;
    this.accumulator = 0;
    this.phase = 'prepare';
    this.due = 1.65;
    this.chain = 0;
    this.ball = null;
    this.pending = null;
    this.readAfter = 0;
  }
  swing(input) {
    if (this.phase !== 'incoming' || this.pending) return false;
    const latency = clamp(input.latency || 0, 0, 0.15);
    const t = this.time - latency;
    if (t < this.deliveredAt) return false;
    const onsetZ = this.ball.z - this.ball.vz * latency;
    if (onsetZ > this.pip.z + this.contactReach) {
      this.listener('timing', { label: 'Late' });
      return false;
    }
    this.pending = {
      ...input,
      t,
      onsetZ,
      powerUntil: input.gesture === undefined ? this.time : this.time + POWER_GRACE,
    };
    return true;
  }
  refineSwing({ gesture, power, spin, stroke }) {
    const pending = this.pending;
    if (!pending || gesture !== pending.gesture || this.time >= pending.powerUntil) return;
    Object.assign(pending, { power, spin, stroke, powerUntil: this.time });
  }
  get contactReach() {
    return this.mode.window * 1.45 * (this.settings.assist ? 1.2 : 1);
  }
  withinWindow(z) {
    return (
      this.ball &&
      this.phase === 'incoming' &&
      Math.abs(z - this.pip.z) < this.contactReach &&
      (this.mode.gentle || this.ball.y > 0.16) &&
      this.ball.y < 3.5
    );
  }
  get hitWindow() {
    return this.ball && this.withinWindow(this.ball.z);
  }
  get timing() {
    if (!this.ball || this.phase !== 'incoming') return 0;
    return clamp(1 - Math.abs(this.ball.z - this.pip.z) / (this.mode.window * 2.4), 0, 1);
  }
  prepare(delay = 1.25) {
    this.phase = 'prepare';
    this.due = this.time + delay;
    this.ball = null;
    this.pending = null;
    this.chain = 0;
  }
  serve(returning = false) {
    const pace = this.court.pace * this.mode.pace * this.settings.speed;
    const type = returning && this.court.pace > 1.1 && this.random() < 0.33 ? 'lob' : 'forehand';
    const tx = (this.random() - 0.5) * (this.court.zones === 3 ? 4.1 : 7.7);
    const from = returning ? { ...this.ball } : { x: this.ai.x, y: 2.35, z: this.ai.z };
    this.ball = makeBall(
      from,
      { x: tx, z: 5.65 + this.random() * 1.3 },
      (type === 'lob' ? 1.95 : 1.62) / pace,
    );
    this.phase = 'incoming';
    this.pending = null;
    this.deliveredAt = this.time;
    this.listener('ai', { type: returning ? type : 'serve' });
  }
  contact(input) {
    const b = this.ball;
    const timing = clamp(1 - Math.abs(input.onsetZ - this.pip.z) / (2.65 * this.mode.window), 0, 1);
    const type = input.stroke === 'smash' && b.y < 1.12 ? 'forehand' : input.stroke;
    const power = clamp(input.power * 0.8 + timing * 0.14 + Math.abs(b.vz) * 0.008, 0, 1);
    const assistance = this.settings.assist ? 0.53 : 1.12;
    const error = (this.random() - 0.5) * (1 - timing) * this.mode.precision * assistance;
    const bias = type === 'backhand' ? -0.109 : type === 'forehand' ? 0.109 : 0;
    const x = input.aim * (WIDTH + 0.2) + error + bias;
    const z = type === 'lob' ? -8.6 - power * 2.1 : -5.75 - power * 4.4;
    const minimum = type === 'lob' ? 1.62 : type === 'smash' ? 0.93 : 1.15;
    const duration = Math.max(minimum, 1.48 - power * 0.28 + (type === 'lob' ? 0.4 : 0));
    this.ball = makeBall(b, { x, z }, duration, clamp(input.spin || 0, -1, 1));
    this.aiDepth = clamp(z + this.ball.vz * 0.18, -11.9, -5.1);
    this.phase = 'outgoing';
    this.pending = null;
    this.chain++;
    this.graded = false;
    this.contactInfo = { type, power, timing, chain: this.chain };
    this.listener('hit', { ...this.contactInfo, windup: input.windup });
  }
  miss(reason) {
    this.listener('miss', { reason, chain: this.chain });
    this.prepare(1.15);
  }
  fixed(dt) {
    this.time += dt;
    if (this.phase === 'prepare') {
      this.pip.x = approach(this.pip.x, 0, dt * 5);
      this.ai.x = approach(this.ai.x, 0, dt * 3);
      this.ai.z = approach(this.ai.z, -8.8, dt * 3);
      if (this.time >= this.due) this.serve();
      return;
    }
    const b = this.ball;
    if (this.phase === 'incoming') {
      const pending = this.pending;
      if (pending?.windup !== undefined) {
        if (this.time >= pending.powerUntil) this.contact(pending);
        return;
      }
      const wanted = clamp(intercept(b, this.pip.z), -5.05, 5.05);
      this.pip.x = approach(this.pip.x, wanted, dt * 8.5);
      this.ai.x = approach(this.ai.x, 0, dt * 2.7);
      this.ai.z = approach(this.ai.z, -8.8, dt * 2.7);
      const buffer = (this.mode.gentle ? 0.72 : 0.42) + (this.settings.assist ? 0.13 : 0);
      if (this.pending && this.time - this.pending.t > buffer) {
        this.pending = null;
        this.listener('timing', { label: 'Early' });
      }
      // A delayed phone event can still make contact just past the display's timing window.
      const inReach =
        this.pending &&
        (this.hitWindow ||
          (b.z > this.pip.z &&
            b.z < this.pip.z + this.contactReach + 0.85 &&
            this.withinWindow(this.pending.onsetZ)));
      if (inReach && Math.abs(b.x - this.pip.x) < 1.72) {
        if (this.time < pending.powerUntil) {
          pending.windup = this.time;
          this.listener('windup', { type: pending.stroke });
        } else this.contact(pending);
        return;
      }
      const missReach = this.mode.gentle ? Math.max(2.05, this.contactReach + 0.25) : 2.05;
      if (b.z > this.pip.z + missReach || b.bounces > 1) {
        this.miss('Missed return');
        return;
      }
    } else {
      const speed = 3.2 + this.court.skill * this.mode.ai * 3.4;
      this.ai.z = approach(this.ai.z, this.aiDepth, dt * speed * 0.76);
      this.ai.x = approach(this.ai.x, clamp(intercept(b, this.ai.z), -5.15, 5.15), dt * speed);
      this.pip.x = approach(this.pip.x, this.pip.x * 0.93, dt * 2.2);
      if (
        this.graded &&
        b.vz < 0 &&
        Math.abs(b.z - this.ai.z) < 1.8 &&
        Math.abs(b.x - this.ai.x) < 1.42 &&
        b.y > 0.18 &&
        b.y < 2.95 &&
        this.time - this.scoredAt > 0.21
      ) {
        if (
          this.time >= this.readAfter &&
          this.random() < this.court.skill * this.mode.ai - this.contactInfo.power * 0.17
        ) {
          this.listener('next');
          this.serve(true);
        } else {
          this.listener('next');
          this.prepare(1.2);
        }
        return;
      }
      if (this.graded && (b.z < -DEPTH - 2 || b.bounces > 1)) {
        this.listener('next');
        this.prepare(1.2);
        return;
      }
    }
    const event = stepBall(b, dt);
    if (!event) return;
    if (event.kind === 'net') {
      if (this.phase === 'incoming') this.prepare(0.8);
      else this.miss('Into the net');
      return;
    }
    this.listener('bounce', event);
    if (this.phase === 'outgoing' && !this.graded) {
      const index = targetZone(event.x, event.z, this.court.zones);
      if (index < 0) {
        this.miss('Out of bounds');
        return;
      }
      this.graded = true;
      this.scoredAt = this.time;
      this.listener('answer', { index, ...this.contactInfo, x: event.x, z: event.z });
    }
  }
  update(delta) {
    this.accumulator += Math.min(0.14, delta);
    while (this.accumulator >= STEP) {
      this.fixed(STEP);
      this.accumulator -= STEP;
    }
  }
}
