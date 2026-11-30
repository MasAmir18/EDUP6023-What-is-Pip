const rad = Math.PI / 180;
const angle = (value) => Math.atan2(Math.sin(value), Math.cos(value));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fields = (source, names) => names.map((n) => (Number.isFinite(source?.[n]) ? source[n] : 0));
const POWER_WINDOW_MS = 42;
export function orientation(event) {
  if (![event?.alpha, event?.beta, event?.gamma].some(Number.isFinite)) return null;
  return [event.alpha, event.beta, event.gamma].map((v) => (Number.isFinite(v) ? v * rad : null));
}
export function relativeAim(pose, zero, screen = 0) {
  const haveYaw = pose[0] !== null && zero[0] !== null;
  const yaw = haveYaw ? angle(pose[0] - zero[0]) : 0;
  const roll = angle(pose[2] - zero[2]),
    pitch = angle(pose[1] - zero[1]);
  const raw = haveYaw
    ? yaw + roll * 0.24 * Math.cos(screen) + pitch * 0.24 * Math.sin(screen)
    : roll * Math.cos(screen) + pitch * Math.sin(screen);
  return clamp(Math.sign(raw) * Math.max(0, Math.abs(raw) - 0.04) * 1.66, -1, 1);
}
export class SwingDetector {
  constructor(onStart, onPower) {
    this.onStart = onStart;
    this.onPower = onPower;
    this.reset();
  }
  reset() {
    clearTimeout(this.powerTimer);
    this.cooldown = 0;
    this.gravity = null;
    this.candidate = null;
    this.lastPose = null;
    this.lastTime = null;
  }
  shot(c, time) {
    const stroke =
      Math.abs(c.y) > Math.abs(c.x) * 1.38
        ? c.y < 0
          ? 'smash'
          : 'lob'
        : c.x < 0
          ? 'backhand'
          : 'forehand';
    return {
      x: c.aim,
      power: clamp(0.26 + (c.peak - c.standardGate) * 0.16, 0.26, 1),
      stroke,
      spin: clamp(c.spin * 0.26, -1, 1),
      age: time - c.time,
    };
  }
  finish(time) {
    const c = this.candidate;
    clearTimeout(this.powerTimer);
    this.candidate = null;
    this.cooldown = time + 285;
    this.onPower(this.shot(c, time));
  }
  feed({ time, aim, screen = 0, sensitivity = 1, gentle = false, orientation: pose, event }) {
    const dt = clamp((time - (this.lastTime ?? time - 16)) / 1000, 0.008, 0.085);
    this.lastTime = time;
    let [x, y, z] = fields(event?.acceleration, ['x', 'y', 'z']);
    if (
      !event?.acceleration ||
      ![event.acceleration.x, event.acceleration.y, event.acceleration.z].some(Number.isFinite)
    ) {
      const v = fields(event?.accelerationIncludingGravity, ['x', 'y', 'z']);
      this.gravity ??= v.slice();
      this.gravity = this.gravity.map((n, i) => n + (v[i] - n) * 0.1);
      [x, y, z] = v.map((n, i) => n - this.gravity[i]);
    }
    let [gx, gy, gz] = fields(event?.rotationRate, ['alpha', 'beta', 'gamma']).map((n) => n * rad);
    if (
      pose &&
      this.lastPose &&
      ![event?.rotationRate?.alpha, event?.rotationRate?.beta, event?.rotationRate?.gamma].some(
        Number.isFinite,
      )
    ) {
      [gx, gy, gz] = pose.map((n, i) =>
        n !== null && this.lastPose[i] !== null ? angle(n - this.lastPose[i]) / dt : 0,
      );
    }
    if (pose) this.lastPose = pose;
    const sideways = x * Math.cos(screen) - y * Math.sin(screen) + gx * 0.9 + gz * 0.64;
    const vertical = x * Math.sin(screen) + y * Math.cos(screen) + gy * 0.8;
    const strength = Math.max(Math.hypot(x, y, z) * 0.64, Math.hypot(gx, gy, gz) * 0.94);
    if (time < this.cooldown) return;
    if (this.candidate && this.candidate.confirmedAt === undefined && time - this.candidate.time > 85) {
      this.candidate = null;
    }
    if (!this.candidate) {
      const standardGate = 1.18 / Math.max(0.4, sensitivity);
      const gate = gentle ? standardGate * 0.64 : standardGate;
      if (strength >= gate) {
        this.candidate = {
          aim,
          time,
          peak: strength,
          x: sideways,
          y: vertical,
          spin: gz,
          standardGate,
          gate,
        };
      }
      return;
    }
    const c = this.candidate;
    if (c.confirmedAt !== undefined && time >= c.confirmedAt + POWER_WINDOW_MS) {
      this.finish(c.confirmedAt + POWER_WINDOW_MS);
      return;
    }
    if (strength > c.peak) {
      Object.assign(c, { peak: strength, x: sideways, y: vertical, spin: gz });
    }
    if (c.confirmedAt === undefined) {
      if (strength <= c.gate * 0.53) {
        this.candidate = null;
      } else if (time - c.time >= 6) {
        c.confirmedAt = time;
        c.samples = 0;
        this.powerTimer = setTimeout(() => this.finish(time + POWER_WINDOW_MS), POWER_WINDOW_MS);
        this.onStart(this.shot(c, time));
      }
      return;
    }
    c.samples++;
    if (c.samples >= 2 && time - c.confirmedAt >= 20) this.finish(time);
  }
}
