export const releaseSpots = ['Left edge', 'Left of centre', 'Centre', 'Right of centre', 'Right edge'];
const offsets = [-0.76, -0.36, 0, 0.36, 0.76];

export function releaseOffset(laneWidth, spot) {
  return (laneWidth - 0.37) * offsets[spot];
}

export function closestSpot(laneWidth, offset) {
  return offsets.reduce(
    (best, _, index) =>
      Math.abs(offset - releaseOffset(laneWidth, index)) <
      Math.abs(offset - releaseOffset(laneWidth, best))
        ? index
        : best,
    2,
  );
}
