const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const wrap = (n) => Math.atan2(Math.sin(n), Math.cos(n));
const rad = Math.PI / 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + (a[2] ?? 0) * (b[2] ?? 0);
const unit = (vector, length) => vector.map((value) => value / length);

export class BowlingGesture {
  constructor() {
    this.cancel();
  }
  hold(tilt = 0, now = 0, bank = 0, assisted = true) {
    this.phase = 'ready';
    this.origin = [tilt, bank];
    this.lastAngle = { values: this.origin, at: now };
    this.started = now;
    this.assisted = assisted;
    this.rotationAxis = null;
    this.linearAxis = null;
    this.impulse = null;
    this.peak = 0;
    this.power = 0;
    this.spin = 0;
  }
  update({ tilt, bank = 0, acceleration, accel, angular = 0, now, rotationAxis = 0 }) {
    if (this.phase === 'idle' || now < this.started) return;
    const minimumTilt = this.assisted ? 0.075 : 0.15;
    const minimumAcceleration = this.assisted ? 0.95 : 1.75;
    const linear = acceleration ?? (Number.isFinite(accel) ? [0, 0, accel] : null);
    let speed = 0;
    let forwardRotation = false;
    let forwardAcceleration = false;
    if (Number.isFinite(tilt)) {
      const vector = [wrap(tilt - this.origin[0]), wrap(bank - this.origin[1]) * 0.65];
      const gap = Math.max(0.009, (now - this.lastAngle.at) / 1000);
      const velocity = [
        wrap(tilt - this.lastAngle.values[0]) / gap,
        (wrap(bank - this.lastAngle.values[1]) * 0.65) / gap,
      ];
      this.lastAngle = { values: [tilt, bank], at: now };
      const displacement = Math.hypot(...vector);
      speed = gap <= 0.45 ? Math.hypot(...velocity) : 0;
      if (
        (this.phase === 'ready' || this.phase === 'back') &&
        !this.rotationAxis &&
        displacement >= minimumTilt
      ) {
        this.rotationAxis = unit(vector, displacement);
        this.peak = displacement;
        if (this.phase === 'ready') this.back(now);
      } else if (this.phase === 'back' && this.rotationAxis) {
        const along = dot(vector, this.rotationAxis);
        this.peak = Math.max(this.peak, along);
        const returned = this.peak - along;
        forwardRotation =
          now - this.backAt >= 38 &&
          returned >= minimumTilt * 0.32 &&
          (dot(velocity, this.rotationAxis) < -(this.assisted ? 0.18 : 0.45) ||
            (this.assisted && returned > this.peak * 0.48));
      }
    }
    const accelerationSize = linear ? Math.hypot(...linear) : 0;
    if (linear && this.phase !== 'forward') {
      if (this.phase === 'ready') {
        if (accelerationSize >= minimumAcceleration) {
          const direction = unit(linear, accelerationSize);
          if (!this.impulse || now - this.impulse.at > 135 || dot(direction, this.impulse.axis) < 0.44)
            this.impulse = { axis: direction, at: now, samples: 1 };
          else this.impulse.samples++;
          if (this.impulse.samples >= 2 && now - this.impulse.at >= (this.assisted ? 24 : 42)) {
            this.linearAxis = this.impulse.axis;
            this.back(this.impulse.at);
          }
        } else if (this.impulse && now - this.impulse.at > 90) {
          this.impulse = null;
        }
      } else if (this.linearAxis && now - this.backAt >= 62) {
        forwardAcceleration = dot(linear, this.linearAxis) <= -minimumAcceleration;
      }
    }
    if (forwardRotation || forwardAcceleration) {
      this.phase = 'forward';
      this.releaseTime = now;
    }
    if (this.phase === 'forward') {
      const strength = Math.max(speed, Math.abs(angular) * 0.55, accelerationSize * 0.26);
      this.power = Math.max(this.power, clamp(0.25 + strength * 0.25, 0.25, 1));
      if (rotationAxis) this.spin = clamp(rotationAxis * 0.32, -1, 1);
    }
  }
  back(now) {
    this.phase = 'back';
    this.backAt = now;
  }
  release(now) {
    const shot =
      this.phase === 'forward' &&
      now - this.releaseTime <= (this.assisted ? 1450 : 690) &&
      now - this.started <= 15000
        ? { power: this.power, spin: this.spin }
        : null;
    this.cancel();
    return shot;
  }
  cancel() {
    this.phase = 'idle';
    this.power = 0;
    this.spin = 0;
  }
}

export function sensorVector(source) {
  if (!source) return null;
  const values = [source.x, source.y, source.z];
  return values.some(Number.isFinite)
    ? values.map((value) => (Number.isFinite(value) ? value : 0))
    : null;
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
