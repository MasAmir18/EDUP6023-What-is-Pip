export function createFrame() {
  return { rolls: 0, lane: null, graded: false };
}

export function recordRoll(frame, result, lockedLane, pinCount) {
  if (frame.complete) throw new Error('This question already finished.');
  const rollNumber = ++frame.rolls;
  const reached = result.lane >= 0;
  const chosenLane = reached ? result.lane : lockedLane;
  if (frame.lane === null && chosenLane !== null) frame.lane = chosenLane;

  const grade = reached && !frame.graded;
  if (grade) frame.graded = true;
  const clearedRack = reached && result.lane === frame.lane && result.laneFallen >= pinCount;
  const strike = clearedRack && rollNumber === 1;
  const spare = clearedRack && rollNumber === 2;
  frame.complete = strike || rollNumber === 2;
  return { rollNumber, grade, strike, spare, complete: frame.complete };
}
