// The small preview uses the same input, pulse sequence and Fourier lines as the scanner.
(() => {
  if (!window.GRI) return;
  const preview = document.getElementById('gri-preview');
  const canvas = preview.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const button = document.getElementById('gri-replay');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const { mri, calendar, THEMES, CONFIG } = window.GRI;
  const sample = calendar.phantom();
  const months = preview.querySelector('.home-scan-months');
  const key = preview.querySelector('.home-scan-key');
  const scan = mri.createScan(sample.counts, 'centric', { sequence: 'fse' });
  const opening = CONFIG.PHANTOM_OPENING_LINES * CONFIG.SCAN_DURATION / scan.width;
  for (const { week, label } of calendar.monthLabels(sample.dates).filter((_, i) => i % 2 === 0)) {
    const month = document.createElement('span');
    month.textContent = label;
    month.style.left = (week * 100 / scan.width) + '%';
    months.append(month);
  }
  function refreshKey() {
    const colors = THEMES[root.dataset.theme] || THEMES.light;
    key.replaceChildren('Less', ...colors.sig.map(color => {
      const tile = document.createElement('i');
      tile.style.background = color;
      return tile;
    }), 'More');
  }
  const cycle = CONFIG.SCAN_DURATION + CONFIG.DONE_DURATION;
  let start, timer, visible = true, lines = scan.width;

  function draw() {
    const colors = THEMES[root.dataset.theme] || THEMES.light;
    const frame = scan.frame(lines);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let x = 0; x < scan.width; x++) {
      for (let y = 0; y < scan.height; y++) {
        ctx.fillStyle = mri.pixelColor(scan, frame, x, y, colors);
        ctx.beginPath();
        ctx.roundRect(x * 22, y * 22, 18, 18, 3);
        ctx.fill();
      }
    }
  }

  function update() {
    clearTimeout(timer);
    button.hidden = motion.matches;
    if (!visible || document.hidden) return;
    if (motion.matches) {
      lines = scan.width;
    } else {
      const time = (performance.now() - start) % cycle;
      const interval = CONFIG.SCAN_DURATION / scan.width;
      lines = Math.min(scan.width, Math.floor(time / interval));
      const next = lines === scan.width ? cycle : (lines + 1) * interval;
      timer = setTimeout(update, Math.ceil(next - time));
    }
    draw();
  }

  function replay() {
    start = performance.now();
    update();
  }

  button.addEventListener('click', replay);
  root.addEventListener('themechange', () => { refreshKey(); draw(); });
  motion.addEventListener('change', replay);
  document.addEventListener('visibilitychange', update);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(preview);
  start = performance.now() - opening;
  refreshKey();
  update();
  months.hidden = key.hidden = false;
  preview.querySelector('img').hidden = true;
  canvas.hidden = false;
})();
