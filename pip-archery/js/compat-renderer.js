import { Vector3 } from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';

const v = (x, y, z) => new Vector3(x, y, z);
const color = (n) => '#' + n.toString(16).padStart(6, '0');
const art = new Image();
art.src = new URL('../assets/resort.webp', import.meta.url).href;

export class CompatRenderer {
  constructor(container) {
    this.domElement = document.createElement('canvas');
    this.ctx = this.domElement.getContext('2d');
    if (!this.ctx) throw new Error('Canvas is unavailable');
    this.shadowMap = {};
    this.container = container;
    this.ratio = 1;
  }
  setPixelRatio(ratio) {
    this.ratio = Math.min(1.35, ratio);
  }
  setSize(w, h) {
    this.w = w;
    this.h = h;
    this.domElement.width = Math.round(w * this.ratio);
    this.domElement.height = Math.round(h * this.ratio);
    this.ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
  }
  render(scene, camera, world, state) {
    const { ctx: c, w, h } = this;
    if (!w || !h) return;
    camera.updateMatrixWorld();
    const { level, index } = world;
    const project = (x, y, z) => {
      const point = v(x, y, z).project(camera);
      return [(point.x + 1) * w * 0.5, (1 - point.y) * h * 0.5];
    };
    const rect = (x, y, width, height, fill) => {
      c.fillStyle = fill;
      c.fillRect(x, y, width, height);
    };
    const path = (points, fill, stroke, line = 1) => {
      c.beginPath();
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      if (fill) {
        c.closePath();
        c.fillStyle = fill;
        c.fill();
      }
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = line;
        c.stroke();
      }
    };
    const oval = (x, y, rx, ry, fill) => {
      c.beginPath();
      c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, Math.PI * 2);
      c.fillStyle = fill;
      c.fill();
    };
    const poly = (points, fill) =>
      path(
        points.map((p) => project(...p)),
        fill,
      );
    if (!state.playing && !state.champion && art.complete && art.naturalWidth) {
      const scale = Math.max(w / art.width, h / art.height);
      c.drawImage(
        art,
        (w - art.width * scale) * (w / h > 1.3 ? 0.77 : 0.56),
        (h - art.height * scale) / 2,
        art.width * scale,
        art.height * scale,
      );
      return;
    }
    const sky = c.createLinearGradient(0, 0, 0, h * 0.54);
    sky.addColorStop(0, color(level.sky));
    sky.addColorStop(1, '#fff0cb');
    rect(0, 0, w, h, sky);
    const horizon = project(0, 0, -250)[1];
    rect(0, horizon, w, h - horizon, color(level.sea));
    const waves = world.waterMat.uniforms.time.value;
    for (let i = 0; i < 22; i++) {
      const y = horizon + 5 + i * i * 0.8,
        x = (i * 117 + Math.sin(waves + i) * 13) % w;
      path(
        [
          [x, y],
          [Math.min(w, x + 27 + i * 4), y],
        ],
        null,
        '#d1fff344',
        1.2,
      );
    }
    for (let pass = 0; pass < 3; pass++) {
      const mountains = [];
      for (let i = 0; i <= 22; i++) {
        const x = (i * w) / 22,
          y =
            horizon -
            [0.07, 0.14, 0.12][pass] *
              h *
              (0.28 + Math.abs(Math.sin(i * 0.61 + index + pass) + 0.3 * Math.cos(i * 2.94)));
        mountains.push([x, y]);
      }
      path(
        [[0, horizon + 3 + pass * 12], ...mountains, [w, horizon + 3 + pass * 12]],
        ['#98bbaf', '#79a695', color(level.hill)][pass],
      );
    }
    const distantY = horizon + 32;
    if (index === 2 || index === 0) {
      for (const x of index === 2 ? [w * 0.17, w * 0.83] : [w * 0.76]) {
        path(
          [
            [x - 35, distantY - 89],
            [x + 14, distantY - 93],
            [x + 37, distantY + 6],
            [x - 66, distantY + 12],
          ],
          color(level.rock),
        );
        for (let j = 0; j < 8; j++) {
          const px = x - 22 + j * 4;
          path(
            [
              [px, distantY - 80],
              [px + Math.sin(waves * 4 + j) * 3, distantY + 2],
            ],
            null,
            j % 2 ? '#c9fffc' : '#8ce4e5',
            5,
          );
        }
        oval(x - 6, distantY + 2, 30, 5, '#e2fff1a8');
      }
    }
    poly(
      [
        [-46, -0.16, 3],
        [46, -0.16, 3],
        [15, -0.16, -38],
        [-15, -0.16, -38],
      ],
      color(level.grass),
    );
    poly(
      [
        [-8, 0.06, 3],
        [8, 0.06, 3],
        [7.5, 0.06, -38],
        [-7.5, 0.06, -38],
      ],
      color(level.sand),
    );
    for (let i = 0; i < 12; i++) {
      const z = -5 - i * 2.6;
      path([project(-7, 0.07, z), project(7, 0.07, z)], null, '#9b744441', 1);
    }
    for (const s of [-1, 1]) {
      for (let i = 11; i >= 0; i--) {
        const z = -3 - i * 2.91,
          x = s * (8.6 + (i % 3) * 1.04),
          height = 3.8 + (i % 4) * 0.66;
        const foot = project(x, 0, z),
          mid = project(x - s * 0.52, height * 0.53, z),
          tip = project(x - s * 1.02, height, z);
        const scale = Math.hypot(foot[0] - tip[0], foot[1] - tip[1]);
        path([foot, mid, tip], null, '#7c6347', Math.max(2, scale * 0.096));
        for (let j = 0; j < 7; j++) {
          const a = j * 0.897 + Math.sin(waves * 0.9 + i) * 0.08,
            dx = Math.cos(a) * scale * 0.47,
            dy = Math.sin(a) * scale * 0.28;
          path(
            [
              tip,
              [tip[0] + dx * 0.48, tip[1] + dy * 0.48 - scale * 0.16],
              [tip[0] + dx, tip[1] + dy + scale * 0.025],
              [tip[0] + dx * 0.58, tip[1] + dy * 0.59 + scale * 0.02],
            ],
            ['#3c7c4f', '#64a856', '#4f8e50', '#84ae59'][j % 4],
          );
        }
      }
    }
    if (index === 4) {
      for (const s of [-1, 1])
        for (let row = 0; row < 4; row++) {
          const z = -10 - row * 0.6,
            x = s * (9.4 + row * 0.92),
            y = 0.9 + row * 0.5;
          poly(
            [
              [x - 0.43, y, z],
              [x + 0.43, y, z],
              [x + 0.43, y, z - 22],
              [x - 0.43, y, z - 22],
            ],
            '#926340',
          );
          for (let j = 0; j < 20; j++) {
            const point = project(x, y + 0.38 + Math.sin(waves * 4 + j) * 0.06, z - j * 1.02);
            oval(...point, 3.5, 5, ['#db7664', '#e8b959', '#54aa92', '#f2caad'][j % 4]);
          }
        }
    }
    for (let j = 25; j >= 0; j--) {
      const z = 4.12 - j * 0.338;
      poly(
        [
          [-5.4, 0.313, z],
          [5.4, 0.313, z],
          [5.4, 0.313, z - 0.324],
          [-5.4, 0.313, z - 0.324],
        ],
        ['#a9764c', '#b9875a', '#9b6d42', '#c29464'][j % 4],
      );
    }
    for (const target of [...world.targets].sort((a, b) => a.group.position.z - b.group.position.z)) {
      const { x, y, z } = target.group.position;
      const [px, py] = project(x, y, z),
        right = project(x + target.radius, y, z),
        top = project(x, y + target.radius, z);
      const rx = Math.abs(right[0] - px),
        ry = Math.abs(top[1] - py);
      path(
        [project(x - 0.64, 0, z), project(x - 0.28, y - 0.25, z)],
        null,
        '#6a5138',
        Math.max(2, rx * 0.13),
      );
      path(
        [project(x + 0.64, 0, z), project(x + 0.28, y - 0.25, z)],
        null,
        '#6a5138',
        Math.max(2, rx * 0.13),
      );
      [
        [1.07, '#9c6b40'],
        [1, '#f1ddb0'],
        [0.8, '#438986'],
        [0.61, '#f6deac'],
        [0.42, '#b75e4f'],
        [0.2, '#' + target.core.color.getHexString()],
      ].forEach(([size, fill]) => oval(px, py, rx * size, ry * size, fill));
    }
    const pip = world.pip.group.position;
    const [px, py] = project(pip.x, pip.y + 1, pip.z);
    const [, top] = project(pip.x, pip.y + 2, pip.z);
    const unit = Math.max(7, Math.abs(top - py));
    const turn = (state.aim.x - 0.5) * unit * 0.23;
    const angle = Math.sin(waves * 2.8) * unit * 0.02;
    oval(px, py + unit * 0.89, unit * 0.91, unit * 0.14, '#573f2964');
    oval(px - unit * 0.31, py + unit * 0.8, unit * 0.26, unit * 0.14, '#f7a52d');
    oval(px + unit * 0.31, py + unit * 0.8, unit * 0.26, unit * 0.14, '#f7a52d');
    oval(px, py + 0.2 * unit, unit * 0.7, unit * 0.76, '#855737');
    oval(px - unit * 0.66, py + unit * 0.25, unit * 0.23, unit * 0.48, '#68462e');
    oval(
      px + unit * 0.66,
      py + unit * 0.19 - state.draw * unit * 0.36,
      unit * 0.23,
      unit * 0.45,
      '#68462e',
    );
    oval(px + turn, py - unit * 0.56 + angle, unit * 0.77, unit * 0.63, '#966344');
    for (const s of [-1, 1]) {
      path(
        [
          [px + turn + s * unit * 0.37, py - unit * 0.84],
          [px + turn + s * unit * 0.58, py - unit * 1.37],
          [px + turn + s * unit * 0.72, py - unit * 0.8],
        ],
        '#8c5b3d',
      );
    }
    if (state.champion) {
      const tx = px + unit * 0.84,
        ty = py - unit * 0.39;
      oval(tx, ty, unit * 0.29, unit * 0.22, '#f5b846');
      path(
        [
          [tx, ty],
          [tx, ty + unit * 0.46],
        ],
        null,
        '#f9c95c',
        unit * 0.12,
      );
      oval(tx, ty + unit * 0.46, unit * 0.26, unit * 0.073, '#8e5833');
    } else {
      const bow = world.pip.bow.localToWorld(v(0, 0, 0));
      const [bx, by] = project(bow.x, bow.y, bow.z);
      c.beginPath();
      c.moveTo(bx, by - unit * 0.69);
      c.quadraticCurveTo(bx + unit * 0.48, by, bx, by + unit * 0.69);
      c.lineWidth = Math.max(2, unit * 0.087);
      c.strokeStyle = '#88462e';
      c.stroke();
      path(
        [
          [bx, by - unit * 0.69],
          [bx - unit * 0.41 * state.draw, by],
          [bx, by + unit * 0.69],
        ],
        null,
        '#fff2d1',
        1.4,
      );
    }
    for (const arrow of world.arrows) {
      const p = arrow.position,
        d = arrow.velocity.clone().normalize().multiplyScalar(0.77);
      path(
        [
          project(p.x - d.x, p.y - d.y, p.z - d.z),
          project(p.x + d.x * 0.45, p.y + d.y * 0.45, p.z + d.z * 0.45),
        ],
        null,
        '#ffebba',
        2,
      );
    }
  }
}
