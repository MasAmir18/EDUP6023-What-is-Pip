import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
import { makePip } from '../../pip-archery/js/world.js?bowling=1';
import { BALL_RADIUS, CENTERS, PIN_Z } from './physics.js?v=5';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const color = (n) => '#' + n.toString(16).padStart(6, '0');
const mat = (c, extra = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.67, ...extra });
const box = new T.BoxGeometry(1, 1, 1),
  round = new T.SphereGeometry(1, 24, 16),
  low = new T.IcosahedronGeometry(1, 1);
const column = new T.CylinderGeometry(1, 1, 1, 12),
  pinShape = new T.LatheGeometry(
    [
      [0, -0.35],
      [0.087, -0.35],
      [0.11, -0.29],
      [0.123, -0.173],
      [0.129, -0.09],
      [0.12, -0.02],
      [0.092, 0.085],
      [0.067, 0.171],
      [0.067, 0.222],
      [0.083, 0.262],
      [0.077, 0.329],
      [0.052, 0.366],
      [0, 0.382],
    ].map(([x, y]) => new T.Vector2(x, y)),
    18,
  );
const stripeShape = new T.CylinderGeometry(0.07, 0.071, 0.052, 19, 1, true);
const woodEdge = mat(0x70432f),
  pinWhite = mat(0xfff6e5, { roughness: 0.24 }),
  red = mat(0xf25158),
  floorMetal = mat(0x243557, { metalness: 0.42 });
