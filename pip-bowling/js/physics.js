import * as C from 'https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js';

export const CENTERS = [-4.65, -1.55, 1.55, 4.65];
export const GATE_Z = -20;
export const PIN_Z = -23.25;
export const BALL_RADIUS = 0.27;
export const PIN_HEIGHT = 0.76;
export const PIN_RADIUS = 0.125;
import { releaseOffset } from './placement.js?v=5';
const STEP = 1 / 120;
const vec = (x = 0, y = 0, z = 0) => new C.Vec3(x, y, z);

export class BowlingPhysics {
  constructor(course, bonus = false) {
    this.course = course;
    this.bonus = bonus;
    this.world = new C.World({ gravity: vec(0, -9.81, 0), allowSleep: true });
    this.world.broadphase = new C.SAPBroadphase(this.world);
    this.world.solver.iterations = 11;
    this.world.defaultContactMaterial.friction = 0.2;
    this.world.defaultContactMaterial.restitution = 0.08;
    this.bodies = [];
    this.ball = null;
    this.pins = [];
    this.obstacles = [];
    this.runtime = 0;
    this.placed = false;
    this.contact = null;
    this.ground = this.staticBox(0, -0.2, -13, 7.6, 0.2, 20);
    this.staticBox(0, 0.2, -30, 7.6, 0.42, 0.2);
    if (course.ramp) {
      const ramp = this.staticBox(0, -0.03, -12.7, 6.2, 0.08, 1.1);
      ramp.quaternion.setFromEuler(0.075, 0, 0);
    }
    if (course.obstacle && !bonus) {
      for (let i = 0; i < (course.laneWidth < 1.2 ? 2 : 1); i++) {
        const body = new C.Body({ type: C.Body.KINEMATIC });
        body.addShape(new C.Box(vec(0.32, 0.38, 0.15)));
        body.position.set(0, 0.38, -12.1 - i * 3.9);
        this.world.addBody(body);
        this.obstacles.push({ body, baseZ: body.position.z, phase: 1.4 + i * 2.6 });
      }
    }
    this.makePins();
  }
  staticBox(x, y, z, w, h, d) {
    const body = new C.Body({ mass: 0, position: vec(x, y, z) });
    body.addShape(new C.Box(vec(w, h, d)));
    this.world.addBody(body);
    return body;
  }
  laneCenter(i, z = GATE_Z) {
    const bend = this.course.bend ?? 0;
    return CENTERS[i] + bend * Math.sin(Math.max(0, -z - 14) * 0.22) * (i % 2 ? 1 : -1);
  }
  makePins() {
    for (let lane = 0; lane < 4; lane++) {
      const center = this.laneCenter(lane, PIN_Z);
      const count = this.bonus ? 25 : 10;
      for (let i = 0, row = 0, j = 0; i < count; i++) {
        const bonusRow = Math.floor(i / 5);
        const x = center + (this.bonus ? (i % 5) - 2 : j - row / 2) * 0.34;
        const z = PIN_Z - (this.bonus ? bonusRow : row) * 0.34;
        const body = new C.Body({
          mass: 1.4,
          position: vec(x, 0.36, z),
          linearDamping: 0.2,
          angularDamping: 0.32,
          sleepSpeedLimit: 0.13,
          sleepTimeLimit: 0.28,
        });
        body.addShape(new C.Cylinder(0.099, 0.107, 0.29, 9), vec(0, -0.205, 0));
        body.addShape(new C.Sphere(0.124), vec(0, -0.027, 0));
        body.addShape(new C.Sphere(0.077), vec(0, 0.198, 0));
        body.addShape(new C.Sphere(0.086), vec(0, 0.293, 0));
        this.world.addBody(body);
        this.pins.push({ body, lane, x, z });
        body.sleep();
        if (++j > row) {
          ++row;
          j = 0;
        }
      }
    }
  }
  roll(aim, power, spin, assistance, lane = null, spot = 2) {
    if (this.ball) this.world.removeBody(this.ball);
    this.lockedLane = Number.isInteger(lane) && lane >= 0 && lane < CENTERS.length ? lane : null;
    const locked = this.lockedLane !== null;
    this.releaseSpot = spot;
    const startX = locked ? this.releaseX(lane, spot, -0.8) : aim * 1.15;
    const targetX = aim * (assistance ? 6.52 : 7.18);
    const speed = 12 + power * 9;
    const lateral = locked ? 0 : ((targetX - startX) * speed) / 19.1 - (assistance ? spin * 0.76 : 0);
    if (locked) spin = 0;
    const body = new C.Body({
      mass: locked ? 3.5 : 6.6,
      position: vec(startX, BALL_RADIUS + 0.027, -0.8),
      linearDamping: 0.065,
      angularDamping: 0.026,
      allowSleep: false,
    });
    body.addShape(new C.Sphere(BALL_RADIUS));
    body.velocity.set(lateral, 0, -speed);
    body.angularVelocity.set(-speed / BALL_RADIUS, spin * 26, -lateral / BALL_RADIUS);
    body.addEventListener('collide', (event) => {
      if (!this.contact && this.pins.some((pin) => pin.body === event.body)) {
        this.contact = this.runtime;
      }
    });
    this.world.addBody(body);
    this.ball = body;
    this.ballLane = null;
    this.gateCrossed = false;
    this.runtime = 0;
    this.finishAt = Infinity;
    this.contact = null;
    this.accumulator = 0;
    this.spin = spin;
    this.before = this.fallen();
    this.beforeByLane = CENTERS.map((_, i) => this.fallen(i));
    return body;
  }
  moveObstacles(elapsed) {
    for (const o of this.obstacles) {
      const phase = elapsed * (this.course.laneWidth < 1.2 ? 1.02 : 0.83) + o.phase;
      o.body.velocity.x = Math.cos(phase) * 4.55 * (this.course.laneWidth < 1.2 ? 1.02 : 0.83);
      o.body.position.x = Math.sin(phase) * 4.55;
      o.body.aabbNeedsUpdate = true;
    }
  }
  releaseX(lane, spot, z) {
    return this.laneCenter(lane, z) + releaseOffset(this.course.laneWidth, spot);
  }
  isFallen(pin) {
    if (pin.knockedDown) return true;
    const up = pin.body.quaternion.vmult(vec(0, 1, 0));
    const p = pin.body.position;
    return up.y < 0.7 || p.y < 0.22 || Math.abs(p.x - pin.x) > 0.62 || Math.abs(p.z - pin.z) > 0.76;
  }
  fallen(lane) {
    return this.pins.filter((pin) => (lane === undefined || pin.lane === lane) && this.isFallen(pin))
      .length;
  }
  sweepPins() {
    for (const pin of this.pins) {
      if (!pin.knockedDown && this.isFallen(pin)) {
        pin.knockedDown = true;
        this.world.removeBody(pin.body);
      }
    }
  }
  keepInLane(body, previousZ) {
    const center = this.laneCenter(this.lockedLane, body.position.z);
    const shift = center - this.laneCenter(this.lockedLane, previousZ);
    const offset = body.position.x + shift - center;
    const limit = this.course.laneWidth - BALL_RADIUS - 0.025;
    body.position.x = center + Math.min(limit, Math.max(-limit, offset));
    if (Math.abs(offset) > limit && body.velocity.x * offset > 0) body.velocity.x *= -0.18;
    body.aabbNeedsUpdate = true;
  }
  tick(delta, elapsed) {
    this.moveObstacles(elapsed);
    if (!this.ball) return null;
    this.accumulator += Math.min(0.25, delta);
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP;
      const body = this.ball,
        old = body.position.clone();
      if (body.position.z > PIN_Z + 1) body.force.x += this.spin * body.mass * 1.47;
      this.world.step(STEP);
      if (this.lockedLane !== null) this.keepInLane(body, old.z);
      this.runtime += STEP;
      const p = body.position;
      if (!this.gateCrossed && old.z > GATE_Z && p.z <= GATE_Z) {
        this.gateCrossed = true;
        const x = old.x + ((p.x - old.x) * (GATE_Z - old.z)) / (p.z - old.z);
        this.ballLane = CENTERS.findIndex(
          (_, i) => Math.abs(x - this.laneCenter(i)) <= this.course.laneWidth,
        );
        if (this.ballLane < 0) this.finishAt = Math.min(this.finishAt, this.runtime + 0.65);
      }
      if (this.contact !== null) this.finishAt = Math.min(this.finishAt, this.contact + 1.6);
      if (
        Math.abs(p.x) > 7.55 ||
        p.y < -0.35 ||
        p.z < -29.6 ||
        (this.runtime > 2.25 && body.velocity.length() < 0.48)
      ) {
        this.finishAt = Math.min(this.finishAt, this.runtime + 0.55);
      }
      if (this.runtime >= Math.min(5.8, this.finishAt)) {
        const lane = this.ballLane ?? -1;
        const fallen = this.fallen(),
          laneFallen = lane < 0 ? 0 : this.fallen(lane);
        this.world.removeBody(body);
        this.ball = null;
        return {
          lane,
          fallen,
          laneFallen,
          laneAdded: lane < 0 ? 0 : Math.max(0, laneFallen - this.beforeByLane[lane]),
          added: Math.max(0, fallen - this.before),
          hit: this.contact !== null,
        };
      }
    }
    return null;
  }
}
