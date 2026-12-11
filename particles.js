(() => {
  const scene = document.querySelector('.hero-particles');
  const canvas = scene.querySelector('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;

  const hero = scene.closest('.hero');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compactScene = matchMedia('(max-width: 1023px), (pointer: coarse)');
  const tau = Math.PI * 2;
  const radius = .94;
  const halfHeight = 1.12;
  const segments = 48;
  const ring = Array.from({length: segments}, (_, i) => {
    const angle = i * tau / segments;
    return [Math.cos(angle), Math.sin(angle)];
  });
  // A seeded surface keeps the same aggregate and pores attached to the core.
  let seed = 1673;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const aggregate = Array.from({length: 980}, (_, i) => {
    const top = i < 300;
    const angle = random() * tau;
    const size = i % 5 === 0 ? .022 + random() * .046 : .004 + random() * .015;
    const radial = top ? Math.sqrt(random()) * (radius - size * 1.45) : radius;
    const y = top ? -halfHeight : (2 * random() - 1) * (halfHeight - size * 1.45);
    const pore = i % 7 === 0;
    const tone = pore ? [31, 40, 50] : [
      [87, 95, 104], [152, 151, 142], [181, 177, 162], [109, 121, 127]
    ][i % 4];
    const vertices = Array.from({length: 5}, (_, j) => {
      const a = j * tau / 5 + random() * .6;
      const s = size * (.55 + random() * .8);
      const u = s * Math.cos(a);
      const v = s * Math.sin(a);
      const theta = angle + u / radius;
      return top
        ? [Math.cos(angle) * radial + u, y, Math.sin(angle) * radial + v]
        : [Math.cos(theta) * radius, y + v, Math.sin(theta) * radius];
    });
    return {top, angle, tone, opacity: pore ? .74 : .38 + random() * .44, vertices};
  });
  const scanParticles = Array.from({length: 66}, () => ({
    angle: random() * tau,
    radius: radius * (1.06 + random() * .29),
    offset: (random() - .5) * .52,
    size: .7 + random() * 1.7
  }));

  let width = 0, height = 0, pixelRatio = 1;
  let elapsed = 0, lastFrame = 0, frame = 0;
  let movingX = 0, movingY = 0, targetX = 0, targetY = 0;
  let inView = true, pointerInside = false, pointerInfluence = 0;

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
      const light = Math.round(29 * normalZ - 17 * ring[i][0]);
      path([top[i], bottom[i], bottom[next], top[next]], true);
      context.fillStyle = `rgb(${69 + light},${76 + light},${84 + light})`;
      context.fill();
      context.strokeStyle = context.fillStyle;
      context.stroke();
    }

    path(top, true);
    context.fillStyle = '#929a9e';
    context.fill();

    const stride = compactScene.matches ? 2 : 1;
    for (let i = 0; i < aggregate.length; i += stride) {
      const grain = aggregate[i];
      const front = Math.sin(grain.angle + yaw);
      if (!grain.top && front < .18) continue;
      const light = grain.top ? 15 : Math.round(22 * front - 14 * Math.cos(grain.angle + yaw));
      path(grain.vertices.map(([x, y, z]) => project(x * cos - z * sin, y, x * sin + z * cos)), true);
      const [r, g, b] = grain.tone;
      context.fillStyle = 'rgba(' + [r + light, g + light, b + light, grain.opacity].join(',') + ')';
      context.fill();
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

    // The moving halo stays separate from the physical surface.
    for (const particle of scanParticles) {
      const angle = particle.angle + time * tau / 14;
      const z = Math.sin(angle) * particle.radius;
      if (z < .2) continue;
      const [x, y] = project(Math.cos(angle) * particle.radius, scanY + particle.offset, z);
      const dx = x - width * (.5 + movingX * .5);
      const dy = y - height * (.5 + movingY * .5);
      const reach = scale * .65;
      const weight = pointerInfluence * Math.max(0, 1 - Math.hypot(dx, dy) / reach);
      const alpha = (.58 - Math.abs(particle.offset)) * (.5 + .5 * z);
      context.fillStyle = 'rgba(162,230,255,' + alpha + ')';
      context.beginPath();
      context.arc(x + dx * weight * .48, y + dy * weight * .48, particle.size, 0, tau);
      context.fill();
    }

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
    if (!lastFrame || now - lastFrame >= (compactScene.matches ? 40 : 31)) {
      elapsed += lastFrame ? Math.min(now - lastFrame, 64) : 0;
      lastFrame = now;
      movingX += (targetX - movingX) * .09;
      movingY += (targetY - movingY) * .09;
      pointerInfluence += (Number(pointerInside) - pointerInfluence) * .09;
      render();
    }
    frame = requestAnimationFrame(tick);
  }

  function syncMotion() {
    const active = inView && !document.hidden && !reduced.matches;
    if (active && !frame) frame = requestAnimationFrame(tick);
    if (!active && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = 0;
    }
  }

  function resize() {
    width = scene.clientWidth;
    height = scene.clientHeight;
    pixelRatio = Math.min(devicePixelRatio || 1, compactScene.matches ? 1.25 : 1.65);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    render();
  }

  hero.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || compactScene.matches || reduced.matches) return;
    pointerInside = true;
    const bounds = scene.getBoundingClientRect();
    targetX = Math.max(-1, Math.min(1, 2 * (event.clientX - bounds.left) / bounds.width - 1));
    targetY = Math.max(-1, Math.min(1, 2 * (event.clientY - bounds.top) / bounds.height - 1));
  }, {passive: true});
  hero.addEventListener('pointerleave', () => { pointerInside = false; targetX = targetY = 0; });
  document.addEventListener('visibilitychange', syncMotion);
  reduced.addEventListener('change', () => {
    syncMotion();
    if (reduced.matches) {
      elapsed = 0;
      movingX = movingY = targetX = targetY = pointerInfluence = 0;
      pointerInside = false;
      render();
    }
  });
  compactScene.addEventListener('change', () => {
    pointerInside = false;
    movingX = movingY = targetX = targetY = pointerInfluence = 0;
    resize();
  });
  new ResizeObserver(resize).observe(scene);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; syncMotion(); }).observe(hero);
  resize();
  syncMotion();
})();
