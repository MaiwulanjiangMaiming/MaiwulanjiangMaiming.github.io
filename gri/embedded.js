// Optional adapter for the personal site's local GRI demo frame.
if (window.parent !== window) {
  const origin = window.location.origin;
  const targetOrigin = window.location.protocol === 'file:' ? '*' : origin;
  document.body.style.background = 'transparent';
  document.querySelector('body > header').style.display = 'none';
  document.querySelector('main > h1').hidden = true;
  const content = document.querySelector('body > main');
  content.style.width = '100%';
  content.style.padding = '0';
  content.style.maxWidth = 'none';

  function reportHeight() {
    window.parent.postMessage(
      { type: 'gri:site-height', height: document.body.getBoundingClientRect().height },
      targetOrigin
    );
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || (targetOrigin !== '*' && event.origin !== origin)) return;
    const theme = event.data?.theme;
    if (event.data?.type !== 'gri:site-theme' || !['dark', 'light'].includes(theme)) return;
    document.querySelector('.tabs [data-theme="' + theme + '"]').click();
    reportHeight();
  });

  const observer = new ResizeObserver(reportHeight);
  observer.observe(document.body);
}
