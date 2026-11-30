import assert from 'node:assert/strict';
import test from 'node:test';
import { courts, modes } from '../js/courts.js';
import { makeBall, Rally, stepBall, targetZone, WIDTH } from '../js/rally.js';

test('the first physical bounce selects the zone, and the net stops low balls first', () => {
  for (const count of [3, 4]) {
    for (let i = 0; i < count; i++) {
      const goal = { x: WIDTH * (((i + 0.5) * 2) / count - 1), z: -9 };
      const ball = makeBall({ x: -2, y: 1.4, z: 8.6 }, goal, 1.6, 0.9);
      let event;
      for (let t = 0; t < 240 && !event; t++) event = stepBall(ball, 1 / 120);
      assert.equal(event.kind, 'bounce');
      assert.ok(Math.abs(goal.x - event.x) < 0.02);
      assert.equal(targetZone(event.x, event.z, count), i);
    }
  }
  const low = makeBall({ x: 0, y: 0.55, z: 8.6 }, { x: 0, z: -8 }, 0.45);
  let net;
  for (let t = 0; t < 100 && !net; t++) net = stepBall(low, 1 / 120);
  assert.equal(net.kind, 'net');
  assert.equal(targetZone(0, 1, 3), -1);
  assert.equal(targetZone(4, -12, 3), -1);
  assert.equal(targetZone(WIDTH + 0.01, -7, 4), -1);
});

function until(rally, condition, seconds = 10, each = () => {}) {
  for (let i = 0; i < seconds * 120; i++) {
    if (condition()) return;
    each();
    rally.update(1 / 120);
  }
  assert.ok(condition(), 'Condition did not occur by ' + seconds + ' simulated seconds');
}
const shot = (aim, power = 0.9, stroke = 'forehand') => ({ aim, power, stroke, spin: 0.3 });

test('missed returns and out-of-bounds shots keep the same clue and restart automatically', () => {
  const events = [];
  const r = new Rally(
    courts[0],
    modes[0],
    { speed: 0.95, assist: true },
    (t, d) => events.push([t, d]),
    () => 0.5,
  );
  until(r, () => events.some(([t]) => t === 'miss'));
  assert.equal(events.find(([t]) => t === 'miss')[1].reason, 'Missed return');
  until(r, () => r.hitWindow && r.timing > 0.87);
  assert.equal(r.swing(shot(1)), true);
  assert.equal(r.swing(shot(0)), false);
  until(r, () => events.some(([t, d]) => t === 'miss' && d.reason === 'Out of bounds'));
  assert.equal(events.filter(([t]) => t === 'answer' || t === 'next').length, 0);
  until(r, () => r.hitWindow && r.timing > 0.87);
  assert.equal(r.swing(shot(-0.65, 0.81)), true);
  until(r, () => events.some(([t]) => t === 'next'));
  const graded = events.filter(([t]) => t === 'answer');
  assert.equal(graded.length, 1);
  const [{ index, x, z }] = graded.map(([, value]) => value);
  assert.equal(index, 0);
  assert.equal(index, targetZone(x, z, 3));
});

test('players can return multiple shots on every venue and mode, including the fastest setting', () => {
  for (const court of courts)
    for (const mode of modes) {
      const results = [];
      const r = new Rally(
        court,
        mode,
        { speed: 1.15, assist: true },
        (t, d) => {
          if (t === 'answer') results.push(d);
        },
        () => 0.09,
      );
      until(
        r,
        () => results.length >= 3,
        18,
        () => {
          if (r.hitWindow && r.timing > 0.85) r.swing(shot(0.15));
        },
      );
      assert.ok(
        results.some((answer) => answer.chain > 1),
        court.name + ' ' + mode.name,
      );
    }
});

