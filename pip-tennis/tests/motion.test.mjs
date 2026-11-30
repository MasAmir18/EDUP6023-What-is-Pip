import assert from 'node:assert/strict';
import test from 'node:test';
import { orientation, relativeAim, SwingDetector } from '../js/motion.js';

function simulate(events, gentle = false) {
  const shots = [];
  const detector = new SwingDetector(
    () => {},
    (shot) => shots.push(shot),
  );
  let time = 0;
  for (const [x, y, aim, dt = 16] of events) {
    time += dt;
    detector.feed({ time, aim, gentle, event: { acceleration: { x, y, z: 0 } } });
  }
  detector.reset();
  return shots;
}
const gesture = (x, y, aim) => [
  [x * 0.75, y * 0.75, aim],
  [x, y, -aim],
  [x * 0.9, y * 0.9, -aim],
  [0, 0, -aim],
];

test('isolated spikes are ignored, real gestures use the starting aim and measured strength', () => {
  assert.equal(
    simulate([
      [12, 0, 0.5],
      [0, 0, 0.45],
      [0, 0, -0.4],
      [0, 0, 0.6],
    ]).length,
    0,
  );
  const weak = simulate(gesture(3.5, 0, 0.62));
  const strong = simulate(gesture(8, 0, 0.62));
  assert.equal(weak[0].x, 0.62);
  assert.equal(strong[0].stroke, 'forehand');
  assert.ok(strong[0].power > weak[0].power);
  assert.equal(simulate(gesture(-7, 0, 0))[0].stroke, 'backhand');
  assert.equal(simulate(gesture(0, 8, 0))[0].stroke, 'lob');
  assert.equal(simulate(gesture(0, -8, 0))[0].stroke, 'smash');
});

test('a swing suppresses duplicates and recovers without another arm tap', () => {
  const shots = simulate([
    ...gesture(7, 0, 0.3),
    ...gesture(-6, 0, 0.2),
    [0, 0, 0, 340],
    ...gesture(-6, 0, -0.5),
  ]);
  assert.equal(shots.length, 2);
  assert.equal(shots[0].stroke, 'forehand');
  assert.equal(shots[1].stroke, 'backhand');
});

test('Learning Rally accepts a short, gentle flick and preserves its starting aim', () => {
  const flick = [
    [1.3, 0, -2 / 3],
    [1.5, 0, 2 / 3],
    [0, 0, 2 / 3],
    [0, 0, 2 / 3],
  ];
  assert.equal(simulate(flick).length, 0);
  const [shot] = simulate(flick, true);
  assert.equal(shot.x, -2 / 3);
  assert.equal(shot.power, 0.26);
  assert.equal(shot.stroke, 'forehand');
  assert.equal(simulate([flick[0], ...flick.slice(2)], true).length, 0);
});

test('the second confirming sample registers the swing before the power peak arrives', () => {
  const events = [];
  const detector = new SwingDetector(
    (shot) => events.push(['start', shot]),
    (shot) => events.push(['power', shot]),
  );
  const feed = (time, x, aim) =>
    detector.feed({ time, aim, gentle: true, event: { acceleration: { x, y: 0, z: 0 } } });
  feed(0, 1.35, -2 / 3);
  assert.equal(events.length, 0);
  feed(16, 1.5, 2 / 3);
  assert.deepEqual(
    events.map(([type]) => type),
    ['start'],
  );
  const start = events[0][1];
  assert.equal(start.x, -2 / 3);
  assert.equal(start.age, 16);
  feed(32, 12, 2 / 3);
  feed(48, 0, 2 / 3);
  assert.deepEqual(
    events.map(([type]) => type),
    ['start', 'power'],
  );
  const power = events[1][1];
  assert.equal(power.x, start.x);
  assert.ok(power.power > start.power);
  detector.reset();
});

test('the power stage finishes even if no more sensor samples arrive', async () => {
  const { promise, resolve } = Promise.withResolvers();
  const detector = new SwingDetector(() => {}, resolve);
  for (const time of [0, 16])
    detector.feed({ time, aim: 0, event: { acceleration: { x: 3, y: 0, z: 0 } } });
  const shot = await promise;
  assert.equal(shot.x, 0);
  assert.ok(shot.power > 0.26);
});

test('aim calibrates across heading wrap and works without a compass', () => {
  const base = orientation({ alpha: 359, beta: 0, gamma: 0 });
  const near = orientation({ alpha: 1, beta: 0, gamma: 0 });
  assert.equal(relativeAim(near, base), 0);
  const tilted = orientation({ alpha: null, beta: 8, gamma: 41 });
  const stable = orientation({ alpha: null, beta: 8, gamma: 4 });
  assert.ok(relativeAim(tilted, stable) > 0.9);
  assert.equal(relativeAim(stable, stable), 0);
});
