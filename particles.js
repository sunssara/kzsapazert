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
  const radius = .94;
  const halfHeight = 1.12;
  const segments = 48;
  const ring = Array.from({length: segments}, (_, i) => {
    const angle = i * tau / segments;
    return [Math.cos(angle), Math.sin(angle)];
  });
  const grains = Array.from({length: 1400}, (_, i) => {
    const angle = i * 2.399963;
    const top = i % 4 === 0;
    const r = top ? radius * Math.sqrt(((i * 53) % 997) / 997) : radius;
    return {
      x: Math.cos(angle) * r,
      y: top ? -halfHeight : halfHeight * (2 * ((i * 37) % 997) / 997 - 1),
      z: Math.sin(angle) * r,
      angle, top,
      size: i % 13 === 0 ? 2.4 : .8 + (i % 5) * .19
    };
  });

  let width = 0, height = 0, pixelRatio = 1;
  let elapsed = 0, lastFrame = 0, frame = 0;
  let movingX = 0, movingY = 0, targetX = 0, targetY = 0;
  let inView = true, paused = false;

  function render() {
    if (!width || !height) return;
    context.clearRect(0, 0, width, height);
    const time = elapsed / 1000;
    const yaw = time * tau / 24 + movingX * .27;
    const tilt = .37 + movingY * .12;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const tiltSin = Math.sin(tilt), tiltCos = Math.cos(tilt);
    const scale = Math.min(width * .27, height * .29);
    const centerX = width * .5, centerY = height * .46;
    const scanY = -halfHeight * Math.cos(time * tau / 7);

    function project(x, y, z) {
      const depth = z * tiltCos - y * tiltSin;
      const perspective = 5.8 / (5.8 - depth);
      return [centerX + x * scale * perspective,
        centerY + (y * tiltCos + z * tiltSin) * scale * perspective];
    }

    function path(vertices, closed = false) {
      context.beginPath();
      vertices.forEach(([x, y], i) => i ? context.lineTo(x, y) : context.moveTo(x, y));
      if (closed) context.closePath();
    }

    function circle(y, r = radius) {
      return ring.map(([x, z]) => project(x * r, y, z * r));
    }

    context.lineWidth = 1;
    for (let i = -4; i <= 4; i++) {
      const offset = i * .38;
      context.strokeStyle = i === 0 ? 'rgba(152,210,255,.32)' : 'rgba(152,210,255,.15)';
      path([project(offset, 1.48, -1.52), project(offset, 1.48, 1.52)]);
      context.stroke();
      path([project(-1.52, 1.48, offset), project(1.52, 1.48, offset)]);
      context.stroke();
    }

    const top = circle(-halfHeight);
    const bottom = circle(halfHeight);
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      const normalZ = (ring[i][1] + ring[next][1]) / 2;
      if (normalZ < radius / 5.8) continue;
      const light = Math.round(15 * normalZ - 13 * ring[i][0]);
      path([top[i], bottom[i], bottom[next], top[next]], true);
      context.fillStyle = `rgb(${46 + light},${76 + light},${112 + light})`;
      context.fill();
      context.strokeStyle = context.fillStyle;
      context.stroke();
    }

    path(top, true);
    context.fillStyle = '#6a8cac';
    context.fill();

    for (const grain of grains) {
      const z = grain.x * sin + grain.z * cos;
      if (!grain.top && z < radius * radius / 5.8) continue;
      const [x, y] = project(grain.x * cos - grain.z * sin, grain.y, z);
      const scan = Math.max(0, 1 - Math.abs(grain.y - scanY) * 6);
      const grainSize = grain.size * Math.min(1.3, scale / 105);
      context.fillStyle = scan > .3 ? 'rgba(190,235,255,.8)' :
        grain.size > 2 ? 'rgba(20,48,78,.65)' : 'rgba(195,219,241,.42)';
      context.fillRect(x - grainSize / 2, y - grainSize / 2, grainSize, grainSize);
    }

    context.strokeStyle = 'rgba(184,222,255,.65)';
    path(top, true);
    context.stroke();
    const frontArc = (y, r) => ring.filter(([, z]) => z >= .20)
      .map(([x, z]) => project(x * r, y, z * r));
    path(frontArc(halfHeight, radius));
    context.stroke();

    const scanArc = frontArc(scanY, radius * 1.045);
    path(scanArc);
    context.strokeStyle = '#a9edff';
    context.shadowColor = '#58c8ff';
    context.shadowBlur = 12;
    context.lineWidth = 2;
    context.stroke();
    context.shadowBlur = 0;

    const dimension = 1.43;
    context.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      const y = halfHeight * (i / 4 - 1);
      const major = i === 0 || i === 4 || i === 8;
      path([project(dimension - (major ? .16 : .075), y, 0), project(dimension, y, 0)]);
      context.strokeStyle = major ? 'rgba(183,220,255,.78)' : 'rgba(183,220,255,.38)';
      context.stroke();
    }
    path([project(dimension, -halfHeight, 0), project(dimension, halfHeight, 0)]);
    context.strokeStyle = 'rgba(183,220,255,.48)';
    context.stroke();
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