test('power changes bounce depth with the same horizontal aim', () => {
  const r = new Rally(
    courts[0],
    modes[0],
    { speed: 1, assist: true },
    () => {},
    () => 0.5,
  );
  const contact = (power) => {
    r.ball = { x: 0, y: 1.6, z: 8.6, vz: 12 };
    r.contact({ ...shot(0, power), onsetZ: r.ball.z });
    const result = {};
    until(
      r,
      () => r.graded,
      3,
      () => Object.assign(result, r.ball),
    );
    return result.z;
  };
  assert.ok(contact(0.95) < contact(0.28) - 1);
});

test('Learning Rally shows a longer timing cue and buffers a gentle swing before the cue', () => {
  function timingTrial(mode) {
    const r = new Rally(
      courts[0],
      mode,
      { speed: 0.95, assist: true },
      () => {},
      () => 0.5,
    );
    until(r, () => r.hitWindow);
    const opensAt = r.time;
    until(r, () => !r.hitWindow);
    return { opensAt, length: r.time - opensAt };
  }
  const beginner = timingTrial(modes[0]);
  const arcade = timingTrial(modes[1]);
  assert.ok(beginner.length > arcade.length + 0.15);

  const events = [];
  const r = new Rally(
    courts[0],
    modes[0],
    { speed: 0.95, assist: true },
    (t, d) => events.push([t, d]),
    () => 0.5,
  );
  until(r, () => r.time >= beginner.opensAt - 0.65 && r.phase === 'incoming');
  assert.equal(r.hitWindow, false);
  assert.equal(r.swing({ ...shot(-2 / 3, 0.26), latency: 0.04 }), true);
  assert.equal(events.filter(([event]) => event === 'answer').length, 0);
  until(r, () => events.some(([event]) => event === 'answer'));
  const [, bounce] = events.find(([event]) => event === 'answer');
  assert.equal(bounce.index, 0);
  assert.equal(bounce.index, targetZone(bounce.x, bounce.z, 3));
});

test('a confirmed phone swing begins at contact and a later power sample cannot move its aim or timing', () => {
  const events = [];
  const r = new Rally(
    courts[0],
    modes[0],
    { speed: 0.95, assist: true },
    (type, data) => events.push([type, data]),
    () => 0.5,
  );
  until(r, () => r.hitWindow && r.ball.z >= r.pip.z);
  const latency = 0.026;
  const timing = 1 - Math.abs(r.ball.z - r.ball.vz * latency - r.pip.z) / (2.65 * r.mode.window);
  assert.equal(r.swing({ ...shot(-2 / 3, 0.26), gesture: 20, latency }), true);
  until(r, () => events.some(([type]) => type === 'windup'));
  assert.equal(r.phase, 'incoming');
  r.refineSwing({ ...shot(2 / 3, 0.5), gesture: 19 });
  assert.equal(r.pending.power, 0.26);
  r.refineSwing({ ...shot(2 / 3, 1), gesture: 20 });
  r.refineSwing({ ...shot(2 / 3, 0), gesture: 20 });
  until(r, () => events.some(([type]) => type === 'answer'));
  const [, bounce] = events.find(([type]) => type === 'answer');
  assert.equal(bounce.index, 0);
  assert.ok(bounce.power >= 0.86);
  assert.equal(bounce.timing, timing);
  assert.equal(events.filter(([type]) => type === 'hit').length, 1);
});

test('a missing power update launches once with the initial power after a bounded wait', () => {
  const hits = [];
  const r = new Rally(
    courts[0],
    modes[0],
    { speed: 0.95, assist: true },
    (type, data) => {
      if (type === 'hit') hits.push(data);
    },
    () => 0.5,
  );
  until(r, () => r.hitWindow && r.timing > 0.9);
  const began = r.time;
  assert.equal(r.swing({ ...shot(2 / 3, 0.26), gesture: 1 }), true);
  until(r, () => r.phase === 'outgoing');
  assert.ok(r.time - began < 0.075);
  r.refineSwing({ ...shot(-2 / 3, 1), gesture: 1 });
  assert.equal(hits.length, 1);
  assert.ok(hits[0].power < 0.5);
});
