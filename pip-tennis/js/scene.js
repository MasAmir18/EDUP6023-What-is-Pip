import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
import { makePip } from '../../pip-archery/js/world.js?bowling=1';
import { WIDTH, DEPTH, NET, RADIUS, clamp } from './rally.js?v=1';

const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const stone = new T.IcosahedronGeometry(1, 1),
  sphere = new T.SphereGeometry(1, 24, 14),
  box = new T.BoxGeometry(1, 1, 1);
const mat = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.76, ...extra });
function mesh(g, geo, m, x, y, z, sx = 1, sy = 1, sz = 1) {
  const o = new T.Mesh(geo, m);
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  g.add(o);
  return o;
}
function racket(group, color) {
  const root = new T.Group();
  group.add(root);
  const graphite = mat(0x1a3238),
    rim = mat(color),
    wire = mat(0xfff9dc);
  mesh(root, box, graphite, 0, 0.23, 0, 0.081, 0.46, 0.073);
  const ring = mesh(root, new T.TorusGeometry(0.255, 0.03, 9, 32), rim, 0, 0.67, 0, 0.82, 1.13, 1);
  for (let i = -3; i <= 3; i++) {
    const t = i * 0.05;
    mesh(root, box, wire, t, 0.67, 0.002, 0.008, 0.51 * Math.sqrt(1 - (t / 0.225) ** 2), 0.008);
    mesh(root, box, wire, 0, 0.67 + t, 0.006, 0.39 * Math.sqrt(1 - (t / 0.285) ** 2), 0.008, 0.008);
  }
  return { root, rim: ring.material };
}
export class CourtView {
  constructor(container) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    container.append(this.canvas);
    const gl = this.canvas.getContext('webgl2', { antialias: true });
    this.context = gl ? null : this.canvas.getContext('2d');
    this.camera = new T.PerspectiveCamera(50, 1, 0.1, 220);
    this.camera.position.set(0, 6.75, 16.8);
    if (gl) {
      this.scene = new T.Scene();
      this.renderer = new T.WebGLRenderer({ canvas: this.canvas, context: gl, antialias: true });
      this.renderer.outputColorSpace = T.SRGBColorSpace;
      this.renderer.toneMapping = T.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.2;
      this.renderer.shadowMap.type = T.PCFSoftShadowMap;
      this.sun = new T.DirectionalLight(0xffe9c6, 2.8);
      this.sun.position.set(-14, 30, 12);
      this.sun.castShadow = true;
      Object.assign(this.sun.shadow.camera, {
        left: -18,
        right: 18,
        top: 20,
        bottom: -23,
        near: 2,
        far: 75,
      });
      this.sun.shadow.mapSize.set(1024, 1024);
      this.sun.shadow.normalBias = 0.035;
      this.ambient = new T.HemisphereLight(0xf1fffa, 0x566451, 2.2);
      this.scene.add(this.sun, this.ambient);
      this.pip = makePip();
      this.rival = makePip();
      this.pip.bow.visible = this.rival.bow.visible = false;
      this.pip.group.scale.setScalar(0.68);
      this.rival.group.scale.setScalar(0.64);
      this.rival.group.rotation.y = Math.PI;
      const feathers = new Set([0x855737, 0x654128]);
      this.rival.group.traverse((o) => {
        if (feathers.has(o.material?.color?.getHex())) o.material.color.set(0x686887);
      });
      this.playerRacket = racket(this.pip.group, 0xdff478);
      this.aiRacket = racket(this.rival.group, 0xffb981);
      this.scene.add(this.pip.group, this.rival.group);
      this.ball = mesh(
        this.scene,
        sphere,
        mat(0xe8fa76, { emissive: 0x95af28, emissiveIntensity: 0.22 }),
        0,
        0,
        0,
        RADIUS,
        RADIUS,
        RADIUS,
      );
      this.ball.castShadow = true;
      this.mark = mesh(
        this.scene,
        new T.RingGeometry(0.23, 0.32, 35),
        new T.MeshBasicMaterial({ color: 0xf5ffd9, side: T.DoubleSide }),
        0,
        0.036,
        -7,
      );
      this.mark.rotation.x = -Math.PI / 2;
      this.trail = [];
      for (let i = 0; i < 7; i++)
        this.trail.push(
          mesh(
            this.scene,
            sphere,
            new T.MeshBasicMaterial({
              color: 0xe7ff89,
              transparent: true,
              opacity: 0.29 - i * 0.034,
              depthWrite: false,
            }),
            0,
            0,
            0,
            0.09 - i * 0.009,
            0.09 - i * 0.009,
            0.09 - i * 0.009,
          ),
        );
    }
    addEventListener('resize', () => this.resize());
    this.quality('medium');
  }
  quality(mode) {
    this.scale = Math.min(devicePixelRatio, mode === 'high' ? 1.7 : mode === 'medium' ? 1.25 : 1);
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
  load(court, index) {
    this.court = court;
    this.index = index;
    if (!this.renderer) return;
    if (this.world) {
      this.scene.remove(this.world);
      const materials = new Set();
      this.world.traverse((o) => {
        if (o.material) materials.add(o.material);
      });
      materials.forEach((m) => m.dispose());
    }
    const g = (this.world = new T.Group());
    this.scene.add(g);
    this.spectators = [];
    this.falls = [];
    this.crowns = [];
    this.scene.background = new T.Color(court.sky);
    this.scene.fog = new T.FogExp2(court.sky, 0.012);
    this.sun.color.set(index === 1 || index === 3 ? 0xffc28f : 0xffead1);
    const surface = mat(court.color, { roughness: 0.9 });
    const outside = mat(index === 4 ? 0x25445f : 0x4c7773);
    const lines = mat(0xfff6db),
      deck = mat(0x9a7864),
      iron = mat(0x284c58),
      fol = mat(0x488656),
      folLight = mat(0x72a65d);
    const island = mat(court.hill, { flatShading: true }),
      net = mat(0x244451),
      flag = mat(0xee976a);
    const ground = mesh(g, box, outside, 0, -0.11, 0, 17.1, 0.22, 27.1);
    ground.receiveShadow = true;
    const field = mesh(g, box, surface, 0, 0.001, 0, WIDTH * 2, 0.02, DEPTH * 2);
    field.receiveShadow = true;
    for (const side of [-1, 1]) {
      mesh(g, box, lines, side * WIDTH, 0.017, 0, 0.07, 0.016, DEPTH * 2);
      mesh(g, box, lines, 0, 0.017, side * DEPTH, WIDTH * 2, 0.016, 0.09);
      mesh(g, box, lines, 0, 0.018, side * 6.4, WIDTH * 2, 0.016, 0.055);
      mesh(g, box, iron, side * 5.85, NET * 0.52, 0, 0.12, NET * 1.13, 0.12).castShadow = true;
    }
    mesh(g, box, lines, 0, 0.018, 0, 0.045, 0.014, 12.8);
    mesh(g, box, lines, 0, NET, 0, 11.7, 0.077, 0.042);
    for (let i = 0; i < 63; i++) mesh(g, box, net, -5.8 + i * 0.188, NET * 0.49, 0, 0.014, NET, 0.013);
    for (let i = 1; i < 7; i++) mesh(g, box, net, 0, (i * NET) / 7, 0, 11.66, 0.012, 0.014);
    const zoneColors = [0xe9f9d8, 0xe7faf1].map(
      (color) => new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.19, depthWrite: false }),
    );
    const zoneWidth = (2 * WIDTH) / court.zones;
    for (let i = 0; i < court.zones; i++) {
      const x = -WIDTH + zoneWidth * (i + 0.5);
      mesh(g, box, zoneColors[i % 2], x, 0.019, -6.03, zoneWidth - 0.1, 0.007, 11.04);
      if (i > 0) mesh(g, box, lines, x - zoneWidth * 0.5, 0.023, -6, 0.035, 0.012, 11.12);
    }
    const ocean = mat(index === 3 ? 0xcbc9d7 : 0x4aa6af, { metalness: 0.31, roughness: 0.36 });
    mesh(g, box, ocean, 0, index === 3 ? -10 : -1.25, -19, 148, 0.1, 99);
    for (let i = 0; i < 27; i++) {
      const size = 3 + Math.cos(i * 5.91) ** 2 * 7;
      const o = mesh(
        g,
        stone,
        island,
        (i - 13) * 5.7,
        -0.1,
        -24 - (i % 3) * 9,
        size,
        size * 0.72,
        size * 0.8,
      );
      o.rotation.y = i * 0.93;
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const x = side * (8.9 + (i % 3) * 1.4),
          z = 13 - i * 4.6;
        if (index === 4) {
          for (let row = 0; row < 3; row++) {
            mesh(g, box, iron, x + side * row * 0.8, 0.35 + row * 0.46, z, 1, 0.58, 4.5);
            for (let j = 0; j < 8; j++) {
              const o = mesh(
                g,
                sphere,
                [flag, folLight, lines, deck][(i + j + row) % 4],
                x + side * row * 0.8,
                0.63 + row * 0.46,
                z - 2 + j * 0.56,
                0.19,
                0.24,
                0.18,
              );
              this.spectators.push([o, o.position.y, (i + j) * 0.64]);
            }
          }
        } else if (index === 3) {
          mesh(g, sphere, lines, x + side * 3, -2.8 + Math.sin(i) * 0.8, z, 4.7, 0.7, 3.4);
          mesh(g, box, iron, x, 1.18, z, 0.24, 2.9, 0.24);
          mesh(g, box, flag, x + side * 0.55, 2.58, z, 1.03, 0.43, 0.025);
        } else {
          const height = 3.1 + (i % 3) * 0.67;
          const trunk = mesh(g, box, deck, x, height * 0.42, z, 0.16, height, 0.16);
          trunk.rotation.z = side * 0.22;
          const crown = new T.Group();
          crown.position.set(x - side * 0.33, height * 0.95, z);
          g.add(crown);
          this.crowns.push(crown);
          for (let j = 0; j < 7; j++) {
            const r = (j * Math.PI * 2) / 7;
            const leaf = mesh(
              crown,
              stone,
              j % 2 ? fol : folLight,
              Math.cos(r) * 0.72,
              0,
              Math.sin(r) * 0.72,
              1.27,
              0.13,
              0.32,
            );
            leaf.rotation.y = -r;
          }
          for (let j = 0; j < 5; j++)
            mesh(g, stone, j % 2 ? fol : flag, x + (j - 2) * 0.38, 0.17, z - 0.6, 0.17, 0.32, 0.16);
        }
      }
    if (index === 2) {
      const foam = mat(0xc7ffed, { emissive: 0x73b8be, emissiveIntensity: 0.47 });
      for (const s of [-1, 1]) {
        mesh(g, stone, island, s * 12, 2.6, -26, 6.7, 7.7, 3.8);
        for (let i = 0; i < 12; i++) {
          const o = mesh(g, box, foam, s * 11.7 + (i - 6) * 0.24, 2.65, -22.8, 0.19, 7.7, 0.058);
          this.falls.push([o, o.position.y, i]);
        }
      }
    }
    this.aiRacket.rim.color.set(index % 2 ? 0x85e4e8 : 0xffb981);
  }
  project(x, y, z) {
    const p = vec(x, y, z).project(this.camera);
    return [((p.x + 1) * this.w) / 2, ((1 - p.y) * this.h) / 2, p.z];
  }
  draw(rally, ui, dt) {
    const portrait = this.camera.aspect < 0.88;
    const zoom = ui.cinematic && ui.smash > 0 ? 0.75 : 0;
    this.camera.position.lerp(
      vec(rally.pip.x * 0.24, portrait ? 7.6 : 6.75, portrait ? 18 : 16.8 - zoom * 0.6),
      1 - Math.exp(-dt * 6),
    );
    this.camera.lookAt(rally.pip.x * 0.16, 0.22, portrait ? 0.45 : 0.7);
    this.camera.fov = portrait ? 61 : 51;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    if (!this.renderer) {
      this.drawCanvas(rally, ui);
      return;
    }
    const t = rally.time;
    for (const [actor, model, racquet, event] of [
      [rally.pip, this.pip, this.playerRacket, ui.hit],
      [rally.ai, this.rival, this.aiRacket, ui.ai],
    ]) {
      const swing = event ? Math.max(0, 1 - (t - event.at) * 2.7) : 0;
      const wave = swing * Math.sin((1 - swing) * Math.PI);
      const sign = event?.type === 'backhand' ? -1 : 1;
      const raised = event?.type === 'smash' || event?.type === 'serve';
      const victory = actor === rally.pip && ui.victory;
      model.group.position.set(
        actor.x,
        victory ? Math.abs(Math.sin(t * 8)) * 0.28 : Math.sin(t * 10 + actor.x) * 0.035,
        actor.z,
      );
      if (actor === rally.pip)
        model.group.rotation.y = victory ? Math.PI + Math.sin(t * 7) * 0.27 : wave * 0.41 * sign;
      model.body.scale.y = 1 + Math.sin(t * 4) * 0.021;
      model.eyes.scale.y = t % 4.4 < 0.1 ? 0.1 : 1;
      model.left.rotation.x = 0.31 - wave * 0.21;
      model.right.rotation.x = 0.37 + wave * (raised ? 1.7 : 1.1);
      racquet.root.position.set(0.82 * sign, 1.06 + (raised ? wave : wave * 0.21), -0.24 - wave * 0.78);
      racquet.root.rotation.set(wave * (raised ? 1.4 : -0.68), wave * sign * 1.7, -0.35 * sign);
    }
    this.playerRacket.rim.color.set(ui.racket);
    this.ball.material.color.set(ui.ball);
    for (const [o, y, p] of this.spectators) o.position.y = y + Math.sin(t * 4 + p) * 0.066;
    for (const [o, y, p] of this.falls) o.position.y = y + Math.sin(t * 7 + p) * 0.26;
    for (const o of this.crowns) o.rotation.z = Math.sin(t * 0.91 + o.position.z) * 0.071;
    const b = rally.ball;
    this.ball.visible = !!b;
    if (b) this.ball.position.set(b.x, b.y, b.z);
    this.trail.forEach((o, i) => {
      o.material.color.set(ui.trail);
      o.visible = !!b && rally.phase === 'outgoing' && (ui.smash > 0 || b.vz < -11);
      if (b)
        o.position.set(
          b.x - b.vx * 0.01 * (i + 1),
          b.y - b.vy * 0.01 * (i + 1),
          b.z - b.vz * 0.01 * (i + 1),
        );
    });
    this.mark.visible = !ui.victory;
    this.mark.position.x = ui.aim * WIDTH;
    this.renderer.render(this.scene, this.camera);
  }
  drawCanvas(r, ui) {
    const c = this.context,
      { w, h } = this;
    const proj = (x, y, z) => this.project(x, y, z).slice(0, 2);
    const path = (points, fill, stroke, width = 1) => {
      c.beginPath();
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      if (fill) {
        c.closePath();
        c.fillStyle = fill;
        c.fill();
      }
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = width;
        c.stroke();
      }
    };
    const ground = (p, color) =>
      path(
        p.map(([x, z]) => proj(x, 0, z)),
        color,
      );
    const oval = (x, y, a, b, color) => {
      c.beginPath();
      c.ellipse(x, y, Math.max(0.5, a), Math.max(0.5, b), 0, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
    };
    const gradient = c.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, hex(this.court.sky));
    gradient.addColorStop(0.71, '#e4e5bf');
    c.fillStyle = gradient;
    c.fillRect(0, 0, w, h);
    const horizon = proj(0, 0, -100)[1];
    c.fillStyle = this.index === 3 ? '#dcd0df' : '#58a4ac';
    c.fillRect(0, horizon, w, h);
    for (let j = 0; j < 3; j++) {
      const p = [[0, horizon + 44]];
      for (let i = 0; i <= 23; i++)
        p.push([(i * w) / 23, horizon - h * (0.05 + j * 0.024) * Math.abs(Math.sin(i * 0.58 + j))]);
      p.push([w, horizon + 44]);
      path(p, j === 2 ? hex(this.court.hill) : j === 1 ? '#82a8a3' : '#b3c5b5');
    }
    ground(
      [
        [-12, 13],
        [12, 13],
        [9, -15],
        [-9, -15],
      ],
      this.index === 4 ? '#2b435c' : '#77987b',
    );
    ground(
      [
        [-WIDTH, DEPTH],
        [WIDTH, DEPTH],
        [WIDTH, -DEPTH],
        [-WIDTH, -DEPTH],
      ],
      hex(this.court.color),
    );
    const n = this.court.zones,
      d = (WIDTH * 2) / n;
    for (let i = 0; i < n; i++) {
      const left = -WIDTH + i * d,
        right = left + d;
      ground(
        [
          [left, -0.43],
          [right, -0.43],
          [right, -DEPTH],
          [left, -DEPTH],
        ],
        i % 2 ? '#eef6d72c' : '#d8ffef32',
      );
      path([proj(left, 0, -0.43), proj(left, 0, -DEPTH)], null, '#e4f4db', 1.3);
    }
    for (const z of [-DEPTH, -6.4, 6.4, DEPTH])
      path([proj(-WIDTH, 0, z), proj(WIDTH, 0, z)], null, '#fff6e2', 2);
    for (const x of [-WIDTH, WIDTH]) path([proj(x, 0, -DEPTH), proj(x, 0, DEPTH)], null, '#fff6e2', 2);
    for (const side of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const x = side * (7.5 + i * 0.63),
          z = 1 - i * 3.8,
          a = proj(x, 0, z),
          b = proj(x - side * 0.22, 3 + (i % 2) * 0.6, z);
        if (this.index === 4) {
          const width = Math.abs(proj(x + 1, 0, z)[0] - a[0]);
          for (let j = 0; j < 4; j++)
            oval(
              a[0] + j * side * width * 0.36,
              a[1] - j * 5,
              3.3,
              3.8,
              ['#f5c598', '#6be3ca', '#a3ed85'][j % 3],
            );
          continue;
        }
        if (this.index === 3) {
          oval(b[0], a[1], w * 0.065, 5, '#f9f2f3');
          continue;
        }
        path([a, b], null, '#765b43', Math.max(2, Math.abs(a[1] - b[1]) * 0.075));
        for (let j = 0; j < 7; j++) {
          const p = j * 0.898 + r.time * 0.035,
            amplitude = Math.abs(a[1] - b[1]) * 0.52;
          path(
            [
              b,
              [b[0] + Math.cos(p) * amplitude * 0.78, b[1] + Math.sin(p) * amplitude * 0.37 - 7],
              [b[0] + Math.cos(p) * amplitude, b[1] + Math.sin(p) * amplitude * 0.58],
            ],
            j % 2 ? '#53865c' : '#79ac6c',
          );
        }
      }
    if (this.index === 2)
      for (const x of [w * 0.13, w * 0.88])
        for (let j = 0; j < 5; j++)
          path(
            [
              [x + j * 5, horizon - 64],
              [x + j * 5 + Math.sin(r.time * 6 + j) * 2, horizon + 18],
            ],
            null,
            '#c7ffffad',
            4,
          );
    const player = (a, color, back, swung) => {
      const [x, y] = proj(a.x, 0.84, a.z),
        s = Math.abs(proj(a.x, 0, a.z)[1] - y);
      const fling = swung ? Math.max(0, 1 - (r.time - swung.at) * 2.8) : 0;
      oval(x, y + s * 0.8, s * 0.7, s * 0.16, '#28434c46');
      oval(x - s * 0.22, y + s * 0.73, s * 0.17, s * 0.1, '#f1a13b');
      oval(x + s * 0.22, y + s * 0.73, s * 0.17, s * 0.1, '#f1a13b');
      oval(x, y + s * 0.16, s * 0.55, s * 0.65, color);
      oval(x - s * 0.46, y + s * 0.26, s * 0.15, s * 0.36, '#573f49');
      oval(x + s * 0.45, y + s * 0.15 - fling * s * 0.49, s * 0.15, s * 0.32, color);
      oval(x, y - s * 0.36, s * 0.64, s * 0.51, color);
      path(
        [
          [x - s * 0.47, y - s * 0.57],
          [x - s * 0.42, y - s * 0.96],
          [x - s * 0.22, y - s * 0.65],
        ],
        color,
      );
      path(
        [
          [x + s * 0.47, y - s * 0.57],
          [x + s * 0.42, y - s * 0.96],
          [x + s * 0.22, y - s * 0.65],
        ],
        color,
      );
      if (!back) {
        oval(x - s * 0.24, y - s * 0.4, s * 0.26, s * 0.27, '#f8dfae');
        oval(x + s * 0.24, y - s * 0.4, s * 0.26, s * 0.27, '#f8dfae');
        oval(x - s * 0.24, y - s * 0.4, s * 0.1, s * 0.11, '#202348');
        oval(x + s * 0.24, y - s * 0.4, s * 0.1, s * 0.11, '#202348');
      }
      const sign = swung?.type === 'backhand' ? -1 : 1;
      const colorRacket = back ? ui.racket : '#ffb981';
      path(
        [
          [x + s * 0.42 * sign, y],
          [x + s * (0.66 + fling * 0.42) * sign, y - s * 0.22 - fling * s * 0.65],
        ],
        null,
        colorRacket,
        3,
      );
      oval(
        x + s * (0.7 + fling * 0.42) * sign,
        y - s * 0.37 - fling * s * 0.65,
        s * 0.14,
        s * 0.19,
        colorRacket,
      );
    };
    player(r.ai, '#716c97', false, ui.ai);
    const netLeft = proj(-5.85, NET, 0),
      netRight = proj(5.85, NET, 0);
    path([netLeft, netRight, proj(5.85, 0, 0), proj(-5.85, 0, 0)], '#22445475');
    for (let i = 0; i <= 24; i++) {
      const x = -5.85 + (i * 11.7) / 24;
      path([proj(x, 0, 0), proj(x, NET, 0)], null, '#dae7d482', 0.65);
    }
    path([netLeft, netRight], null, '#fff6dd', 3.5);
    const [mx, my] = proj(ui.aim * WIDTH, 0.03, -7.3);
    oval(mx, my, 9, 4, '#f5ffcf');
    oval(mx, my, 5, 2, hex(this.court.color));
    player(r.pip, '#855737', true, ui.hit);
    if (r.ball) {
      const b = r.ball,
        [x, y] = proj(b.x, b.y, b.z),
        radius = Math.max(3, Math.abs(proj(b.x + RADIUS, b.y, b.z)[0] - x));
      const [sx, sy] = proj(b.x, 0, b.z);
      oval(sx, sy, radius * 1.03, radius * 0.42, '#28495a79');
      if (ui.smash > 0)
        path(
          [[x, y], proj(b.x - b.vx * 0.065, b.y - b.vy * 0.065, b.z - b.vz * 0.065)],
          null,
          ui.trail + '7b',
          6,
        );
      oval(x, y, radius, radius, ui.ball);
      oval(x - radius * 0.26, y - radius * 0.31, radius * 0.27, radius * 0.22, '#ffffce');
    }
  }
}
