const steps = {
  lane: ['Choose a lane', 'Tap Left or Right to match the lane number on the game screen.'],
  spot: ['Choose a release spot', 'Tap a spot across your lane to set your starting line.'],
  hold: ['Hold BOWL', 'Press and keep your thumb on BOWL. Hold the phone securely.'],
  back: ['Move gently back', 'Keep holding BOWL as you move the phone slightly back.'],
  forward: ['Swing gently forward', 'Keep holding BOWL as you bring the phone forward.'],
  release: [
    'Release during the swing',
    'Lift your thumb during the forward motion. Keep the phone in your hand.',
  ],
  touch: ['Release BOWL', 'Lift your thumb to roll straight down the selected lane.'],
  done: ['Ready to bowl!', 'Your practice roll is complete.'],
};

const ordered = ['lane', 'spot', 'hold', 'back', 'forward', 'release'];

export function missedStep(phase) {
  if (phase === 'back') return 'forward';
  if (phase === 'forward') return 'release';
  return 'back';
}

export function mountTutorial(container) {
  container.innerHTML =
    '<div class="swing-card"><canvas width="364" height="212" aria-hidden="true"></canvas><div class="swing-copy"><span class="swing-step"></span><h3></h3><p></p></div></div>';
  const card = container.firstElementChild;
  const canvas = card.querySelector('canvas');
  const context = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame,
    step = 'lane';

  function show(next, detail, retry = false) {
    step = next;
    const [title, description] = steps[step];
    const index = ordered.indexOf(step);
    card.querySelector('.swing-step').textContent = retry
      ? 'TRY THIS STEP AGAIN'
      : index >= 0
        ? 'STEP ' + (index + 1) + ' OF ' + ordered.length
        : 'PRACTICE';
    card.querySelector('h3').textContent = title;
    card.querySelector('p').textContent = detail ?? description;
    container.hidden = false;
    cancelAnimationFrame(frame);
    if (!context) return;
    const started = performance.now();
    const animate = (now) => {
      if (container.hidden || !container.isConnected) return;
      const fraction = reduced.matches ? 0.77 : ((now - started) % 1750) / 1750;
      illustration(context, step, fraction);
      if (!reduced.matches && now - started < 10500) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
  }
  function hide() {
    cancelAnimationFrame(frame);
    container.hidden = true;
  }
  return { container, show, hide };
}

export function reviewSteps(tutorial) {
  const nav = document.createElement('div');
  nav.className = 'tutorial-nav';
  const back = document.createElement('button');
  const next = document.createElement('button');
  back.className = next.className = 'quiet';
  back.textContent = 'Back';
  nav.append(back, next);
  tutorial.container.append(nav);
  let index = 0;
  function render() {
    tutorial.show(ordered[index]);
    back.disabled = index === 0;
    next.textContent = index === ordered.length - 1 ? 'Start again' : 'Next step';
  }
  back.onclick = () => {
    index--;
    render();
  };
  next.onclick = () => {
    index = (index + 1) % ordered.length;
    render();
  };
  render();
}

function illustration(c, step, time) {
  const w = c.canvas.width,
    h = c.canvas.height;
  const aqua = '#79f2d8',
    navy = '#142a45',
    pale = '#edf8f5',
    gold = '#ffca86';
  const oval = (x, y, rx, ry, fill) => {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  };
  const box = (x, y, width, height, radius, fill) => {
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, width, height, radius);
    else c.rect(x, y, width, height);
    c.fillStyle = fill;
    c.fill();
  };
  const path = (points, stroke, width = 4) => {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.stroke();
  };
  const arrow = (x, y, end, color = aqua) => {
    const dir = Math.sign(end - x);
    path(
      [
        [x, y],
        [end, y],
        [end - dir * 13, y - 10],
      ],
      color,
      5,
    );
    path(
      [
        [end, y],
        [end - dir * 13, y + 10],
      ],
      color,
      5,
    );
  };
  c.clearRect(0, 0, w, h);
  const bg = c.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#15314f');
  bg.addColorStop(1, '#1a515c');
  box(0, 0, w, h, 20, bg);
  for (let x = 24; x < w; x += 24) for (let y = 20; y < h; y += 24) oval(x, y, 1, 1, '#cbffed2e');

  if (step === 'lane') {
    const selected = time < 0.5 ? 1 : 2;
    c.font = '800 24px system-ui';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) {
      box(28 + i * 80, 31, 69, 97, 10, i === selected ? aqua : '#345672');
      c.fillStyle = i === selected ? navy : pale;
      c.fillText(i + 1, 62 + i * 80, 105);
      for (let n = -1; n <= 1; n++) {
        box(58 + i * 80 + n * 13, 53 + Math.abs(n) * 7, 8, 22, 4, pale);
        box(58 + i * 80 + n * 13, 59 + Math.abs(n) * 7, 8, 4, 1, '#e98c7e');
      }
    }
    arrow(150, 163, 99);
    arrow(214, 163, 265);
    return;
  }
  if (step === 'spot') {
    box(47, 21, 270, 167, 12, '#356477');
    const selected = time > 0.45 ? 3 : 2;
    for (let i = 0; i < 5; i++) oval(82 + i * 50, 147, 13, 13, i === selected ? aqua : '#96b8b8');
    const x = 82 + selected * 50;
    path(
      [
        [x, 128],
        [x, 53],
        [x - 7, 61],
      ],
      pale,
      3,
    );
    path(
      [
        [x, 53],
        [x + 7, 61],
      ],
      pale,
      3,
    );
    return;
  }
  if (step === 'done') {
    oval(182, 103, 56, 56, aqua);
    path(
      [
        [153, 103],
        [174, 123],
        [214, 81],
      ],
      navy,
      11,
    );
    return;
  }
  const progress = 1 - Math.cos(Math.PI * Math.min(1, time * 1.38));
  const motion = step === 'back' ? -1 : step === 'forward' || step === 'release' ? 1 : 0;
  const released = (step === 'release' || step === 'touch') && time > 0.51;
  if (motion) {
    arrow(motion < 0 ? 280 : 78, 177, motion < 0 ? 86 : 282);
  }
  c.save();
  c.translate(182 + motion * (progress - 1) * 31, 88);
  c.rotate(motion * (0.055 + progress * 0.12));
  // Draw the grip around the phone and keep the thumb action visible.
  box(-48, -20, 95, 74, 26, '#dea87e');
  box(-36, -68, 72, 133, 14, '#0b1a31');
  box(-30, -61, 60, 118, 10, '#31576d');
  box(-11, -56, 22, 4, 2, '#162d4a');
  box(-24, 12, 48, 27, 8, released ? '#53718a' : aqua);
  c.font = '800 10px system-ui';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = navy;
  c.fillText('BOWL', 0, 26);
  oval(18 + (released ? 17 : 0), 34 - (released ? 22 : 0), 13, 16, gold);
  if (released)
    path(
      [
        [42, 5],
        [49, -5],
      ],
      aqua,
      3,
    );
  c.restore();
}
