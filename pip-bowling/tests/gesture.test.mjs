import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BowlingGesture, sensorVector } from '../js/gesture.js';

const radians = (degrees) => (degrees * Math.PI) / 180;

test('a gentle swing still registers after waiting at the start', () => {
  const swing = new BowlingGesture();
  swing.hold(0, 0);
  swing.update({ tilt: radians(-4.8), now: 1400 });
  swing.update({ tilt: radians(-8), now: 1510 });
  swing.update({ tilt: radians(-4), now: 1730 });
  assert.equal(swing.phase, 'forward');
  assert.ok(swing.release(2440)?.power > 0.25);
});

test('a sideways grip can use the other rotation axis', () => {
  const swing = new BowlingGesture();
  swing.hold(0, 0, radians(18));
  swing.update({ tilt: 0, bank: radians(28), now: 110 });
  swing.update({ tilt: 0, bank: radians(41), now: 180 });
  swing.update({ tilt: 0, bank: radians(26), now: 360 });
  assert.equal(swing.phase, 'forward');
  assert.ok(swing.release(420));
});

test('acceleration alone can detect a swing away from the phone Z axis', () => {
  const swing = new BowlingGesture();
  swing.hold(0, 0);
  swing.update({ acceleration: [0.0, 1.6, 0.1], now: 60 });
  swing.update({ acceleration: [0.1, 1.7, 0], now: 95 });
  assert.equal(swing.phase, 'back');
  swing.update({ acceleration: [0, -1.8, 0.01], now: 185 });
  assert.equal(swing.phase, 'forward');
  assert.ok(swing.release(350));
});

test('missing data, incomplete swings and stale releases still require a retry', () => {
  const swing = new BowlingGesture();
  assert.equal(sensorVector({ x: null, y: undefined, z: null }), null);
  assert.deepEqual(sensorVector({ x: null, y: 2, z: null }), [0, 2, 0]);
  swing.hold(0, 0);
  swing.update({ tilt: radians(8), now: 100 });
  assert.equal(swing.release(170), null);
  swing.hold(0, 0);
  swing.update({ tilt: radians(8), now: 100 });
  swing.update({ tilt: radians(2), now: 200 });
  assert.equal(swing.phase, 'forward');
  assert.equal(swing.release(1700), null);
});

test('a late release can still rehearse the step in strict mode', () => {
  const swing = new BowlingGesture();
  swing.hold(0, 0, 0, false);
  swing.update({ tilt: radians(13), now: 100 });
  swing.update({ tilt: radians(4), now: 200 });
  assert.equal(swing.phase, 'forward');
  assert.equal(swing.release(920), null);
});
