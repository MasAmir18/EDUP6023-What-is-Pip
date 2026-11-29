const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const wrap = (n) => Math.atan2(Math.sin(n), Math.cos(n));
const rad = Math.PI / 180;
export class BowlingGesture {
  constructor() {
    this.cancel();
  }
  hold(tilt = 0, now = 0) {
    this.phase = 'ready';
    this.anchor = tilt;
    this.started = now;
    this.backSign = 0;
    this.linearSign = 0;
    this.linearMs = 0;
    this.linearBack = false;
    this.peak = 0;
    this.power = 0;
    this.last = null;
    this.releaseTime = 0;
  }
  update({ tilt, accel = 0, angular = 0, now, assisted = true, rotationAxis = 0 }) {
    if (this.phase === 'idle') return;
    const dt = this.last ? clamp((now - this.last.now) / 1000, 0.009, 0.1) : 0.02;
    const speed = this.last ? wrap(tilt - this.last.tilt) / dt : 0;
    const change = wrap(tilt - this.anchor);
    const position = Math.abs(change);
    const minimum = assisted ? 0.1 : 0.17;
    const usefulAccel = assisted ? 0.9 : 1.6;
    this.last = { now, tilt };
    if (this.phase === 'ready') {
      const impulse = Math.abs(accel) > usefulAccel * 1.32 ? Math.sign(accel) : 0;
      this.linearMs = impulse && impulse === this.linearSign ? this.linearMs + dt : 0;
      this.linearSign = impulse;
    }
    const rotationalBack =
      position > minimum || (Math.abs(accel) > usefulAccel && position > minimum * 0.44);
    if (this.phase === 'ready' && (rotationalBack || this.linearMs > 0.058)) {
      this.linearBack = !rotationalBack;
      this.phase = 'back';
      this.backSign = Math.sign(change) || Math.sign(speed) || 1;
      this.peak = position;
      this.backAt = now;
    }
    if (this.phase === 'back') {
      this.peak = Math.max(this.peak, position);
      const returning = this.peak - position;
      const forward =
        speed * this.backSign < -(assisted ? 0.34 : 0.68) || angular * this.backSign < -1.1;
      const rotationReturn = now - this.backAt > 45 && forward && returning > minimum * 0.26;
      const linearReturn =
        this.linearBack && now - this.backAt > 115 && accel * this.linearSign < -usefulAccel * 1.45;
      if (rotationReturn || linearReturn) {
        this.phase = 'forward';
        this.releaseTime = now;
      }
    }
    if (this.phase === 'forward') {
      const strength = Math.max(Math.abs(speed), Math.abs(angular) * 0.6, Math.abs(accel) * 0.24);
      this.power = Math.max(this.power, clamp(0.24 + strength * 0.26, 0.24, 1));
      this.spin = clamp(rotationAxis * 0.32, -1, 1);
      if (now - this.releaseTime < 420 && this.backSign * speed < -0.27) this.releaseTime = now;
    }
  }
  release(now) {
    const shot =
      this.phase === 'forward' &&
      this.last &&
      now - this.last.now < 250 &&
      now - this.releaseTime < 580 &&
      now - this.started < 4800
        ? { power: this.power, spin: this.spin ?? 0 }
        : null;
    this.cancel();
    return shot;
  }
  cancel() {
    this.phase = 'idle';
    this.last = null;
    this.power = 0;
    this.spin = 0;
  }
}

export function orientationVector(alpha, beta, gamma) {
  const a = alpha * rad,
    b = beta * rad,
    g = gamma * rad;
  const x = Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g);
  const y = Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g);
  const z = Math.cos(b) * Math.cos(g);
  return {
    yaw: Math.atan2(y, x),
    pitch: Math.asin(clamp(z, -1, 1)),
    honest: Math.hypot(x, y) > 0.39,
    alpha: a,
    beta: b,
    gamma: g,
  };
}
export function relativeAim(sample, neutral, screen, sensitivity) {
  const yaw =
    sample.honest && neutral.honest
      ? wrap(sample.yaw - neutral.yaw)
      : wrap(sample.alpha - neutral.alpha);
  const side = wrap(sample.gamma - neutral.gamma);
  const amount = yaw * Math.cos(screen) + side * Math.sin(screen) * 0.8;
  const dead = Math.abs(amount) > 0.026 ? amount - Math.sign(amount) * 0.026 : 0;
  return clamp(0.5 + dead * 0.87 * sensitivity, 0.01, 0.99);
}
export const asRadians = (n) => n * rad;
