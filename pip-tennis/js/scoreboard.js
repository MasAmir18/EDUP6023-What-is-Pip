// Optional deployment setting. Leave empty to keep results on the device.
const endpoint = '';

export function submitScore(result) {
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint)) return;
  const { venue, mode, score, accuracy, correct, incorrect, misses, longest, smashes, time } = result;
  fetch(endpoint, {
    method: 'POST',
    mode: 'no-cors',
    referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      venue,
      mode,
      score,
      accuracy,
      correct,
      incorrect,
      misses,
      longest,
      smashes,
      time,
    }),
  }).catch(() => {});
}
