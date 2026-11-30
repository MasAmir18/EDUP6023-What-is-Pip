import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFrame, recordRoll } from '../js/frame.js';
import { closestSpot, releaseOffset } from '../js/placement.js';

test('a first-roll strike ends the question immediately', () => {
  const frame = createFrame();
  const result = recordRoll(frame, { lane: 2, laneFallen: 10 }, 2, 10);
  assert.deepEqual(result, { rollNumber: 1, grade: true, strike: true, spare: false, complete: true });
});

test('a partial first roll keeps the same lane and grades only once', () => {
  const frame = createFrame();
  assert.equal(recordRoll(frame, { lane: 1, laneFallen: 4 }, 1, 10).complete, false);
  assert.equal(frame.lane, 1);
  assert.deepEqual(recordRoll(frame, { lane: 1, laneFallen: 10 }, 1, 10), {
    rollNumber: 2,
    grade: false,
    strike: false,
    spare: true,
    complete: true,
  });
});

test('an obstacle miss uses a roll and keeps the chosen lane', () => {
  const frame = createFrame();
  assert.equal(recordRoll(frame, { lane: -1, laneFallen: 0 }, 0, 10).grade, false);
  assert.equal(frame.lane, 0);
  const result = recordRoll(frame, { lane: 0, laneFallen: 7 }, 0, 10);
  assert.equal(result.grade, true);
  assert.equal(result.complete, true);
  assert.equal(result.spare, false);
});

test('two gutter balls end the question without a grammar grade', () => {
  const frame = createFrame();
  const gutter = { lane: -1, laneFallen: 0 };
  assert.equal(recordRoll(frame, gutter, null, 10).complete, false);
  assert.equal(recordRoll(frame, gutter, null, 10).complete, true);
  assert.equal(frame.graded, false);
});

test('bonus racks use their own required pin count', () => {
  const frame = createFrame();
  assert.equal(recordRoll(frame, { lane: 3, laneFallen: 10 }, 3, 25).strike, false);
  assert.equal(recordRoll(frame, { lane: 3, laneFallen: 25 }, 3, 25).spare, true);
});

test('all five release positions have distinct offsets inside the lane', () => {
  for (const laneWidth of [1.18, 1.38, 1.55]) {
    const offsets = Array.from({ length: 5 }, (_, i) => releaseOffset(laneWidth, i));
    assert.equal(new Set(offsets).size, 5);
    offsets.forEach((offset, i) => {
      assert.ok(Math.abs(offset) < laneWidth - 0.27);
      assert.equal(closestSpot(laneWidth, offset), i);
    });
  }
});
