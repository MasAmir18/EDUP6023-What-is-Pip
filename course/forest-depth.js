(() => {
  function installForestDepth(doc) {
    if (doc.documentElement.hasAttribute('data-forest-depth')) return;
    const forest = doc.querySelector('.forest-bg, #forest-bg, .forest');
    const scenery = doc.querySelector('[data-forest-scenery]');
    const layers = [
      [forest?.querySelector('.stars, .sky-stars, .stars-layer, #stars-container'), .035],
      [forest?.querySelector(':is(.tree-layer, .forest-layer, .layer).far'), .075],
      [forest?.querySelector(':is(.tree-layer, .forest-layer, .layer).mid'), .19],
      [forest?.querySelector(':is(.tree-layer, .forest-layer, .layer).near'), .34],
      [forest?.querySelector('.fireflies, #fx'), .12],
    ].filter(([layer]) => layer);
    if (!layers.length && !scenery) return;
    doc.documentElement.setAttribute('data-forest-depth', '');

    const view = doc.defaultView;
    const motion = view.matchMedia('(prefers-reduced-motion: reduce)');
    const page = doc.scrollingElement;
    const menu = doc.querySelector('[data-forest-scroll]');
    for (const [layer] of layers) {
      layer.style.transformOrigin = 'min(50%, 50vw) 80%';
    }
    let frame = null;
    function update() {
      frame = null;
      const source = menu?.scrollTop > 0 ? menu : page;
      const travel = Math.max(1, Math.min(source.scrollHeight - source.clientHeight, view.innerHeight * 1.6));
      const progress = motion.matches ? 0 : Math.max(0, Math.min(1, source.scrollTop / travel));
      const depth = progress * (2 - progress);
      // The individual scale property preserves the trees’ existing horizontal drift.
      for (const [layer, gain] of layers) {
        layer.style.scale = depth ? (1 + gain * depth).toFixed(4) : '';
      }
      if (scenery) scenery.style.setProperty('--forest-scenery-scale', (1 + depth * .16).toFixed(4));
    }
    function schedule() {
      if (frame === null) frame = view.requestAnimationFrame(update);
    }
    view.addEventListener('scroll', schedule, {passive:true});
    view.addEventListener('resize', schedule);
    menu?.addEventListener('scroll', schedule, {passive:true});
    motion.addEventListener('change', schedule);
    schedule();
  }

  window.installForestDepth = installForestDepth;
  if (document.body) installForestDepth(document);
  else document.addEventListener('DOMContentLoaded', () => installForestDepth(document), {once:true});
})();
