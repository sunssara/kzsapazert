(() => {
  const scene = document.querySelector('.hero-particles');
  const canvas = scene.querySelector('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;

  const hero = scene.closest('.hero');
  const toggle = scene.querySelector('button');
  const language = document.querySelector('#language');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const labels = {
    ru: ['Приостановить анимацию', 'Возобновить анимацию'],
    kk: ['Анимацияны кідірту', 'Анимацияны жалғастыру'],
    en: ['Pause animation', 'Resume animation'],
    zh: ['暂停动画', '继续播放动画']
  };
  const tau = Math.PI * 2;
  const points = [];
  const colors = ['107,166,239', '139,199,255', '180,226,255', '224,247,255'];

  for (let layer = 0; layer < 4; layer++) {
    const base = (layer - 1.5) * .46;
    for (let i = 0; i < 112; i++) {
      const angle = i / 112 * tau;
      for (const rim of [-.13, .13]) {
        points.push([Math.cos(angle) * 1.22, base + rim, Math.sin(angle) * 1.22, layer, 1.7]);
      }
    }
    for (let i = 0; i < 285; i++) {
      const angle = i * 2.399963;
      const shell = i < 130;
      const radius = shell ? 1.22 : 1.22 * Math.sqrt((i - 129) / 156);
      const height = shell ? ((i * 17) % 113) / 113 * .25 - .125 : (i % 2 ? .13 : -.13);
      points.push([Math.cos(angle) * radius, base + height, Math.sin(angle) * radius, layer, i % 11 === 0 ? 2 : 1.24]);
    }
  }

  for (let i = 0; i < 170; i++) {
    const angle = i * 2.399963;
    const radius = 1.52 + ((i * 23) % 97) / 97 * 1.1;
    points.push([Math.cos(angle) * radius, ((i * 13) % 71) / 71 * 2.8 - 1.4, Math.sin(angle) * radius, -1, .7]);
  }

  let width = 0, height = 0, pixelRatio = 1;
  let elapsed = 0, lastFrame = 0, frame = 0;
  let movingX = 0, movingY = 0, targetX = 0, targetY = 0;
  let inView = true, paused = false;

  function render() {
    if (!width || !height) return;
    context.clearRect(0, 0, width, height);
    const time = elapsed / 1000;
    const rotation = .38 + time * .26 + movingX * .47;
    const tilt = -.30 + movingY * .2;
    const sin = Math.sin(rotation), cos = Math.cos(rotation);
    const tiltSin = Math.sin(tilt), tiltCos = Math.cos(tilt);
    const scale = Math.min(width * .28, height * .34);
    const centerX = width * .51, centerY = height * .50;
    const spread = 1 + .12 * Math.sin(time * tau / 8);
    const sweep = (time % 5) / 5;

    for (const [x, rawY, z, layer, size] of points) {
      const y = rawY * spread;
      const rotatedX = x * cos - z * sin;
      const rotatedZ = x * sin + z * cos;
      const depth = rotatedZ * tiltCos + y * tiltSin;
      const perspective = 4.3 / (4.3 - depth);
      const px = centerX + rotatedX * scale * perspective;
      const py = centerY + (y * tiltCos - rotatedZ * tiltSin) * scale * perspective;
      const front = Math.max(0, Math.min(1, (depth + 1.15) / 2.3));
      const highlight = Math.max(0, 1 - Math.abs((y + 1.1) / 2.2 - sweep) * 9);
      const alpha = layer < 0 ? .10 + front * .20 : .38 + front * .43 + highlight * .19;
      const radius = size * perspective * Math.max(.8, Math.min(1.45, width / 540));
      context.fillStyle = 'rgba(' + colors[layer < 0 ? 0 : layer] + ',' + alpha + ')';
      context.fillRect(px - radius / 2, py - radius / 2, radius, radius);
    }
  }

  function tick(now) {
    if (!lastFrame || now - lastFrame >= 31) {
      elapsed += lastFrame ? Math.min(now - lastFrame, 64) : 0;
      lastFrame = now;
      movingX += (targetX - movingX) * .09;
      movingY += (targetY - movingY) * .09;
      render();
    }
    frame = requestAnimationFrame(tick);
  }

  function syncMotion() {
    const active = inView && !document.hidden && !paused && !reduced.matches;
    if (active && !frame) frame = requestAnimationFrame(tick);
    if (!active && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = 0;
    }
    toggle.hidden = reduced.matches;
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.setAttribute('aria-label', labels[language.value][Number(paused)]);
  }

  function resize() {
    width = scene.clientWidth;
    height = scene.clientHeight;
    pixelRatio = Math.min(devicePixelRatio || 1, 1.65);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    render();
  }

  hero.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || paused || reduced.matches) return;
    const bounds = hero.getBoundingClientRect();
    targetX = 2 * (event.clientX - bounds.left) / bounds.width - 1;
    targetY = 2 * (event.clientY - bounds.top) / bounds.height - 1;
  }, {passive: true});
  hero.addEventListener('pointerleave', () => { targetX = targetY = 0; });
  toggle.addEventListener('click', () => { paused = !paused; syncMotion(); });
  language.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  reduced.addEventListener('change', syncMotion);
  new ResizeObserver(resize).observe(scene);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; syncMotion(); }).observe(hero);
  resize();
  syncMotion();
})();
