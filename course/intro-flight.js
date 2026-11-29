(() => {
  const overlay = document.getElementById('pageFlight');
  const canvas = overlay.querySelector('.intro-smoke');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const shades = ['211,239,255', '255,251,235', '255,224,203'];
  const emitters = Array.from(overlay.querySelectorAll('.intro-exhaust'), (point, i) => ({
    point, sprite: smokeSprite(shades[i]), previous: null
  }));
  let particles = [];
  let frame = 0;
  let phase;

  function smokeSprite(color) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 72;
    const brush = sprite.getContext('2d');
    for (const [x, y, radius] of [[36, 37, 29], [26, 31, 23], [46, 27, 21], [43, 47, 21]]) {
      const gradient = brush.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(${color},.67)`);
      gradient.addColorStop(.48, `rgba(${color},.33)`);
      gradient.addColorStop(1, `rgba(${color},0)`);
      brush.fillStyle = gradient;
      brush.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    return sprite;
  }

  function emit(emitter, time, bounds, size) {
    const anchor = emitter.point.getBoundingClientRect();
    const x = anchor.left - bounds.left, y = anchor.top - bounds.top;
    const previous = emitter.previous || {x, y, time: time - 60};
    const distance = Math.hypot(x - previous.x, y - previous.y);
    const spacing = Math.max(3, size * .44);
    if (distance < spacing && time - previous.time < 55) return;

    // Fill the path between samples so fast climbs leave a continuous trail.
    const count = Math.min(9, Math.max(1, Math.ceil(distance / spacing)));
    for (let i = 1; i <= count; i++) {
      const puffY = previous.y + (y - previous.y) * i / count;
      if (puffY < -size || puffY > bounds.height + size) continue;
      particles.push({
        x: previous.x + (x - previous.x) * i / count + (Math.random() - .5) * size * .45,
        y: puffY,
        born: time,
        life: 630 + Math.random() * 320,
        size: size * (.78 + Math.random() * .45),
        drift: (Math.random() - .5) * 38,
        sprite: emitter.sprite
      });
    }
    emitter.previous = {x, y, time};
  }

  function draw(time) {
    const bounds = canvas.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    const width = Math.round(bounds.width * scale), height = Math.round(bounds.height * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      particles = [];
      emitters.forEach(emitter => { emitter.previous = null; });
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, bounds.width, bounds.height);
    const size = Math.min(26, Math.max(12, bounds.width * .026));
    emitters.forEach(emitter => emit(emitter, time, bounds, size));
    particles = particles.filter(puff => time - puff.born < puff.life);
    for (const puff of particles) {
      const age = time - puff.born;
      const fade = age / puff.life;
      const diameter = puff.size * (.88 + fade * 1.64);
      const x = puff.x + puff.drift * fade - diameter / 2;
      const y = puff.y + age * .032 - diameter / 2;
      ctx.globalAlpha = .88 * (1 - fade) ** 1.5;
      ctx.drawImage(puff.sprite, x, y, diameter, diameter);
    }
    ctx.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  }

  function sync() {
    const nextPhase = overlay.dataset.phase;
    const active = !overlay.hidden && overlay.hasAttribute('data-intro-flight');
    if (!active || (nextPhase === 'cover' && phase !== 'cover')) {
      cancelAnimationFrame(frame);
      frame = 0;
      particles = [];
      emitters.forEach(emitter => { emitter.previous = null; });
    }
    if (active && !frame) frame = requestAnimationFrame(draw);
    phase = nextPhase;
  }

  new MutationObserver(sync).observe(overlay, {
    attributes: true, attributeFilter: ['data-phase', 'data-intro-flight', 'hidden']
  });
  sync();
})();
