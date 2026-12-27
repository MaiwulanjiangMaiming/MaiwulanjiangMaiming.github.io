(() => {
  const trigger = document.getElementById('search-btn');
  if (!trigger) return;

  const dialog = document.createElement('dialog');
  dialog.id = 'search-overlay';
  dialog.setAttribute('aria-label', 'Site search');
  dialog.innerHTML = `
    <div class="search-field">
      <input id="search-input" type="text" role="combobox" aria-label="Search this site"
        aria-controls="search-results" aria-expanded="true" aria-autocomplete="list"
        placeholder="Search this site…" autocomplete="off"
        autocapitalize="off" spellcheck="false" enterkeyhint="go" autofocus>
      <button type="button" id="search-clear" aria-label="Clear search" hidden>
        <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="m6 6 8 8M6 14l8-8"/></svg>
      </button>
      <button type="button" id="search-close" aria-label="Close search"><kbd>Esc</kbd><span>Cancel</span></button>
    </div>
    <div class="search-status" role="status"></div>
    <div id="search-results" role="listbox" aria-label="Results"></div>
    <div class="search-hints" aria-hidden="true">
      <span><svg viewBox="0 0 28 16" width="24" height="14"><path d="M7 13V3m-4 4 4-4 4 4m10-4v10m-4-4 4 4 4-4"/></svg>Navigate</span>
      <span><svg viewBox="0 0 16 16" width="14" height="14"><path d="M13.5 3v5a1.5 1.5 0 0 1-1.5 1.5H2.5m4-4-4 4 4 4"/></svg>Open</span>
    </div>`;
  dialog.querySelector('.search-field').prepend(trigger.querySelector('svg').cloneNode(true));
  document.body.append(dialog);
  const input = dialog.querySelector('input');
  const clear = dialog.querySelector('#search-clear');
  const status = dialog.querySelector('[role="status"]');
  const list = dialog.querySelector('#search-results');
  trigger.setAttribute('aria-controls', dialog.id);
  const pages = dp() + 'pages/';
  const shortcuts = Array.from(document.querySelectorAll('.site-header .nav a'), link => ({
    title: link.textContent.trim(), url: link.href, type: 'Page'
  }));
  shortcuts.push({title: 'GitHub Resonance Imaging', type: 'Demo', body: 'GRI scanner', url: pages + 'gri-demo.html'});
  const about = shortcuts.find(page => page.url.endsWith('about.html'));
  if (about) about.body = 'Maiwulanjiang Maiming email contact education work experience PolyU';
  const entries = new Map();
  const home = shortcuts.find(page => page.url.endsWith('index.html'));
  if (home) home.body = 'Personal website Under Achiever Hub';
  let selected = -1;
  let loading = false;
  let complete = false;
  let partial = false;

  function normalize(text) {
    return String(text).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  function add(item) {
    item.name = normalize(item.title);
    item.words = normalize([item.type, item.detail, item.body].join(' '));
    entries.set(item.url, item);
  }
  shortcuts.forEach(add);

  function indexGitHub(type, rows) {
    // Replace the entire source so renamed or removed repositories disappear.
    for (const [url, entry] of entries) if (entry.type === type) entries.delete(url);
    for (const repo of rows) {
      add({title: repo.name, type, detail: repo.description,
        body: [repo.category, repo.language, repo.topics].join(' '), url: repo.html_url, external: true});
    }
    if (dialog.open && input.value.trim()) render(true);
  }
  const indexRepositories = rows => indexGitHub('Project', rows);
  const indexContributions = rows => indexGitHub('Contribution', rows);

  async function loadIndex() {
    if (loading || complete) return;
    loading = true;
    const data = name => j(dp() + 'data/' + name + '.json');
    // Local collections are independent, so a slow reading journal can't block search.
    const sources = [
      data('papers').then(items => items.forEach(p => add({
        title: p.title, type: 'Publication', detail: [p.venue, p.year].filter(Boolean).join(' · '),
        body: [p.authors, p.abstract].join(' '), url: pages + 'papers.html#' + entryId('paper', p)
      }))),
      data('research').then(items => items.forEach(r => add({
        title: r.title, type: 'Research', detail: r.institution,
        body: [r.period, r.summary, r.supervisors, r.location].join(' '),
        url: pages + 'research.html#' + entryId('research', r)
      }))),
      watchRepositories(indexRepositories),
      watchContributions(indexContributions),
      data('moments').then(items => items.forEach(photo => {
        if (photo.caption) add({title: photo.caption, type: 'Moments',
          url: pages + 'moments.html#' + entryId('photo', {title: photo.caption})});
      })),
      emFetchJson().then(data => data.phases.forEach(phase => {
        phase.papers.forEach(p => add({
          title: p.title, type: 'Everyday MRI', detail: [p.year, p.authors].filter(Boolean).join(' · '),
          body: [p.topic, p.venue, p.doi, p.id].join(' '), url: pages + 'everyday.html#' + (p.id || phase.id)
        }));
      }))
    ];
    const results = await Promise.allSettled(sources.map(source => source.then(() => {
      if (dialog.open && input.value.trim()) render(true);
    })));
    partial = results.some(result => result.status === 'rejected');
    loading = false;
    complete = !partial;
    if (dialog.open && input.value.trim()) render(true);
  }

  // A single typo in a longer title word can still find the page offline.
  function nearWord(a, b) {
    if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + (a.length >= b.length ? 1 : 0)) === b.slice(i + (b.length >= a.length ? 1 : 0));
  }

  function matches(query) {
    const terms = query.split(' ');
    const found = [];
    for (const item of entries.values()) {
      if (!terms.every(term => item.name.includes(term) || item.words.includes(term))) continue;
      const score = item.name === query ? 100 : item.name.startsWith(query) ? 80
        : item.name.includes(query) ? 60 : item.type === 'Demo' && query === 'gri' ? 90 : terms.filter(term => item.name.includes(term)).length * 10 / terms.length;
      found.push({item, score});
    }
    if (!found.length && terms.some(term => term.length >= 5)) {
      return Array.from(entries.values()).filter(item => {
        const title = item.name.split(' ');
        return terms.every(term => item.name.includes(term) || title.some(word => nearWord(term, word)));
      });
    }
    return found.sort((a,b) => b.score - a.score).map(match => match.item);
  }

  function select(index, scroll) {
    if (selected >= 0) list.children[selected]?.setAttribute('aria-selected', 'false');
    selected = index;
    const option = list.children[index];
    if (!option) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    option.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', option.id);
    if (scroll) option.scrollIntoView({block: 'nearest', behavior: 'instant'});
  }

  function render(keepSelection = false) {
    const query = normalize(input.value);
    const previous = keepSelection && selected > 0 ? list.children[selected]?.href : '';
    const results = query ? matches(query) : shortcuts;
    clear.hidden = !input.value;
    status.textContent = !query ? 'Jump to' : results.length
      ? results.length + (results.length === 1 ? ' result' : ' results')
      : loading ? 'Searching…' : partial ? 'Some collections are unavailable. Reopen search to retry.'
      : 'No results. Try a title, author, or year.';
    const rows = results.map((item, index) => {
      const row = makeEditorialElement('a', 'search-option');
      row.id = 'result-' + index;
      row.href = item.url;
      row.tabIndex = -1;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', 'false');
      if (item.external) {
        row.target = '_blank';
        row.rel = 'noopener';
      }
      const copy = makeEditorialElement('span', 'search-copy');
      copy.append(makeEditorialElement('span', 'search-title', item.title));
      if (item.detail) copy.append(makeEditorialElement('small', '', item.detail));
      row.append(copy, makeEditorialElement('span', 'search-type', query ? item.type : ''));
      return row;
    });
    list.replaceChildren(...rows);
    if (!keepSelection) list.scrollTop = 0;
    const index = rows.findIndex(row => row.href === previous);
    select(index >= 0 ? index : rows.length ? 0 : -1, index >= 0);
  }

  function show() {
    if (dialog.open || document.querySelector('dialog[open]')) return;
    input.value = '';
    render();
    dialog.showModal();
    trigger.setAttribute('aria-expanded', 'true');
    input.focus({preventScroll: true});
    loadIndex();
  }
  trigger.addEventListener('click', show);
  trigger.addEventListener('pointerenter', loadIndex, {once: true});
  dialog.addEventListener('close', () => trigger.setAttribute('aria-expanded', 'false'));
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.querySelector('#search-close').addEventListener('click', () => dialog.close());
  clear.addEventListener('click', () => {
    input.value = '';
    render();
    input.focus();
  });
  input.addEventListener('input', () => render());
  input.addEventListener('keydown', event => {
    if (event.isComposing || !list.children.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const count = list.children.length;
      select((selected + (event.key === 'ArrowDown' ? 1 : -1) + count) % count, true);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      list.children[selected]?.click();
    }
  });
  list.addEventListener('pointermove', event => {
    const row = event.target.closest('a');
    if (row && event.pointerType === 'mouse' && row !== list.children[selected]) {
      select(Array.prototype.indexOf.call(list.children, row), false);
    }
  });
  list.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    dialog.close();
    if (!link.hash || link.pathname !== location.pathname || event.metaKey || event.ctrlKey || event.shiftKey) return;
    // Clicking a result already in this document should keep keyboard focus with it.
    const target = document.getElementById(link.hash.slice(1));
    if (target) {
      target.tabIndex = -1;
      target.focus({preventScroll: true});
    }
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.repeat || document.querySelector('dialog[open]')) return;
    const shortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
    const slash = event.key === '/' && !event.ctrlKey && !event.metaKey &&
      !event.target.closest('input, textarea, select, [contenteditable]');
    if (shortcut || slash) {
      event.preventDefault();
      show();
    }
  });
})();
