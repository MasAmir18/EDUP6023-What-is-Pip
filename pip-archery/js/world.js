import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
import { CompatRenderer } from './compat-renderer.js?v=4';

const clamp = T.MathUtils.clamp;
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const material = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.84, ...extra });
const boxGeo = new T.BoxGeometry(1, 1, 1),
  sphereGeo = new T.SphereGeometry(1, 24, 16);
const coneGeo = new T.ConeGeometry(1, 1, 7),
  rockGeo = new T.IcosahedronGeometry(1, 1);
const pipeGeo = new T.CylinderGeometry(1, 1, 1, 10);
const discGeo = new T.CylinderGeometry(1, 1, 1, 48);
function mesh(group, geometry, mat, pos, scale) {
  const m = new T.Mesh(geometry, mat);
  m.position.set(...pos);
  m.scale.set(...scale);
  group.add(m);
  return m;
}
const box = (g, m, p, s) => mesh(g, boxGeo, m, p, s);
const ball = (g, m, p, s) => mesh(g, sphereGeo, m, p, s);
const cylinder = (g, m, a, b, r) => {
  const start = v(...a),
    end = v(...b),
    d = end.clone().sub(start);
  const obj = mesh(g, pipeGeo, m, start.clone().lerp(end, 0.5).toArray(), [r, d.length(), r]);
  obj.quaternion.setFromUnitVectors(v(0, 1), d.normalize());
  return obj;
};
function instanceStatic(group) {
  const batches = new Map();
  for (const item of [...group.children]) {
    if (!item.isMesh) continue;
    const key = [item.geometry.id, item.material.id, item.castShadow, item.receiveShadow].join('/');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(item);
  }
  for (const items of batches.values()) {
    if (items.length < 3) continue;
    const first = items[0],
      batch = new T.InstancedMesh(first.geometry, first.material, items.length);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    items.forEach((item, i) => {
      item.updateMatrix();
      batch.setMatrixAt(i, item.matrix);
      group.remove(item);
    });
    batch.computeBoundingSphere();
    group.add(batch);
  }
}
function seedRandom(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function makePip() {
  const group = new T.Group(),
    body = new T.Group(),
    head = new T.Group(),
    right = new T.Group(),
    left = new T.Group();
  group.add(body);
  const brown = material(0x855737),
    dark = material(0x654128),
    cream = material(0xf3d8a8),
    face = material(0xffefd2);
  const pale = material(0xfff9ec),
    navy = material(0x171e51, { roughness: 0.35 }),
    amber = material(0xffa919),
    mark = material(0xc39a67);
  ball(body, brown, [0, 1.02, 0], [0.8, 1.04, 0.62]).castShadow = true;
  ball(body, cream, [0, 0.92, -0.37], [0.56, 0.73, 0.32]);
  for (const y of [0.66, 0.86, 1.06])
    for (const x of [-0.21, 0, 0.21]) {
      const z = -0.37 - 0.31 * Math.sqrt(1 - (x / 0.58) ** 2 - ((y - 0.92) / 0.76) ** 2);
      const tip = ball(body, mark, [x, y, z], [0.072, 0.022, 0.022]);
      tip.rotation.z = x * 0.9;
    }
  head.position.y = 1.77;
  body.add(head);
  ball(head, brown, [0, 0, -0.04], [0.83, 0.73, 0.66]).castShadow = true;
  for (const side of [-1, 1]) {
    const ear = mesh(head, coneGeo, brown, [side * 0.58, 0.46, -0.08], [0.21, 0.46, 0.2]);
    ear.rotation.z = -side * 0.29;
    ball(head, face, [side * 0.38, -0.02, -0.48], [0.405, 0.435, 0.24]);
  }
  const eyes = new T.Group();
  head.add(eyes);
  for (const side of [-1, 1]) {
    ball(eyes, pale, [side * 0.36, 0.015, -0.66], [0.29, 0.308, 0.115]);
    ball(eyes, navy, [side * 0.35, 0.025, -0.757], [0.147, 0.152, 0.058]);
    ball(eyes, pale, [side * 0.35 - 0.044, 0.079, -0.805], [0.044, 0.047, 0.023]);
  }
  const beak = mesh(head, new T.ConeGeometry(0.19, 0.35, 3), amber, [0, -0.22, -0.69], [1, 1, 0.82]);
  beak.rotation.z = Math.PI;
  for (const side of [-1, 1]) {
    const foot = ball(body, amber, [side * 0.3, 0.12, -0.21], [0.23, 0.14, 0.32]);
    foot.castShadow = true;
    for (const offset of [-0.12, 0, 0.12])
      ball(body, amber, [side * 0.3 + offset, 0.11, -0.43], [0.077, 0.077, 0.13]);
  }
  right.position.set(0.62, 1.33, 0.02);
  left.position.set(-0.62, 1.33, 0.02);
  body.add(right, left);
  for (const [wing, side] of [
    [right, 1],
    [left, -1],
  ]) {
    ball(wing, dark, [side * 0.11, -0.31, 0], [0.23, 0.57, 0.32]).castShadow = true;
    for (let i = 0; i < 3; i++)
      ball(wing, brown, [side * (0.22 - i * 0.014), -0.27 - i * 0.13, 0.05], [0.13, 0.24, 0.21]);
  }
  const bow = new T.Group();
  body.add(bow);
  const wood = material(0x934729),
    gold = material(0xe8ae56),
    grip = material(0x343427);
  const stringMat = new T.LineBasicMaterial({ color: 0xffefd2 });
  const bowCurve = new T.CatmullRomCurve3([
    v(0, 0.92, 0.12),
    v(0, 0.62, -0.18),
    v(0, 0.3, -0.23),
    v(),
    v(0, -0.3, -0.23),
    v(0, -0.62, -0.18),
    v(0, -0.92, 0.12),
  ]);
  bow.add(new T.Mesh(new T.TubeGeometry(bowCurve, 32, 0.055, 8, false), wood));
  cylinder(bow, grip, [0, -0.16, 0], [0, 0.16, 0], 0.074);
  for (const y of [-0.2, 0.2, -0.89, 0.89])
    ball(bow, gold, [0, y, Math.abs(y) > 0.5 ? 0.1 : -0.08], [0.066, 0.062, 0.068]);
  const stringGeo = new T.BufferGeometry().setFromPoints([v(0, 0.92, 0.12), v(), v(0, -0.92, 0.12)]);
  const string = new T.Line(stringGeo, stringMat);
  string.frustumCulled = false;
  bow.add(string);
  return { group, body, head, eyes, right, left, bow, stringGeo };
}

const leafGeo = (() => {
  const geometry = new T.BufferGeometry();
  const vertices = [];
  for (let i = 0; i < 13; i++) {
    const t = i / 12,
      w = 0.38 * Math.sin(Math.PI * t) ** 0.64,
      y = Math.sin(t * Math.PI * 0.94) * 0.61 - 0.42 * t * t;
    vertices.push(t * 2.6, y, 0, t * 2.6, y - 0.15 * w, w, t * 2.6, y - 0.15 * w, -w);
  }
  const indices = [];
  for (let i = 0; i < 12; i++) {
    const a = 3 * i,
      b = a + 3;
    indices.push(a, a + 1, b, b, a + 1, b + 1, a, b, a + 2, b, b + 2, a + 2);
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
})();
const trunks = [material(0x88664b), material(0xa2835c), material(0x9b7451)],
  leaves = [0x347f4e, 0x509d50, 0x408c52, 0x76ac54].map((color) =>
    material(color, { side: T.DoubleSide }),
  );
const plume = material(0x9bb870, { side: T.DoubleSide }),
  boards = [0xae7746, 0xbc8854, 0xa46e41, 0xb27d48].map((color) => material(color));
const support = material(0x754c37),
  tan = material(0xffe2a7),
  charcoal = material(0x1a5c5b);
const flowerMats = [0xf76d61, 0xff9573, 0xffd05d, 0xf37da1].map((color) => material(color));
const waterfallMat = new T.MeshBasicMaterial({
  color: 0xabffff,
  transparent: true,
  opacity: 0.68,
  side: T.DoubleSide,
  depthWrite: false,
});
const froth = new T.MeshBasicMaterial({
  color: 0xd8fffa,
  transparent: true,
  opacity: 0.46,
  depthWrite: false,
});

export class World {
  constructor(container) {
    this.container = container;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.software = !context;
    this.renderer = context
      ? new T.WebGLRenderer({ canvas, context, antialias: true })
      : new CompatRenderer(container);
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.27;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(52, 1, 0.15, 330);
    this.camera.position.set(5, 3, 7);
    this.environment = new T.Group();
    this.scene.add(this.environment);
    this.foreground = new T.Group();
    this.scene.add(this.foreground);
    this.targets = [];
    this.arrows = [];
    this.pip = makePip();
    this.scene.add(this.pip.group);
    this.trophy = new T.Group();
    const cup = material(0xf6ba43, { metalness: 0.58, roughness: 0.31 });
    const goblet = new T.LatheGeometry(
      [
        new T.Vector2(0.18, 0),
        new T.Vector2(0.18, 0.12),
        new T.Vector2(0.08, 0.16),
        new T.Vector2(0.095, 0.4),
        new T.Vector2(0.22, 0.44),
        new T.Vector2(0.34, 0.6),
        new T.Vector2(0.38, 0.86),
        new T.Vector2(0.32, 0.86),
        new T.Vector2(0.28, 0.62),
      ],
      32,
    );
    this.trophy.add(new T.Mesh(goblet, cup));
    box(this.trophy, support, [0, -0.05, 0], [0.55, 0.11, 0.44]);
    for (const side of [-1, 1]) {
      const handle = mesh(
        this.trophy,
        new T.TorusGeometry(0.21, 0.029, 8, 24),
        cup,
        [side * 0.38, 0.63, 0],
        [0.8, 1, 1],
      );
      handle.rotation.z = side * 0.12;
    }
    this.scene.add(this.trophy);
    this.trophy.visible = false;
    this.ambient = new T.HemisphereLight(0xf2fffa, 0x7b694a, 2.15);
    this.scene.add(this.ambient);
    this.sun = new T.DirectionalLight(0xffe7b6, 2.7);
    this.sun.position.set(-24, 31, 12);
    this.sun.target.position.set(0, 0, -12);
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, {
      left: -22,
      right: 22,
      top: 32,
      bottom: -29,
      near: 1,
      far: 92,
    });
    this.sun.shadow.mapSize.set(1536, 1536);
    this.sun.shadow.normalBias = 0.046;
    this.scene.add(this.sun, this.sun.target);
    this.skyMat = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { tint: { value: new T.Color() } },
      vertexShader:
        'varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec3 p; uniform vec3 tint; void main(){vec3 d=normalize(p); float h=max(0.,d.y); vec3 c=mix(tint*.55+vec3(.43,.43,.32),tint*.94,smoothstep(0.,.71,h)); float s=pow(max(dot(d,normalize(vec3(-.63,.37,-.69))),0.),75.); c=mix(c,vec3(1.,.92,.73),s*.83); gl_FragColor=vec4(c,1.); #include <colorspace_fragment>\n}'.replace(
          ' #include',
          '\n#include',
        ),
    });
    const sky = new T.Mesh(new T.SphereGeometry(290, 32, 20), this.skyMat);
    sky.frustumCulled = false;
    this.scene.add(sky);
    this.waterMat = new T.ShaderMaterial({
      uniforms: { time: { value: 0 }, tint: { value: new T.Color() } },
      side: T.DoubleSide,
      vertexShader:
        'varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 p; uniform float time; uniform vec3 tint; void main(){float w=sin(p.x*.22+p.y*.87+time*.9)+.55*sin(p.x*.71-p.y*.15-time*.7); float r=pow(max(.0,sin(p.y*2.2+sin(p.x*.23+time*.3)+time*.66)),17.); float gl=pow(max(.0,sin(p.x*.83+p.y*.32+time*.17)),15.); vec3 c=tint*(1.03+.12*w)+vec3(.17,.30,.24)*r*gl; gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}',
    });
    container.append(this.renderer.domElement);
    this.quality('medium');
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  quality(preset) {
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio, preset === 'high' ? 1.75 : preset === 'medium' ? 1.3 : 1),
    );
    this.renderer.shadowMap.enabled = preset !== 'low';
    this.sun.shadow.needsUpdate = true;
    this.resize();
  }
  resize() {
    const w = this.container.clientWidth,
      h = this.container.clientHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }
  load(level, index) {
    if (this.environment.children.length) {
      const materials = new Set(),
        geometries = new Set();
      this.environment.traverse((o) => {
        if (o.userData.uniqueMaterial) materials.add(o.material);
        if (o.userData.uniqueGeometry) geometries.add(o.geometry);
      });
      materials.forEach((m) => m.dispose());
      geometries.forEach((g) => g.dispose());
    }
    this.environment.clear();
    this.clearTargets();
    this.clearArrows();
    this.palms = [];
    this.waterfalls = [];
    this.flags = [];
    this.level = level;
    this.index = index;
    this.skyMat.uniforms.tint.value.set(level.sky);
    this.waterMat.uniforms.tint.value.set(level.sea);
    this.scene.fog = new T.FogExp2(level.sky, 0.0105);
    this.sun.color.set(index === 3 ? 0xffc184 : 0xffe9be);
    const g = this.environment,
      r = seedRandom(678 + index * 241);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const land = material(level.grass),
      hill = material(level.hill, { flatShading: true }),
      rock = material(level.rock, { flatShading: true }),
      sand = material(level.sand),
      shade = material(new T.Color(level.grass).multiplyScalar(0.74));
    const ocean = new T.Mesh(new T.PlaneGeometry(410, 330), this.waterMat);
    ocean.userData.uniqueGeometry = true;
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, index === 3 ? -13 : -2.15, -50);
    g.add(ocean);
    const base = mesh(g, rockGeo, rock, [0, -4, -16], [19, 4, 32]);
    base.receiveShadow = true;
    mesh(g, rockGeo, sand, [0, -2.06, -16], [19.8, 2.18, 32]);
    const turf = mesh(g, rockGeo, land, [0, -1.86, -16], [18.8, 2.05, 30]);
    turf.receiveShadow = true;
    [base, turf].forEach((o) => (o.userData.uniqueMaterial = true));
    const lane = box(g, sand, [0, 0.03, -17], [15, 0.12, 36]);
    lane.receiveShadow = true;
    lane.userData.uniqueMaterial = true;
    for (let j = 0; j < 9; j++) box(g, shade, [0, 0.101, -6 - j * 3.45], [14.5, 0.022, 0.03]);
    box(g, support, [0, 0.035, -0.2], [11.1, 0.34, 9.5]);
    for (let i = 0; i < 26; i++)
      box(g, pick(boards), [0, 0.24, 4.1 - i * 0.338], [10.8, 0.15, 0.325]).receiveShadow = true;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const z = 3.8 - i * 2.52;
        box(g, support, [side * 5.15, 0.91, z], [0.23, 1.33, 0.23]).castShadow = true;
        box(g, tan, [side * 5.15, 1.59, z], [0.29, 0.11, 0.29]);
        if (i < 3) {
          box(g, support, [side * 5.15, 1.2, z - 1.26], [0.12, 0.13, 2.52]);
          box(g, boards[1], [side * 5.15, 0.7, z - 1.26], [0.11, 0.1, 2.52]);
        }
      }
      for (let i = 0; i < 3; i++) this.flag(g, side * (7.2 + i * 0.6), -7 - i * 9, side, i);
    }
    for (let i = 0; i < 28; i++) {
      const x = (i - 13.5) * 10 + (r() - 0.5) * 9,
        z = -84 - r() * 67;
      const h = 6 + r() * 25,
        w = 7 + r() * 18;
      const m = mesh(g, rockGeo, hill, [x, -3 + h * 0.27, z], [w, h, 9 + r() * 21]);
      m.rotation.y = r() * 6;
      m.userData.uniqueMaterial = true;
    }
    const cliffX = index === 2 ? [-20, 20] : [-33, 33];
    if (index !== 4)
      for (const side of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const x = cliffX[side === -1 ? 0 : 1] + side * r() * 14,
            z = -34 - r() * 24;
          const height = 3 + r() * (index === 2 ? 17 : 8);
          mesh(
            g,
            rockGeo,
            rock,
            [x, height * 0.14 - 1, z],
            [3 + r() * 6, height, 4 + r() * 6],
          ).rotation.y = r() * 3;
          mesh(
            g,
            rockGeo,
            hill,
            [x, height * 0.72 - 1, z],
            [4 + r() * 4, height * 0.38, 5 + r() * 6],
          ).rotation.y = r() * 3;
        }
      }
    for (let i = 0; i < 14; i++) {
      const x = (r() - 0.5) * 175,
        y = 19 + r() * 29,
        z = -62 - r() * 54;
      const cloud = material(0xffffff, { transparent: true, opacity: 0.42, depthWrite: false });
      for (let j = 0; j < 3; j++) {
        const o = ball(
          g,
          cloud,
          [x + j * 4, y + r() * 1.5, z + r() * 2],
          [4 + r() * 6, 1 + r() * 1.5, 3],
        );
        o.userData.uniqueMaterial = true;
      }
    }
    const vegetation = new T.Group();
    g.add(vegetation);
    for (const side of [-1, 1]) {
      const count = index === 1 ? 25 : 14;
      for (let i = 0; i < count; i++) {
        const z = 4 - i * (45 / count) - r() * 2,
          x = side * (9 + r() * 6);
        this.palm(vegetation, x, z, index === 1 ? 3 + r() * 4 : 3.8 + r() * 3.8, r, side);
      }
      for (let i = 0; i < 78; i++) {
        const x = side * (7.25 + r() * 9),
          z = 5 - r() * 46;
        const s = 0.24 + r() * 1.4;
        mesh(
          vegetation,
          rockGeo,
          i % 3 === 0 ? shade : land,
          [x, s * 0.22 - 0.12, z],
          [s, s * 0.55, s * 0.8],
        ).rotation.y = r() * 3;
        if (i % 3 === 0) {
          for (let j = 0; j < 4; j++) {
            const h = 0.22 + r() * 0.62;
            cylinder(vegetation, leaves[0], [x, 0, z], [x + 0.16 * j, h, z + j * 0.12], 0.024);
            const flower = mesh(
              vegetation,
              rockGeo,
              pick(flowerMats),
              [x + 0.16 * j, h, z + j * 0.12],
              [0.13, 0.105, 0.13],
            );
            flower.rotation.y = r() * 4;
          }
        }
      }
    }
    instanceStatic(vegetation);
    const plantGeo = new T.BufferGeometry();
    const plantPos = [],
      plantColor = [];
    for (let i = 0; i < 570; i++) {
      const x = (r() > 0.5 ? 1 : -1) * (7.25 + r() * 9),
        z = 5 - r() * 46,
        h = 0.13 + r() * 0.48;
      const color = new T.Color(i % 2 ? 0x5e9542 : 0x9bc061);
      plantPos.push(x - 0.051, 0, z, x + 0.049, 0, z, x + (r() - 0.5) * 0.5, h, z - 0.15);
      for (let j = 0; j < 3; j++) plantColor.push(color.r, color.g, color.b);
    }
    plantGeo.setAttribute('position', new T.Float32BufferAttribute(plantPos, 3));
    plantGeo.setAttribute('color', new T.Float32BufferAttribute(plantColor, 3));
    plantGeo.computeVertexNormals();
    const plants = new T.Mesh(plantGeo, material(0xffffff, { vertexColors: true, side: T.DoubleSide }));
    plants.userData.uniqueGeometry = plants.userData.uniqueMaterial = true;
    g.add(plants);
    if (index === 2 || index === 0)
      this.falls(g, index === 2 ? [-15, 15] : [18], index === 2 ? -42 : -56);
    if (index === 4) this.stadium(g, r);
    if (index === 1) this.bridge(g);
    if (index === 3) {
      for (let i = 0; i < 15; i++) {
        const o = ball(
          g,
          froth,
          [(i % 2 ? 1 : -1) * (19 + r() * 28), -4 + r() * 2, -12 - r() * 45],
          [3 + r() * 8, 0.5 + r(), 4 + r() * 6],
        );
        this.waterfalls.push({ o, base: o.position.y, phase: r() * 6 });
      }
    }
    this.pip.group.position.set(-0.86, 0.315, -0.18);
  }
  flag(g, x, z, side, i) {
    cylinder(g, tan, [x, 0, z], [x, 4.4, z], 0.061);
    const geo = new T.PlaneGeometry(1.52, 0.85, 12, 5);
    const m = material([0xe96c53, 0xe9b756, 0x288e82][i], { side: T.DoubleSide });
    const flag = new T.Mesh(geo, m);
    flag.position.set(x + side * 0.76, 3.94, z);
    flag.userData.uniqueGeometry = flag.userData.uniqueMaterial = true;
    g.add(flag);
    const edge = box(g, tan, [x + side * 0.73, 3.96, z + 0.05], [0.92, 0.06, 0.04]);
    this.flags.push({ flag, edge, side });
  }
  palm(g, x, z, h, r, side) {
    const curve = new T.CatmullRomCurve3([
      v(x, 0, z),
      v(x - side * 0.22, h * 0.32, z),
      v(x - side * 0.71, h * 0.72, z + 0.11),
      v(x - side * 1.18, h, z + 0.32),
    ]);
    for (let i = 0; i < 11; i++) {
      const lo = curve.getPoint(i / 11),
        hi = curve.getPoint((i + 1) / 11);
      const section = cylinder(g, trunks[i % 3], lo.toArray(), hi.toArray(), 0.16 - 0.005 * i);
      section.castShadow = i < 3;
    }
    const crown = new T.Group();
    crown.position.copy(curve.getPoint(1));
    g.add(crown);
    const phase = r() * 6;
    const size = 0.72 + r() * 0.39;
    for (let i = 0; i < 8; i++) {
      const leaf = mesh(crown, leafGeo, leaves[i % 4], [0, 0, 0], [size, 0.88 * size, size]);
      leaf.rotation.y = phase + (i * Math.PI) / 4;
      leaf.rotation.z = ((i % 3) - 1) * 0.14;
    }
    for (let i = 0; i < 4; i++) {
      const leaf = mesh(crown, leafGeo, plume, [0, 0.08, 0], [size * 0.65, size * 0.72, size * 0.65]);
      leaf.rotation.y = phase + i * 1.57;
      leaf.rotation.z = 0.33;
    }
    this.palms.push({ crown, phase });
  }
  falls(g, positions, z) {
    for (const x of positions) {
      const floor = -1,
        top = this.index === 2 ? 11 : 6;
      for (let i = 0; i < 9; i++) {
        const ribbon = new T.Mesh(new T.PlaneGeometry(0.48, top - floor), waterfallMat);
        ribbon.position.set(x - 1.8 + i * 0.45, (top + floor) / 2, z + 0.2 * Math.sin(i));
        g.add(ribbon);
        ribbon.userData.uniqueGeometry = true;
        this.waterfalls.push({ o: ribbon, base: ribbon.position.y, phase: i });
      }
      for (let i = 0; i < 10; i++) {
        const foam = ball(
          g,
          froth,
          [x + (i - 4.5) * 0.46, floor + 0.12, z + 0.4 + (i % 3) * 0.35],
          [0.75, 0.29, 0.45],
        );
        this.waterfalls.push({ o: foam, base: foam.position.y, phase: i });
      }
    }
  }
  bridge(g) {
    const water = box(g, material(0x429e90, { roughness: 0.42 }), [10, -0.01, -21], [18, 0.07, 2.8]);
    water.userData.uniqueMaterial = true;
    for (let i = 0; i < 12; i++)
      box(g, boards[i % 4], [10, 0.19 + i * (11 - i) * 0.006, -23.1 + i * 0.38], [2.9, 0.14, 0.35]);
    for (const x of [8.5, 11.5])
      for (const z of [-23, -21, -19]) box(g, support, [x, 0.62, z], [0.16, 1.03, 0.16]);
    for (const x of [8.5, 11.5]) cylinder(g, boards[1], [x, 1.08, -23.1], [x, 1.08, -18.9], 0.072);
  }
  stadium(g, r) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        box(g, boards[i], [side * (10.7 + i * 1.23), 0.6 + i * 0.52, -20], [1.3, 1.1, 23]);
        for (let j = 0; j < 25; j++) {
          const x = side * (10.7 + i * 1.23),
            y = 1.3 + i * 0.52,
            z = -9 - j * 0.91;
          ball(g, flowerMats[j % 4], [x, y, z], [0.26, 0.32, 0.25]);
          const head = ball(g, tan, [x, y + 0.37, z], [0.175, 0.182, 0.175]);
          this.waterfalls.push({ o: head, base: y + 0.37, phase: r() * 6 });
        }
      }
      cylinder(g, charcoal, [side * 14, 0, -28], [side * 14, 9, -28], 0.095);
      box(g, tan, [side * 14, 9, -28], [1.36, 0.54, 0.38]);
    }
    box(g, support, [0, 1, -37], [18, 2, 1.1]);
    box(g, charcoal, [0, 3.8, -37], [6, 1.1, 0.5]);
  }
  clearTargets() {
    for (const item of this.targets) {
      this.foreground.remove(item.group);
      item.disposables.forEach((mat) => mat.dispose());
    }
    this.targets = [];
  }
  setTargets(options, assist) {
    this.clearTargets();
    this.targets = options.map((word, i) => {
      const group = new T.Group();
      this.foreground.add(group);
      const radius = this.level.radius * (assist ? 1.13 : 1);
      const rim = material(0xc49759),
        core = material(0xe3ad61);
      const targetColors = [0xeed9a9, 0x3d9290, 0xf5daad, 0xbf6450];
      const discs = [rim, ...targetColors.map((color) => material(color)), core];
      const layers = [1.04, 1, 0.8, 0.61, 0.42, 0.2];
      layers.forEach((r, k) => {
        const layer = mesh(
          group,
          discGeo,
          discs[k],
          [0, 0, 0.023 * k],
          [radius * r, k ? 0.036 : 0.23, radius * r],
        );
        layer.rotation.x = Math.PI / 2;
        layer.castShadow = k === 0;
      });
      const stand = new T.Group();
      group.add(stand);
      cylinder(stand, support, [-0.64, -2.55, -0.37], [-0.29, -0.32, -0.16], 0.083);
      cylinder(stand, support, [0.64, -2.55, -0.37], [0.29, -0.32, -0.16], 0.083);
      box(stand, boards[1], [0, -radius - 0.24, 0.05], [1.6, 0.23, 0.17]);
      return {
        word,
        group,
        radius,
        baseX: (i - 1.5) * 3.75,
        baseY: 2.62 + (this.index === 0 ? 0 : [0.09, 0.51, -0.21, 0.3][i]),
        baseZ: -this.level.distance + (this.index > 1 ? [1.7, -0.9, 1.1, -2][i] : 0),
        core,
        disposables: discs,
      };
    });
    this.moveTargets(0);
  }
  moveTargets(time) {
    const portrait = Math.min(1, this.camera.aspect / 0.95);
    this.targets.forEach((target, index) => {
      const sway =
        this.level.moving && (this.index !== 4 || index % 2 === 1)
          ? Math.sin(time * 0.91 + index * 1.4)
          : 0;
      target.group.position.set(
        target.baseX * Math.max(0.53, portrait) + sway * 0.4 * portrait,
        target.baseY + sway * 0.22,
        target.baseZ,
      );
      if (portrait < 0.77) target.group.position.y += index % 2 === 0 ? -0.48 : 0.86;
    });
  }
  project(point) {
    const screen = point.clone().project(this.camera);
    return {
      x: ((screen.x + 1) * innerWidth) / 2,
      y: ((1 - screen.y) * innerHeight) / 2,
      visible: screen.z < 1,
    };
  }
  direction(screenX, screenY) {
    return v(screenX * 2 - 1, 1 - screenY * 2, 0.4)
      .unproject(this.camera)
      .sub(this.camera.position)
      .normalize();
  }
  targetPoint(target) {
    return this.project(target.group.position);
  }
  labelPoint(target) {
    return this.project(target.group.position.clone().add(v(0, -target.radius - 0.29, 0.18)));
  }
  launch(x, y, tension, wind, assist) {
    const origin = this.pip.bow.localToWorld(v(0, 0, -0.13));
    const direction = this.direction(x, y);
    if (direction.z > -0.25) return null;
    const depth = this.level.distance;
    const cameraTime = (-depth - this.camera.position.z) / direction.z;
    const aim = this.camera.position.clone().addScaledVector(direction, cameraTime);
    const speed = 25 + tension * 24,
      flight = origin.distanceTo(aim) / speed;
    const gravity = assist ? 3.6 : 7.2;
    aim.y += gravity * flight * flight * (assist ? 0.49 : 0.31);
    const velocity = aim.sub(origin).normalize().multiplyScalar(speed);
    const root = new T.Group();
    cylinder(root, tan, [0, 0, -0.47], [0, 0, 0.44], 0.026);
    const point = mesh(root, coneGeo, charcoal, [0, 0, 0.53], [0.068, 0.22, 0.068]);
    point.rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const f = new T.Group();
      f.rotation.z = i * 2.094;
      root.add(f);
      box(f, flowerMats[1], [0, 0.08, -0.32], [0.029, 0.14, 0.2]);
    }
    const tailGeo = new T.BufferGeometry().setFromPoints([origin, origin]);
    const tailMat = new T.LineBasicMaterial({ color: 0xffedb7, transparent: true, opacity: 0.65 });
    const trail = new T.Line(tailGeo, tailMat);
    trail.frustumCulled = false;
    this.foreground.add(root, trail);
    const arrow = {
      root,
      trail,
      tailGeo,
      tailMat,
      velocity,
      gravity,
      wind: wind * (assist ? 0.22 : 1),
      position: origin.clone(),
      age: 0,
    };
    this.arrows.push(arrow);
    this.poseArrow(arrow);
    return arrow;
  }
  poseArrow(arrow) {
    arrow.root.position.copy(arrow.position);
    arrow.root.quaternion.setFromUnitVectors(v(0, 0, 1), arrow.velocity.clone().normalize());
    const tip = arrow.tailGeo.getAttribute('position');
    const end = arrow.position.clone().addScaledVector(arrow.velocity, -0.042);
    tip.setXYZ(0, ...end.toArray());
    tip.setXYZ(1, ...arrow.position.toArray());
    tip.needsUpdate = true;
  }
  step(arrow, delta, assist) {
    if (!arrow || arrow.done) return null;
    const p = arrow.position.clone(),
      q = p.clone().addScaledVector(arrow.velocity, delta);
    q.x += 0.5 * arrow.wind * delta * delta;
    q.y -= 0.5 * arrow.gravity * delta * delta;
    arrow.velocity.x += arrow.wind * delta;
    arrow.velocity.y -= arrow.gravity * delta;
    arrow.age += delta;
    const candidates = [];
    for (const target of this.targets) {
      const center = target.group.position,
        z = center.z + 0.22;
      if (p.z >= z && q.z <= z) {
        const t = (p.z - z) / (p.z - q.z),
          hit = p.clone().lerp(q, t);
        const ratio = Math.hypot(hit.x - center.x, hit.y - center.y) / target.radius;
        if (ratio <= (assist ? 1.12 : 1)) candidates.push({ target, hit, ratio, t });
      }
    }
    candidates.sort((a, b) => a.t - b.t);
    const impact = candidates[0];
    if (impact) {
      arrow.position.copy(impact.hit).addScaledVector(arrow.velocity.clone().normalize(), -0.38);
      this.poseArrow(arrow);
      arrow.done = true;
      arrow.trail.visible = false;
      return impact;
    }
    arrow.position.copy(q);
    this.poseArrow(arrow);
    if (q.y < 0.1 || q.z < -54 || arrow.age > 2.2) {
      arrow.done = true;
      arrow.trail.visible = false;
      return { miss: true };
    }
    return null;
  }
  clearArrows() {
    for (const arrow of this.arrows) {
      this.foreground.remove(arrow.root, arrow.trail);
      arrow.tailGeo.dispose();
      arrow.tailMat.dispose();
    }
    this.arrows = [];
  }
  draw(time, delta, state) {
    const { playing, draw, aim, reaction, flight, cinematic, champion, walk } = state;
    this.waterMat.uniforms.time.value = time;
    for (const { crown, phase } of this.palms) {
      crown.rotation.z = Math.sin(time * 0.79 + phase) * 0.075;
      crown.rotation.x = Math.cos(time * 0.53 + phase) * 0.054;
    }
    for (const { o, base, phase } of this.waterfalls)
      o.position.y = base + Math.sin(time * 3 + phase) * 0.13;
    for (const { flag, edge, side } of this.flags) {
      const positions = flag.geometry.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i),
          y = positions.getY(i),
          weight = (x * side + 0.76) / 1.52;
        positions.setZ(i, Math.sin(time * 4.8 + x * 6 + y * 2) * 0.2 * weight);
      }
      positions.needsUpdate = true;
      edge.position.z = flag.position.z + Math.sin(time * 4.8) * 0.075;
    }
    const pip = this.pip;
    const cheer = reaction?.correct ? Math.max(0, Math.sin(reaction.age * 10)) * 0.35 : 0;
    const settle = reaction && !reaction.correct ? Math.sin(reaction.age * 11) * 0.13 : 0;
    const stride = playing ? Math.max(0, 1 - walk * 1.65) : 0;
    pip.group.position.set(
      playing ? -1.08 : -1.54,
      0.315 + cheer + Math.abs(Math.sin(walk * 18)) * 0.09 * stride,
      playing ? -0.15 + stride * 1.3 : 1.75,
    );
    this.trophy.visible = champion;
    this.trophy.position.set(-0.49, 1.48 + cheer, 1.23);
    this.trophy.rotation.y = time * 0.8;
    pip.group.rotation.y = playing ? (aim.x - 0.5) * -0.68 : Math.PI + Math.sin(time * 0.7) * 0.14;
    pip.body.scale.y = 1 + Math.sin(time * 2.8) * 0.018;
    pip.head.rotation.y = playing ? (aim.x - 0.5) * -0.54 : settle;
    pip.head.rotation.x = playing ? (aim.y - 0.5) * -0.52 : settle;
    const blink = time % 4.4;
    pip.eyes.scale.y = blink > 0.03 && blink < 0.15 ? 0.09 : 1;
    pip.left.rotation.x = playing ? 1.13 + draw * 0.34 : Math.sin(time * 1.5) * 0.2 + 0.22;
    pip.right.rotation.x = playing ? 0.88 + draw * 0.55 : champion ? 0.92 : 0.4;
    pip.left.rotation.z = -cheer - 0.14;
    pip.right.rotation.z = cheer + 0.15;
    pip.bow.position.set(0.83, 1.64, -0.74);
    pip.bow.rotation.x = playing ? (aim.y - 0.5) * -0.96 : 0.15;
    pip.bow.rotation.y = playing ? (aim.x - 0.5) * -0.78 : -0.2;
    pip.bow.rotation.z = playing ? 0.035 : -0.24;
    pip.stringGeo.getAttribute('position').setZ(1, 0.12 + draw * 0.58);
    pip.stringGeo.getAttribute('position').needsUpdate = true;
    const wide = this.camera.aspect < 0.87;
    const desired = playing
      ? v(wide ? 0 : 0.35, 3.14 - draw * 0.12, wide ? 7.2 : 5.6 - draw * 0.46)
      : v(-2.4, 3.35, 7.3);
    const look = playing
      ? v((aim.x - 0.5) * 0.42, 2.65 + (0.5 - aim.y) * 0.31, -18)
      : v(-2.8, 2.66, -16);
    if (flight && cinematic) {
      desired.x += 0.23;
      look.x += 0.4;
    }
    const easing = 1 - Math.exp(-delta * 7);
    this.camera.position.lerp(desired, easing);
    this.camera.lookAt(look);
    this.camera.fov = T.MathUtils.lerp(
      this.camera.fov,
      playing ? (wide ? 65 : 49 - draw * 3) : 50,
      easing,
    );
    this.camera.updateProjectionMatrix();
    this.scene.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera, this, state);
  }
}
