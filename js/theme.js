// Set the palette before styles load, including when storage is unavailable.
(() => {
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: light)');
  const modes = ['light', 'auto', 'dark'];

  function preference() {
    try {
      const mode = localStorage.getItem('theme-mode') || localStorage.getItem('theme');
      if (modes.includes(mode)) return mode;
    } catch { /* A private tab can still change its palette. */ }
    return 'auto';
  }

  function playAtmosphere(color) {
    document.querySelector('.theme-atmosphere')?.remove();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const layer = document.createElement('div');
    layer.setAttribute('aria-hidden', 'true');
    layer.className = 'theme-atmosphere ' + (color === 'light' ? 'sunrise' : 'nightfall');
    if (color === 'light') {
      const sun = document.querySelector('#theme-toggle input[value="light"]').getBoundingClientRect();
      layer.style.setProperty('--tx', (sun.left + sun.width / 2) + 'px');
      layer.style.setProperty('--ty', (sun.top + sun.height / 2) + 'px');
    }
    layer.addEventListener('animationend', () => layer.remove(), {once: true});
    layer.addEventListener('animationcancel', () => layer.remove(), {once: true});
    document.body.append(layer);
  }

  function apply(mode, animate = false) {
    const color = mode === 'auto' ? (system.matches ? 'light' : 'dark') : mode;
    const changed = root.dataset.theme !== color;
    if (changed && animate && document.body) playAtmosphere(color);
    root.dataset.themeMode = mode;
    root.dataset.theme = color;
    const choice = document.querySelector('#theme-toggle input[value="' + mode + '"]');
    if (choice) choice.checked = true;
    if (changed) root.dispatchEvent(new CustomEvent('themechange'));
  }

  apply(preference());
  document.addEventListener('DOMContentLoaded', () => {
    const controls = document.getElementById('theme-toggle');
    if (!controls) return;
    apply(root.dataset.themeMode);
    controls.addEventListener('change', event => {
      const mode = event.target.value;
      if (!modes.includes(mode)) return;
      apply(mode, true);
      try { localStorage.setItem('theme-mode', mode); } catch {}
    });
  });
  system.addEventListener('change', () => {
    if (root.dataset.themeMode === 'auto') apply('auto', true);
  });
  window.addEventListener('storage', event => {
    if (!event.key || event.key === 'theme-mode') apply(preference());
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) apply(preference());
  });
})();