function mesh(g, geo, m, x, y, z, w = 1, h = 1, d = 1) {
  const o = new T.Mesh(geo, m);
  o.position.set(x, y, z);
  o.scale.set(w, h, d);
  g.add(o);
  return o;
}
function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function timber() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 512;
  const c = cv.getContext('2d'),
    random = seeded(54);
  c.fillStyle = '#e5b181';
  c.fillRect(0, 0, 256, 512);
  for (let x = 0; x < 256; x += 12) {
    c.fillStyle = ['#e1a774', '#e8b98b', '#edc092', '#d6a676'][Math.floor(random() * 4)];
    c.fillRect(x, 0, 12, 512);
    c.fillStyle = '#a97649';
    c.fillRect(x, 0, 1, 512);
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i % 2 ? '#ffdbac89' : '#b78b63a6';
      c.fillRect(x + random() * 11, random() * 470, 0.5, 8 + random() * 37);
    }
    const y = random() * 512;
    c.fillStyle = '#b38455';
    c.fillRect(x, y, 12, 1);
  }
  const texture = new T.CanvasTexture(cv);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export class Venue {
  constructor(container) {
    this.container = container;
    this.camera = new T.PerspectiveCamera(48, 1, 0.15, 230);
    this.camera.position.set(0, 4.7, 8.8);
    this.scene = new T.Scene();
    this.canvas = document.createElement('canvas');
    container.append(this.canvas);
    const gl = this.canvas.getContext('webgl2', { antialias: true, alpha: false });
    this.context = gl ? null : this.canvas.getContext('2d');
    if (gl) {
      this.renderer = new T.WebGLRenderer({ canvas: this.canvas, context: gl, antialias: true });
      this.renderer.outputColorSpace = T.SRGBColorSpace;
      this.renderer.toneMapping = T.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.18;
      this.renderer.shadowMap.type = T.PCFSoftShadowMap;
      this.pip = makePip();
      this.pip.bow.visible = false;
      this.pip.group.scale.multiplyScalar(0.84);
      this.scene.add(this.pip.group);
      this.sun = new T.DirectionalLight(0xffe9ce, 2.85);
      this.sun.position.set(-12, 24, 10);
      this.sun.target.position.z = -11;
      this.sun.castShadow = true;
      Object.assign(this.sun.shadow.camera, {
        left: -16,
        right: 16,
        top: 20,
        bottom: -26,
        near: 1,
        far: 68,
      });
      this.sun.shadow.mapSize.set(1024, 1024);
      this.sun.shadow.normalBias = 0.035;
      this.ambient = new T.HemisphereLight(0xe9fbff, 0x8c6258, 2.6);
      this.scene.add(this.sun, this.sun.target, this.ambient);
      this.texture = timber();
      this.ballMat = mat(0x32ccff, { roughness: 0.17, metalness: 0.33 });
      this.ball = mesh(this.scene, round, this.ballMat, 0, 0, 0, BALL_RADIUS, BALL_RADIUS, BALL_RADIUS);
      this.ball.castShadow = true;
      this.trophy = new T.Group();
      this.scene.add(this.trophy);
      this.trophy.visible = false;
      const gold = mat(0xf6ba43, { metalness: 0.56, roughness: 0.31 });
      const cup = new T.LatheGeometry(
        [
          [0.18, 0],
          [0.18, 0.12],
          [0.08, 0.16],
          [0.095, 0.4],
          [0.22, 0.46],
          [0.34, 0.66],
          [0.38, 0.85],
          [0.31, 0.86],
          [0.25, 0.61],
        ].map(([x, y]) => new T.Vector2(x, y)),
        30,
      );
      mesh(this.trophy, cup, gold, 0, 0, 0);
      mesh(this.trophy, box, woodEdge, 0, -0.05, 0, 0.56, 0.11, 0.44);
      for (const side of [-1, 1])
        mesh(
          this.trophy,
          new T.TorusGeometry(0.2, 0.031, 8, 22),
          gold,
          side * 0.36,
          0.63,
          0,
          0.81,
          1,
          1,
        );
      const seams = mesh(this.ball, new T.TorusGeometry(0.997, 0.016, 8, 35), mat(0xecfdff), 0, 0, 0);
      seams.rotation.x = Math.PI * 0.32;
      for (let i = 0; i < 3; i++)
        mesh(
          this.ball,
          round,
          mat(0x15314b),
          0.22 + i * 0.2,
          0.55 - (i % 2) * 0.12,
          0.79 - i * 0.07,
          0.087,
          0.087,
          0.087,
        );
      this.guide = new T.Line(
        new T.BufferGeometry().setFromPoints(Array.from({ length: 12 }, () => V())),
        new T.LineDashedMaterial({
          color: 0xe9ffff,
          dashSize: 0.19,
          gapSize: 0.23,
          transparent: true,
          opacity: 0.82,
        }),
      );
      this.guide.frustumCulled = false;
      this.scene.add(this.guide);
      this.releaseRing = new T.Mesh(
        new T.RingGeometry(0.13, 0.23, 30),
        new T.MeshBasicMaterial({ color: 0x85ffe6, side: T.DoubleSide }),
      );
      this.releaseRing.rotation.x = -Math.PI / 2;
      this.scene.add(this.releaseRing);
    }
    this.quality('medium');
    addEventListener('resize', () => this.resize());
  }
  quality(mode) {
    this.scale = Math.min(devicePixelRatio, mode === 'high' ? 1.75 : mode === 'medium' ? 1.25 : 1);
    if (this.renderer) this.renderer.shadowMap.enabled = mode !== 'low';
    this.resize();
  }
  resize() {
    this.w = Math.max(1, this.container.clientWidth);
    this.h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    if (this.renderer) {
      this.renderer.setPixelRatio(this.scale);
      this.renderer.setSize(this.w, this.h, false);
    } else if (this.context) {
      this.canvas.width = Math.round(this.w * this.scale);
      this.canvas.height = Math.round(this.h * this.scale);
      this.context.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    }
  }
  load(course, index) {
    this.course = course;
    this.index = index;
    if (!this.renderer) return;
    if (this.environment) {
      this.scene.remove(this.environment);
      this.environment.traverse((o) => {
        if (o.userData.ephemeral) o.material.dispose();
      });
    }
    const g = new T.Group();
    this.environment = g;
    this.scene.add(g);
    const random = seeded(42 + index * 8),
      dark = index === 1;
    this.scene.background = new T.Color(course.sky);
    this.scene.fog = new T.FogExp2(course.sky, dark ? 0.021 : 0.011);
    this.sun.color.set(index === 3 ? 0xffc491 : dark ? 0xbab8ff : 0xffe9cd);
    this.sun.intensity = dark ? 1.25 : 2.75;
    this.ambient.intensity = dark ? 1.6 : 2.2;
    const sand = mat(dark ? 0x21294b : course.deck),
      deck = mat(dark ? 0xdabdcb : 0xffdfb7, { map: this.texture, roughness: 0.27 });
    const accent = mat(course.accent, {
      emissive: course.accent,
      emissiveIntensity: dark ? 0.55 : 0.15,
    });
    const green = mat(index === 2 ? 0x4f8051 : 0x458968, { flatShading: true }),
      mountain = mat(course.hill, { flatShading: true });
    const cream = mat(dark ? 0x605aa0 : 0xebdbd5),
      navy = mat(dark ? 0x2a2958 : 0x315c71);
    const floor = mesh(g, box, sand, 0, -0.36, -12, 18, 0.62, 35);
    floor.receiveShadow = true;
    floor.userData.ephemeral = true;
    const start = mesh(g, box, deck, 0, -0.027, 2.75, 13.3, 0.056, 6.8);
    start.receiveShadow = true;
    start.userData.ephemeral = true;
    for (let i = 0; i < 4; i++) {
      for (let z = 0; z < 29; z++) {
        const x = laneX(course, i, -z),
          next = laneX(course, i, -z - 1);
        const tile = mesh(g, box, deck, (x + next) / 2, -0.018, -z - 0.5, 2.72, 0.037, 1.015);
        tile.rotation.y = -(next - x);
        tile.receiveShadow = true;
      }
      for (const side of [-1, 1]) {
        mesh(g, box, navy, CENTERS[i] + side * 1.45, -0.046, -14, 0.105, 0.046, 28);
        const line = mesh(g, box, accent, CENTERS[i] + side * 1.38, 0.004, -14, 0.021, 0.014, 27);
        if (i === 0 && side === -1) line.userData.ephemeral = true;
      }
      mesh(g, box, floorMetal, CENTERS[i], 1.19, -28.7, 2.77, 2.4, 0.4);
      mesh(g, box, accent, CENTERS[i], 2.09, -28.444, 2.12, 0.065, 0.06);
    }
    mesh(g, box, cream, 0, 2.81, -29.7, 16, 0.52, 0.8);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const z = 5 - i * 5.7,
          x = s * 8.35;
        mesh(g, box, woodEdge, x, 2.33, z, 0.23, 4.66, 0.26).castShadow = true;
        mesh(g, box, cream, x, 4.66, z, 0.53, 0.27, 0.56);
        if (dark || i % 2 === 0) {
          mesh(g, box, navy, 0, 5.06, z, 17.2, 0.25, 0.45);
          mesh(g, box, accent, 0, 4.916, z, 15.8, 0.04, 0.16);
        }
        if (index === 4)
          for (let j = 0; j < 3; j++) {
            mesh(g, box, navy, x + s * (j + 0.1), 0.45 + j * 0.65, z, 1.1, 0.69, 5.4);
            for (let q = 0; q < 9; q++) {
              const fan = mesh(
                g,
                round,
                [accent, cream, green][q % 3],
                x + s * (j + 0.1),
                0.93 + j * 0.66,
                z + q * 0.57 - 2.4,
                0.18,
                0.31,
                0.19,
              );
              fan.userData.wave = random() * 5;
            }
          }
      }
    }
    if (dark) {
      for (const side of [-1, 1]) {
        mesh(g, box, navy, side * 10, 2.45, -12, 0.4, 6.6, 35);
        for (let j = 0; j < 27; j++)
          mesh(g, box, j % 2 ? accent : cream, side * 9.77, 2.55, -j + 2, 0.04, 0.084, 0.72);
      }
    } else {
      const water = mat(index === 3 ? 0xf4cfcc : 0x4bbbad, { metalness: 0.21, roughness: 0.24 });
      mesh(g, box, water, 0, index === 3 ? -9 : -1.4, -35, 175, 0.15, 120).userData.ephemeral = true;
      for (let i = 0; i < 22; i++) {
        const x = (i - 10.5) * 7.9,
          z = -46 - random() * 45,
          h = 4 + random() * 19;
        mesh(g, low, mountain, x, h * 0.12 - 2, z, 7 + random() * 8, h, 5 + random() * 11).rotation.y =
          random() * 6;
      }
      if (index === 3) {
        for (let i = 0; i < 15; i++)
          mesh(
            g,
            round,
            cream,
            (random() - 0.5) * 88,
            -4.5,
            -8 - random() * 55,
            5 + random() * 5,
            0.81,
            3.8,
          );
      } else {
        for (const s of [-1, 1])
          for (let i = 0; i < (index === 2 ? 25 : 15); i++) {
            const x = s * (9.7 + random() * 8),
              z = 3 - random() * 38,
              h = 2 + random() * 5;
            const trunk = mesh(g, column, woodEdge, x, h / 2 - 1, z, 0.14, h, 0.14);
            trunk.rotation.z = s * 0.21;
            for (let k = 0; k < 7; k++) {
              const turn = k * 0.897;
              const leaf = mesh(
                g,
                low,
                green,
                x + Math.cos(turn) * 0.68 - s * 0.31,
                h - 1,
                z + Math.sin(turn) * 0.68,
                1.43,
                0.12,
                0.34,
              );
              leaf.rotation.y = -turn;
              leaf.rotation.z = Math.sin(turn) * 0.21;
            }
          }
      }
    }
    if (index === 2) {
      const water = mat(0xb6fff5, {
        emissive: 0x51b9ae,
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.72,
      });
      for (const side of [-1, 1]) {
        mesh(g, low, mountain, side * 13, 2.7, -34, 5.4, 8.8, 4.6);
        for (let j = 0; j < 13; j++) {
          const cascade = mesh(g, box, water, side * 13 + (j - 6) * 0.21, 2.77, -30.75, 0.16, 7.9, 0.05);
          cascade.userData.cascade = j;
        }
      }
    }
    if (course.ramp) {
      const ramp = mesh(g, box, deck, 0, -0.03, -12.7, 12.4, 0.16, 2.2);
      ramp.rotation.x = 0.075;
    }
    this.palette = [sand, deck, accent, green, mountain, cream, navy];
    this.dynamic = new T.Group();
    g.add(this.dynamic);
  }
  reset(p) {
    if (!this.renderer) return;
    this.dynamic.clear();
    this.pinModels = p.pins.map(() => {
      const g = new T.Group();
      this.dynamic.add(g);
      mesh(g, pinShape, pinWhite, 0, 0, 0).castShadow = true;
      mesh(g, stripeShape, red, 0, 0.198, 0);
      return g;
    });
    this.caution?.dispose();
    const caution = (this.caution = mat(0xffbd63, { emissive: 0xf18b38, emissiveIntensity: 0.15 }));
    this.barriers = p.obstacles.map(() => {
      const o = mesh(this.dynamic, box, caution, 0, 0.38, -12, 0.64, 0.76, 0.3);
      o.castShadow = true;
      mesh(o, box, floorMetal, 0, 0.15, 0.521, 1, 0.19, 0.04);
      return o;
    });
  }
  project(x, y, z) {
    const p = V(x, y, z).project(this.camera);
    return [((p.x + 1) * this.w) / 2, ((1 - p.y) * this.h) / 2, p.z];
  }
  draw(delta, time, physics, state) {
    const { aim, phase, gesture, spin, assist, cinematic, paint, spot, lane: selectedLane } = state;
    const portrait = this.camera.aspect < 0.84;
    const active = physics.ball && cinematic;
    const zoom = active
      ? Math.min(this.renderer ? 13 : 2.1, Math.max(0, -physics.ball.position.z * 0.54 - 1))
      : 0;
    const holdX = selectedLane === null ? null : physics.releaseX(selectedLane, spot ?? 2, 0);
    const lane = active ? physics.ball.position.x : holdX === null ? aim * 0.24 : holdX * 0.52;
    const desired = V(lane * 0.44, portrait ? 5.7 : 4.75, portrait ? 11.3 : 8.8 - zoom);
    const focus = V(lane * 0.68, portrait ? 0.6 : 0.38, -14 - zoom * 0.69);
    this.camera.position.lerp(desired, 1 - Math.exp(-delta * 7));
    this.camera.lookAt(focus);
    this.camera.fov = portrait ? 56 : 46;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    if (!this.renderer) {
      this.compat(time, physics, state);
      return;
    }
    const g = this.pip;
    const swing = gesture < 0 ? -gesture * 0.95 : gesture * 1.32;
    g.group.position.set(
      holdX === null ? -1.96 + aim * 0.29 : holdX - 0.85,
      0.04 + (phase === 'celebrate' ? Math.abs(Math.sin(time * 12)) * 0.27 : 0),
      1.06,
    );
    g.group.rotation.y = phase === 'celebrate' ? Math.PI + Math.sin(time * 10) * 0.28 : -aim * 0.18;
    g.body.scale.y = 1 + Math.sin(time * 3) * 0.024;
    g.head.rotation.y = aim * 0.13;
    g.left.rotation.x = 0.35 - swing * 0.6;
    g.right.rotation.x = 0.31 + swing;
    g.left.rotation.z = -0.16;
    g.right.rotation.z = 0.13;
    g.eyes.scale.y = time % 4.31 < 0.1 ? 0.12 : 1;
    this.ballMat.color.set(paint);
    if (physics.ball) {
      const { position, quaternion } = physics.ball;
      this.ball.position.copy(position);
      this.ball.quaternion.copy(quaternion);
    } else {
      this.ball.position.set(
        g.group.position.x + 0.85,
        0.89 + Math.sin(swing) * 0.35,
        0.71 + gesture * 0.46,
      );
      this.ball.rotation.set(time * 0.9, 0, 0);
    }
    this.ball.visible = phase !== 'celebrate';
    this.trophy.visible = phase === 'celebrate';
    this.trophy.position.set(g.group.position.x + 0.84, 1.02 + Math.sin(time * 11) * 0.09, 1.09);
    this.trophy.rotation.y = time * 1.12;
    this.pinModels.forEach((o, i) => {
      const { body, knockedDown } = physics.pins[i];
      o.visible = !knockedDown;
      o.position.copy(body.position);
      o.quaternion.copy(body.quaternion);
    });
    this.barriers.forEach((o, i) => o.position.copy(physics.obstacles[i].body.position));
    this.environment.children.forEach((o) => {
      if (o.userData.wave !== undefined) o.rotation.z = Math.sin(time * 4 + o.userData.wave) * 0.2;
      if (o.userData.cascade !== undefined)
        o.position.y = 2.77 + Math.cos(time * 9 + o.userData.cascade) * 0.31;
    });
    const coords = this.guide.geometry.getAttribute('position');
    for (let i = 0; i < coords.count; i++) {
      const t = i / (coords.count - 1);
      const z = -1.4 - t * 18.6;
      const x =
        selectedLane === null
          ? T.MathUtils.lerp(aim * 1.15, aim * (assist ? 6.52 : 7.18) + spin * 0.08, t)
          : physics.releaseX(selectedLane, spot ?? 2, z);
      coords.setXYZ(i, x, 0.028, z);
    }
    coords.needsUpdate = true;
    this.guide.computeLineDistances();
    this.guide.visible =
      !active && phase === 'ready' && (selectedLane === null ? assist : spot !== null);
    this.releaseRing.visible = phase === 'ready' && selectedLane !== null && spot !== null;
    if (this.releaseRing.visible)
      this.releaseRing.position.set(physics.releaseX(selectedLane, spot, -0.8), 0.03, -0.8);
    this.renderer.render(this.scene, this.camera);
  }
  compat(time, p, state) {
    const c = this.context,
      { w, h, course } = this;
    const pt = (x, y, z) => this.project(x, y, z).slice(0, 2);
    const poly = (ps, fill) => {
      c.beginPath();
      ps.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    };
    const plane = (ps, fill) =>
      poly(
        ps.map((a) => pt(...a)),
        fill,
      );
    const line = (pts, stroke, width = 1) => {
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    };
    const circle = (x, y, rx, ry, fill) => {
      c.beginPath();
      c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, Math.PI * 2);
      c.fillStyle = fill;
      c.fill();
    };
    const sky = c.createLinearGradient(0, 0, 0, h * 0.76);
    sky.addColorStop(0, color(course.sky));
    sky.addColorStop(1, this.index === 1 ? '#6462a8' : '#f7dfb9');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    const horizon = pt(0, 0, -100)[1];
    c.fillStyle = this.index === 1 ? '#27254c' : this.index === 3 ? '#ead4df' : '#4ba6a5';
    c.fillRect(0, horizon, w, h - horizon);
    for (let j = 0; j < 3; j++) {
      const pts = [];
      for (let i = 0; i <= 25; i++)
        pts.push([
          (i * w) / 25,
          horizon - (0.11 + j * 0.015) * h * Math.abs(Math.sin(i * 0.55 + j + this.index)),
        ]);
      poly(
        [[0, horizon + 28], ...pts, [w, horizon + 28]],
        j === 2 ? color(course.hill) : this.index === 1 ? '#302c61' : '#83aaab',
      );
    }
    plane(
      [
        [-8.9, -0.1, 5],
        [8.9, -0.1, 5],
        [8.9, -0.1, -31],
        [-8.9, -0.1, -31],
      ],
      this.index === 1 ? '#313456' : '#785c4f',
    );
    for (let i = 0; i < 4; i++) {
      for (let z = 28; z >= -4; z--) {
        const x = laneX(course, i, -z),
          next = laneX(course, i, -z - 1),
          d = -z;
        plane(
          [
            [x - 1.35, 0, d],
            [x + 1.35, 0, d],
            [next + 1.35, 0, d - 1.03],
            [next - 1.35, 0, d - 1.03],
          ],
          ['#d29b67', '#deb181', '#d7a477'][((z % 3) + 3) % 3],
        );
        for (let stripe = 1; stripe < 7; stripe++) {
          const k = stripe * 0.38 - 1.35;
          line([pt(x + k, 0.001, d), pt(next + k, 0.001, d - 1)], '#815b3754', 1);
        }
      }
      const x = p.laneCenter(i, PIN_Z);
      plane(
        [
          [x - 1.36, 0, -28.6],
          [x + 1.36, 0, -28.6],
          [x + 1.36, 2.3, -28.6],
          [x - 1.36, 2.3, -28.6],
        ],
        '#203452',
      );
      line([pt(x - 1.08, 2.07, -28.59), pt(x + 1.08, 2.07, -28.59)], color(course.accent), 2);
    }
    for (const s of [-1, 1])
      for (let i = 5; i >= 0; i--) {
        const x = s * 8.35,
          z = 3 - i * 6;
        const a = pt(x, 0, z),
          b = pt(x, 4.4, z),
          k = Math.max(3, (b[1] - a[1]) * -0.049);
        line([a, b], this.index === 1 ? '#595a93' : '#896244', k);
        if (this.index !== 1 && i % 2 === 0) {
          const l = pt(x + s * 0.75, 4.4, z),
            height = Math.hypot(b[0] - a[0], b[1] - a[1]);
          for (let j = 0; j < 7; j++) {
            const a = j * 0.9 + Math.sin(time) * 0.07;
            poly(
              [
                l,
                [l[0] + Math.cos(a) * height * 0.2, l[1] + Math.sin(a) * height * 0.13 - 9],
                [l[0] + Math.cos(a) * height * 0.38, l[1] + Math.sin(a) * height * 0.19 + 7],
              ],
              j % 2 ? '#3b7c64' : '#62a66e',
            );
          }
        }
      }
    for (const { body } of p.obstacles) {
      const { x, z } = body.position;
      plane(
        [
          [x - 0.32, 0.02, z],
          [x + 0.32, 0.02, z],
          [x + 0.32, 0.76, z],
          [x - 0.32, 0.76, z],
        ],
        '#ffbe69',
      );
    }
    for (const { body } of p.pins
      .filter((pin) => !pin.knockedDown)
      .sort((a, b) => a.body.position.z - b.body.position.z)) {
      const { x, y, z } = body.position,
        up = body.quaternion.vmult(body.position.clone().set(0, 1, 0));
      const middle = pt(x, y, z),
        top = pt(x + up.x * 0.38, y + up.y * 0.38, z + up.z * 0.38),
        bottom = pt(x - up.x * 0.32, y - up.y * 0.32, z - up.z * 0.32);
      const thickness = Math.max(1.3, w / 330);
      line([bottom, middle, top], '#fff6e8', thickness);
      circle(...middle, thickness * 0.62, thickness * 0.88, '#fffcf4');
      line(
        [
          [top[0] * 0.62 + middle[0] * 0.38, top[1] * 0.62 + middle[1] * 0.38],
          [top[0] * 0.56 + middle[0] * 0.44, top[1] * 0.56 + middle[1] * 0.44],
        ],
        '#f35162',
        thickness * 0.84,
      );
    }
    if (state.phase === 'ready' && (state.lane === null ? state.assist : state.spot !== null)) {
      c.setLineDash([4, 7]);
      const guide =
        state.lane === null
          ? [pt(state.aim * 1.15, 0, -1), pt(state.aim * 6.52, 0, -20)]
          : Array.from({ length: 12 }, (_, i) => {
              const z = -1 - (i * 19) / 11;
              return pt(p.releaseX(state.lane, state.spot, z), 0, z);
            });
      line(guide, '#efffffe3', 2);
      c.setLineDash([]);
      if (state.lane !== null) {
        const [x, y] = pt(p.releaseX(state.lane, state.spot, -0.8), 0, -0.8);
        circle(x, y, 10, 4.5, '#7ff5dc');
        circle(x, y, 6, 2.3, '#174e66');
      }
    }
    const x =
        state.lane === null
          ? -1.91 + state.aim * 0.29
          : p.releaseX(state.lane, state.spot ?? 2, 0) - 0.86,
      z = 1.2;
    const [a, b] = pt(x, 1.0, z),
      u = Math.abs(pt(x, 0, z)[1] - b) * 0.82;
    circle(a, b + u * 0.97, u * 0.72, u * 0.13, '#553d2a61');
    for (const side of [-1, 1]) circle(a + side * u * 0.29, b + u * 0.86, u * 0.23, u * 0.16, '#f3ac37');
    circle(a, b + u * 0.22, u * 0.65, u * 0.75, '#855737');
    for (const side of [-1, 1])
      circle(
        a + side * u * 0.6,
        b + u * 0.29 - (side > 0 ? state.gesture * u * 0.37 : 0),
        u * 0.21,
        u * 0.46,
        '#66422c',
      );
    const tilt = state.aim * u * 0.18;
    circle(a + tilt, b - u * 0.44, u * 0.75, u * 0.59, '#966345');
    for (const side of [-1, 1])
      poly(
        [
          [a + tilt + side * u * 0.4, b - u * 0.72],
          [a + tilt + side * u * 0.59, b - u * 1.13],
          [a + tilt + side * u * 0.7, b - u * 0.69],
        ],
        '#885635',
      );
    const ball = p.ball?.position ?? {
      x: x + 0.87,
      y: 0.83 + Math.abs(state.gesture) * 0.31,
      z: 0.9 + state.gesture * 0.36,
    };
    if (state.phase === 'celebrate' && !p.ball) {
      const [x, y] = pt(0.5, 1.8, 1);
      circle(x, y, 27, 21, '#ffc850');
      line(
        [
          [x, y],
          [x, y + 38],
        ],
        '#ffc95a',
        7,
      );
      circle(x, y + 38, 21, 5, '#a5693f');
      return;
    }
    const [bx, by] = pt(ball.x, ball.y, ball.z),
      r = Math.max(3, Math.abs(pt(ball.x + BALL_RADIUS, ball.y, ball.z)[0] - bx));
    const gradient = c.createRadialGradient(bx - r * 0.3, by - r * 0.38, r * 0.08, bx, by, r);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.31, state.paint);
    gradient.addColorStop(1, '#1e3150');
    circle(bx, by, r, r, gradient);
  }
}
function laneX(course, i, z) {
  return CENTERS[i] + (course.bend ?? 0) * Math.sin(Math.max(0, -z - 14) * 0.22) * (i % 2 ? 1 : -1);
}
