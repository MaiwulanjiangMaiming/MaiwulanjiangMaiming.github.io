(() => {
  const panel = document.querySelector('.home-trajectory');
  const opener = panel.querySelector('.diagram-open');
  const viewer = document.getElementById('diagram-viewer');
  const close = viewer.querySelector('.diagram-close');
  const description = viewer.querySelector('p');
  const compact = opener.querySelector('canvas');
  const large = viewer.querySelector('canvas');
  const controls = panel.querySelector('.diagram-controls');
  viewer.querySelector('.diagram-instruments').prepend(controls.cloneNode(true));
  const players = [panel, viewer];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  const TAU = Math.PI * 2;

  // Walk the curve in arc-length order. Resample even straight readouts so
  // both the sampling cursor and dotted guide move in three dimensions.
  function prepare(path) {
    let distance = 0;
    let extent = 1;
    const shots = path.shots.map(points => {
      const start = distance;
      const lengths = [0];
      points.forEach(([x,y,z], i) => {
        extent = Math.max(extent, Math.hypot(x,y,z));
        if (i === 0) return;
        const [a,b,c] = points[i-1];
        lengths.push(lengths[i-1] + Math.hypot(x-a,y-b,z-c));
      });
      const length = lengths.at(-1);
      const count = Math.max(2, Math.round(length * 20));
      let segment = 1;
      const samples = [];
      for (let i = 0; i <= count; i++) {
        const d = i * length / count;
        while (segment < lengths.length-1 && lengths[segment] < d) segment++;
        const f = (d - lengths[segment-1]) / (lengths[segment] - lengths[segment-1] || 1);
        const prev = points[segment-1];
        samples.push(points[segment].map((v,k) => prev[k] + (v - prev[k]) * f));
      }
      distance += length;
      return {start, length, samples, projected: new Float32Array(3*samples.length)};
    });
    return {...path, shots, distance, scale: 91/extent,
      duration: clamp(distance * 115, 4800, 9800)};
  }

  const scenes = samplingPaths.map(prepare);
  pulseSequences.sequences.forEach((sequence, i) => {
    scenes.splice(4 + 5*i, 0, {...sequence, type: 'Sequence', duration: 5600});
  });

  const topics = {
    sequences: {...pulseSequences.multiEcho, type: 'Sequence', duration: 5600},
    reconstruction: reconstructionScene,
    quantitative: fingerprintScene,
    optimization: descentScene
  };
  scenes.unshift(precessionScene, descentScene);
  scenes.splice(3, 0, topics.sequences, reconstructionScene, fingerprintScene);

  let index = 0;
  let current = scenes[index];
  let elapsed = reduced.matches ? current.duration : 0;
  let inView = false;
  let frame = 0, lastTime = 0;
  let ink;
  const hold = 1050, fade = 300;

  function project(scene, progress) {
    const volume = scene.type === '3D';
    const a = volume ? .47 + progress * .86 : 0;
    const b = volume ? .54 : Math.PI/2;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    for (const {samples, projected} of scene.shots) {
      let n = 0;
      for (const [x,y,z] of samples) {
        const across = ca*x - sa*y, away = sa*x + ca*y;
        projected[n++] = 140 + scene.scale * across;
        projected[n++] = 100 - scene.scale * (away*sb + z*cb);
        projected[n++] = z*sb - away*cb;
      }
    }
  }

  function drawPath(ctx, scene, progress) {
    project(scene, progress);
    const cursor = progress * scene.distance;
    ctx.fillStyle = ctx.strokeStyle = ink.accent;
    ctx.lineCap = ctx.lineJoin = 'round';
    const volume = scene.type === '3D';
    const dense = scene.distance > 70;
    let headX, headY;
    // The back of a volume is lighter, with smaller points.
    for (let side = 0; side < (volume ? 2 : 1); side++) {
      ctx.beginPath();
      for (const shot of scene.shots) {
        const pts = shot.projected;
        for (let i = 0; i < pts.length; i+=3) {
          const depth = pts[i+2];
          if (volume && (depth > 0) !== Boolean(side)) continue;
          const r = (dense ? .77 : .85) + .24 * depth;
          ctx.moveTo(pts[i] + r, pts[i+1]);
          ctx.arc(pts[i],pts[i+1],r,0,TAU);
        }
      }
      ctx.globalAlpha = volume ? (side ? .5 : .28) : .43;
      ctx.fill();
    }

    for (const shot of scene.shots) {
      if (cursor < shot.start) break;
      const pts = shot.projected;
      const count = shot.samples.length-1;
      const portion = clamp((cursor-shot.start)/shot.length, 0, 1);
      const end = portion*count;
      const last = Math.min(count-1, Math.floor(end));
      const fraction = end - last;
      const k = last * 3;
      headX = pts[k] + (pts[k+3] - pts[k])*fraction;
      headY = pts[k+1] + (pts[k+4] - pts[k+1])*fraction;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let i=3; i<=k; i+=3) ctx.lineTo(pts[i], pts[i+1]);
      ctx.lineTo(headX, headY);
      const age = Math.max(0, cursor - shot.start - shot.length);
      const strength = Math.max(0, 1 - age / 3);
      ctx.lineWidth = .8 + strength*.78;
      ctx.globalAlpha = (dense ? .24 : .34) + strength*.63;
      ctx.stroke();
      if (portion < 1) break;
    }
    // One lead point, no connecting line when the next shot starts.
    if (headX === undefined) return;
    ctx.globalAlpha = .15;
    ctx.beginPath();
    ctx.arc(headX,headY,6.6,0,TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.05;
    ctx.strokeStyle = ink.bg;
    ctx.beginPath();
    ctx.arc(headX,headY,3.05,0,TAU);
    ctx.fill();
    ctx.stroke();
  }

  function syncInk() {
    const css = getComputedStyle(document.documentElement);
    ink = Object.fromEntries(['accent','muted','text','bg'].map(key =>
      [key, css.getPropertyValue('--'+key).trim()]));
  }

  function size(canvas) {
    const width = Math.round(canvas.clientWidth * Math.min(3, devicePixelRatio || 1));
    if (!width || width === canvas.width) return;
    canvas.width = width;
    canvas.height = Math.round(width * 200 / 280);
  }

  function paint() {
    const canvas = viewer.open ? large : compact;
    const ctx = canvas.getContext('2d');
    const phase = elapsed / current.duration;
    // Let a continuous scene run through the hold and fade without restarting.
    const progress = current.continuous ? (reduced.matches ? 0 : phase) : clamp(phase, 0, 1);
    ctx.setTransform(canvas.width/280, 0, 0, canvas.height/200, 0, 0);
    ctx.clearRect(0,0,280,200);
    ctx.save();
    if (current.draw) current.draw(ctx, progress, ink);
    else drawPath(ctx, current, progress);
    ctx.restore();
    let opacity = 1;
    if (!reduced.matches) {
      opacity = clamp((current.duration + hold + fade - elapsed) / fade, 0, 1);
      if (elapsed < fade && fadeIn) opacity = elapsed / fade;
    }
    canvas.style.opacity = opacity;
  }

  let fadeIn = false;
  function select(next, fadeFromBlank = true) {
    index = (next + scenes.length) % scenes.length;
    current = scenes[index];
    elapsed = reduced.matches ? current.duration : 0;
    fadeIn = fadeFromBlank;
    const label = current.shots ? current.type + ' · ' + current.name : current.name;
    players.forEach(el => {
      el.querySelector('.diagram-label').textContent = label;
    });
    opener.setAttribute('aria-label', 'Enlarge ' + label);
    description.textContent = current.description;
    large.setAttribute('aria-label', label + '. ' + current.description);
    viewer.querySelector('.diagram-kind').textContent =
      current.type === 'Sequence' ? 'Pulse sequence' : current.shots ? current.type + ' k-space' : current.type;
    paint();
  }

  function tick(now) {
    if (lastTime) elapsed += clamp(now - lastTime, 0, 64);
    lastTime = now;
    if (elapsed >= current.duration + hold + fade) select(index+1);
    else paint();
    frame = requestAnimationFrame(tick);
  }
  function schedule() {
    cancelAnimationFrame(frame);
    lastTime = 0;
    if (!reduced.matches && !document.hidden && (inView || viewer.open) && !document.querySelector('#search-overlay[open]')) {
      frame = requestAnimationFrame(tick);
    }
  }
  // Manual navigation always starts a fresh pass, then the loop continues.
  function step(direction) {
    select(index + direction);
    lastTime = 0;
  }
  players.forEach(el => {
    el.querySelector('.diagram-prev').addEventListener('click', () => step(-1));
    el.querySelector('.diagram-next').addEventListener('click', () => step(1));
    el.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      if (!event.repeat) step(event.key === 'ArrowLeft' ? -1 : 1);
    });
  });

  // A horizontal swipe changes the diagram. Taps still zoom, and vertical
  // gestures are left to the browser so the page can scroll naturally.
  for (const surface of [opener, large]) {
    let start, swiped = false;
    surface.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      swiped = false;
      start = {id:event.pointerId, x:event.clientX, y:event.clientY};
      surface.setPointerCapture(event.pointerId);
    });
    surface.addEventListener('pointerup', event => {
      if (start?.id !== event.pointerId) return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) < 32 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      swiped = true;
      step(dx < 0 ? 1 : -1);
    });
    surface.addEventListener('lostpointercapture', () => { start = null; });
    surface.addEventListener('click', event => {
      if (surface === opener && (!swiped || !event.detail)) zoomDiagram(false);
    });
  }

  // Keep the phase and the camera identical on both sides of the zoom.
  let zoom, closing = false, trigger = opener;
  function zoomDiagram(exit, source = opener) {
    if (closing) return;
    closing = exit;
    if (!exit) trigger = source;
    let origin = compact.getBoundingClientRect();
    // From a topic below the fold, expand from its title if the plot is offscreen.
    if (trigger !== opener && (origin.bottom < 0 || origin.top > innerHeight)) {
      const box = trigger.getBoundingClientRect();
      origin = {x: box.right, y: box.top, width: box.height};
    }
    if (!exit) {
      viewer.showModal();
      size(large);
      compact.style.visibility = 'hidden';
      paint();
      schedule();
    }
    const start = zoom?.playState === 'running' ? getComputedStyle(large).transform : 'none';
    zoom?.cancel();
    const from = large.getBoundingClientRect();
    const small = 'translate(' + (origin.x-from.x) + 'px,' + (origin.y-from.y) + 'px) scale(' + origin.width / from.width + ')';
    const finish = () => {
      if (!exit) return;
      viewer.close();
      compact.style.visibility = '';
      closing = false;
      paint();
      schedule();
      trigger.focus({preventScroll:true});
    };
    viewer.classList.toggle('is-closing', exit);
    if (reduced.matches || !large.animate) return finish();
    zoom = large.animate({transform:exit ? [start,small] : [small,'none']},
      {duration:exit ? 270 : 360, easing:'cubic-bezier(.22,.8,.25,1)'});
    zoom.onfinish = finish;
  }

  for (const button of document.querySelectorAll('.home-interests [data-scene]')) {
    const scene = topics[button.dataset.scene];
    button.title = 'Watch ' + scene.name;
    button.addEventListener('click', () => {
      select(scenes.indexOf(scene), false);
      zoomDiagram(false, button);
    });
  }
  close.addEventListener('click', () => zoomDiagram(true));
  viewer.addEventListener('cancel', event => { event.preventDefault(); zoomDiagram(true); });
  viewer.addEventListener('click', event => { if (event.target === viewer) zoomDiagram(true); });

  syncInk();
  size(compact);
  select(0, false);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    schedule();
  }).observe(panel);
  const resize = new ResizeObserver(() => {
    size(compact);
    if (viewer.open) size(large);
    paint();
  });
  resize.observe(compact);
  resize.observe(large);
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('pageshow', schedule);
  reduced.addEventListener('change', () => {
    select(index, false);
    schedule();
  });
  document.documentElement.addEventListener('themechange', () => { syncInk(); paint(); });
  const search = document.getElementById('search-overlay');
  if (search) new MutationObserver(schedule).observe(search, {attributes:true, attributeFilter:['open']});
})();
