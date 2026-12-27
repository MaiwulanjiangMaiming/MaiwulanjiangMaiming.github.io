function dp(){return location.pathname.includes('/pages/')?'../':''}
var EM_CB='?v=20260626c';

// Reuse in-flight requests when the page and search need the same list.
const dataRequests = new Map();
function j(url) {
  if (!dataRequests.has(url)) {
    const request = fetch(url, {cache: 'no-cache'}).then(response => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).catch(error => {
      dataRequests.delete(url);
      throw error;
    });
    dataRequests.set(url, request);
  }
  return dataRequests.get(url);
}

// Keep links stable when entries are inserted or sorted by date.
function entryId(type, record) {
  return type + '-' + (record.id || record.title.normalize('NFKD').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
}

// A fragment requested before JSON arrives doesn't always acquire :target.
function markEntry() {
  document.querySelector('.linked-entry')?.classList.remove('linked-entry');
  const target = document.getElementById(location.hash.slice(1));
  if (target?.matches('.editorial-row, .editorial-gallery figure')) target.classList.add('linked-entry');
  return target;
}
window.addEventListener('hashchange', markEntry);

function revealEntry(container) {
  const target = markEntry();
  if (target && container.contains(target)) target.scrollIntoView({block: 'start', behavior: 'instant'});
}

function t(u){var url=u+(u.indexOf('?')===-1?EM_CB:'');return fetch(url,{cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.text()}).catch(function(err){console.error('Failed to load '+url+':',err);throw err})}
function groupByYear(list){var g={};(list||[]).forEach(function(pa){var y=Number(pa.year||0);g[y]=(g[y]||[]);g[y].push(pa)});var years=Object.keys(g).map(function(x){return Number(x)}).sort(function(a,b){return b-a});return {years:years,groups:g}}
function renderTimeline(years) {
  var timeline = document.getElementById('timeline');
  if (!timeline) return;
  timeline.hidden = years.length === 0;
  timeline.innerHTML = years.map(function(year) {
    return '<a href="#y-' + year + '">' + year + '</a>';
  }).join('');
}

function observeYearHeadings() {
  var links = Array.from(document.querySelectorAll('.publication-years a'));
  if (!links.length) return;

  function selectYear(hash) {
    links.forEach(function(link) {
      var active = link.hash === hash;
      link.classList.toggle('active', active);
      if (active) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function syncYearFromHash() {
    var group = document.getElementById(location.hash.slice(1))?.closest('.publication-year');
    var selected = links.find(function(link) { return link.hash === '#' + group?.getAttribute('aria-labelledby'); });
    selectYear(selected ? selected.hash : links[0].hash);
  }

  syncYearFromHash();
  window.addEventListener('hashchange', syncYearFromHash);

  var observer = new IntersectionObserver(function(entries) {
    if (links.some(function(link) { return link.hash === location.hash; })) return;
    var visible = entries.find(function(entry) { return entry.isIntersecting; });
    if (visible) selectYear('#' + visible.target.id);
  }, { rootMargin: '-40% 0px -50% 0px', threshold: .01 });

  links.forEach(function(link) {
    var heading = document.getElementById(link.hash.slice(1));
    if (heading) observer.observe(heading);
  });
}
function ensureLightbox(gallery) {
  if (document.querySelector('dialog.editorial-lightbox')) return;

  var dialog = makeEditorialElement('dialog', 'editorial-lightbox');
  dialog.setAttribute('aria-label', 'Photo viewer');
  dialog.innerHTML = `
    <button type="button" class="editorial-lightbox-close" aria-label="Close photo viewer" autofocus>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18L18 6"/></svg>
    </button>
    <figure>
      <img alt="" draggable="false">
      <figcaption>
        <button type="button" aria-label="Previous photo">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>
        </button>
        <span role="status" aria-atomic="true"><span></span><small></small></span>
        <button type="button" aria-label="Next photo">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>
        </button>
      </figcaption>
    </figure>`;
  var image = dialog.querySelector('img');
  var caption = dialog.querySelector('[role="status"] span');
  var count = dialog.querySelector('small');
  var controls = dialog.querySelectorAll('figcaption button');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let photos, current, zoom;
  let closing = false;

  function showPhoto(index) {
    if (closing) return;
    photos[current]?.classList.remove('in-viewer');
    current = (index + photos.length) % photos.length;
    photos[current].classList.add('in-viewer');
    var thumbnail = photos[current].querySelector('img');
    var label = photos[current].parentElement.querySelector('figcaption');
    image.src = thumbnail.currentSrc || thumbnail.src;
    caption.textContent = label ? label.textContent : '';
    count.textContent = (current + 1) + ' / ' + photos.length;
  }

  // Account for object-fit: contain in the viewer and cover on the grid.
  // Scale uniformly and crop any overhang instead of stretching the photo.
  function thumbnailFrame(thumb, box) {
    const ratio = image.naturalWidth && image.naturalHeight ? image.naturalWidth / image.naturalHeight : 1.5;
    const width = Math.min(box.width, box.height * ratio);
    const scale = Math.max(thumb.width / width, thumb.height * ratio / width);
    const x = thumb.left - box.left + (thumb.width - box.width) / 2;
    const y = thumb.top - box.top + (thumb.height - box.height) / 2;
    const cropX = Math.max(0, (box.width - thumb.width / scale) / 2);
    const cropY = Math.max(0, (box.height - thumb.height / scale) / 2);
    return {
      transform: 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')',
      clipPath: 'inset(' + cropY + 'px ' + cropX + 'px round ' + (.4 / scale) + 'rem)'
    };
  }

  function finishClose() {
    photos[current].classList.remove('in-viewer');
    dialog.close();
    photos[current].focus({preventScroll: true});
    closing = false;
  }

  function animatePhoto(exit) {
    const target = photos[current];
    if (exit) {
      const bounds = target.getBoundingClientRect();
      const header = document.querySelector('.site-header');
      const top = header ? header.getBoundingClientRect().bottom : 0;
      if (bounds.bottom <= top || bounds.top >= window.innerHeight) {
        target.scrollIntoView({block: 'center', behavior: 'instant'});
      }
    }
    // Escape during the opening motion should reverse from the current frame.
    let expanded = {transform: 'none', clipPath: 'inset(0px 0px round .4rem)'};
    if (zoom) {
      const style = getComputedStyle(image);
      expanded = {transform: style.transform, clipPath: style.clipPath};
      zoom.cancel();
      zoom = null;
    }
    const thumb = target.getBoundingClientRect();
    const box = image.getBoundingClientRect();
    dialog.classList.toggle('viewer-visible', !exit);
    if (reduced.matches || !image.animate || !thumb.width || !thumb.height || !box.width || !box.height) {
      if (exit) finishClose();
      return;
    }
    const small = thumbnailFrame(thumb, box);
    zoom = image.animate(exit ? [expanded, small] : [small, expanded], {
      duration: exit ? 275 : 345,
      fill: 'both',
      easing: exit ? 'cubic-bezier(.32,0,.2,1)' : 'cubic-bezier(.2,.78,.22,1)'
    });
    zoom.onfinish = function(event) {
      if (event.target !== zoom) return;
      zoom.cancel();
      zoom = null;
      if (exit) finishClose();
    };
  }

  function closePhoto() {
    if (closing || !dialog.open) return;
    closing = true;
    animatePhoto(true);
  }

  gallery.addEventListener('click', function(event) {
    var button = event.target.closest('.editorial-photo');
    if (!button || dialog.open) return;
    photos = Array.from(gallery.querySelectorAll('.editorial-photo'));
    controls.forEach(function(control) { control.hidden = photos.length < 2; });
    showPhoto(photos.indexOf(button));
    dialog.showModal();
    animatePhoto(false);
  });

  dialog.querySelector('.editorial-lightbox-close').addEventListener('click', closePhoto);
  dialog.addEventListener('cancel', function(event) {
    event.preventDefault();
    closePhoto();
  });
  dialog.addEventListener('click', function(event) {
    if (event.target === dialog) closePhoto();
  });
  controls[0].addEventListener('click', function() { showPhoto(current - 1); });
  controls[1].addEventListener('click', function() { showPhoto(current + 1); });
  dialog.addEventListener('keydown', function(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    showPhoto(current + (event.key === 'ArrowRight' ? 1 : -1));
  });

  var start;
  image.addEventListener('touchstart', function(event) {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive: true});
  image.addEventListener('touchend', function(event) {
    if (!start) return;
    var dx = event.changedTouches[0].clientX - start.clientX;
    var dy = event.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.5)) showPhoto(current + (dx < 0 ? 1 : -1));
  }, {passive: true});
  document.body.append(dialog);
}
function sanitizeSup(s){if(!s)return '';return s.replace(/^\s*(Supervisor(s)?\s*:\s*)/i,'').trim()}
function publicationEntry(paper) {
  var entry = document.createElement('li');
  entry.className = 'editorial-row publication-entry';
  entry.id = entryId('paper', paper);
  var title = document.createElement('h3');
  var href = [paper.pdf, paper.link].find(function(url) {
    return typeof url === 'string' && url.trim() && url.trim() !== '#';
  });

  if (href) {
    var link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = paper.title;
    title.append(link);
  } else {
    title.textContent = paper.title;
  }
  entry.append(title);

  if (paper.authors?.length) {
    // Older JSON exports sometimes split a surname and its initials at the comma.
    const authors = [];
    for (const part of [].concat(paper.authors)) {
      if (authors.length && /^(?:[A-Z]\. ?)+$/.test(part)) {
        authors[authors.length - 1] += ', ' + part;
      } else {
        authors.push(part);
      }
    }
    const credit = makeEditorialElement('p', 'publication-authors');
    authors.forEach((name, index) => {
      if (index) credit.append(', ');
      credit.append(makeEditorialElement('span', '', name.replace(/, /g, ',\u00a0')));
    });
    entry.append(credit);
  }
  [
    ['publication-venue', paper.venue],
    ['publication-abstract', paper.abstract]
  ].forEach(function(detail) {
    if (!detail[1]) return;
    var text = document.createElement('p');
    text.className = detail[0];
    text.textContent = detail[1];
    entry.append(text);
  });

  return entry;
}

function renderPapers() {
  var papers = document.getElementById('papers');
  if (!papers) return;
  papers.innerHTML = '<div class="loading"><span class="loading-spinner"></span>Loading publications...</div>';

  return j(dp() + 'data/papers.json').then(function(list) {
    var grouped = groupByYear(list);
    renderTimeline(grouped.years);
    if (!grouped.years.length) {
      papers.innerHTML = '<p class="muted">No publications listed yet.</p>';
      return;
    }

    var groups = grouped.years.map(function(year) {
      var section = document.createElement('section');
      section.className = 'publication-year';
      var heading = document.createElement('h2');
      heading.id = 'y-' + year;
      heading.textContent = year;
      section.setAttribute('aria-labelledby', heading.id);
      var entries = document.createElement('ul');
      entries.className = 'editorial-list';
      grouped.groups[year].forEach(function(paper) {
        entries.append(publicationEntry(paper));
      });
      section.append(heading, entries);
      return section;
    });
    papers.replaceChildren.apply(papers, groups);
    observeYearHeadings();

    revealEntry(papers);
  }).catch(function() {
    papers.innerHTML = '<p class="muted">Failed to load publications. Please try again later.</p>';
  });
}
/* ===== Everyday MRI (reads from the EverydayMRI GitHub repo via jsDelivr) ===== */
var EM_BASE='https://cdn.jsdelivr.net/gh/MaiwulanjiangMaiming/EverydayMRI@main/';
var EM_BASE_RAW='https://raw.githubusercontent.com/MaiwulanjiangMaiming/EverydayMRI/main/';
function emFetchJson(){
  // When running locally (localhost or file://), prefer the local data file first
  var isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.protocol === 'file:';
  if (isLocal) {
    return j(dp() + 'data/everyday.json').catch(function(){
      return j(EM_BASE + 'index.json').catch(function(){ return j(EM_BASE_RAW + 'index.json') });
    });
  }
  return j(EM_BASE+'index.json').catch(function(){return j(EM_BASE_RAW+'index.json').catch(function(){return j(dp()+'data/everyday.json')})});
}
function emFetchText(u){return t(u).catch(function(){return t(u.replace(EM_BASE,EM_BASE_RAW))})}
function makeEditorialElement(tag, className, content) {
  var element = document.createElement(tag);
  if (className) element.className = className;
  if (content != null) element.textContent = content;
  return element;
}

function renderEveryday() {
  var wrap = document.getElementById('everyday');
  var index = document.getElementById('timeline');
  var stats = document.getElementById('reading-stats');
  if (!wrap) return;
  wrap.innerHTML = '<p class="editorial-meta" role="status">Loading the reading list…</p>';
  if (index) {
    index.hidden = true;
    index.replaceChildren();
  }

  return emFetchJson().then(function(data) {
    var repo = 'https://github.com/MaiwulanjiangMaiming/EverydayMRI';
    var total = 0;
    var completed = 0;
    var phaseLinks = [];
    var phaseSections = (data.phases || []).map(function(phase) {
      var papers = phase.papers || [];
      var read = papers.filter(function(paper) { return paper.status === 'done'; }).length;
      total += papers.length;
      completed += read;

      var jump = makeEditorialElement('a');
      jump.href = '#' + phase.id;
      jump.title = phase.title + ' · ' + read + ' of ' + papers.length + ' papers read';
      jump.setAttribute('aria-label', phase.id + ' · ' + jump.title);
      jump.append(makeEditorialElement('span', 'em-tl-id', phase.id), makeEditorialElement('span', 'em-tl-count', papers.length));
      phaseLinks.push(jump);

      var section = makeEditorialElement('section', 'editorial-section em-phase');
      var heading = makeEditorialElement('h2', 'year-heading', phase.id + ' · ' + phase.title);
      heading.id = phase.id;
      if (phase.focus) heading.append(' ', makeEditorialElement('span', 'em-status em-focus', 'focus'));
      section.setAttribute('aria-labelledby', heading.id);
      section.append(heading);
      if (phase.goal) section.append(makeEditorialElement('p', 'editorial-meta em-goal', phase.goal));

      var entries = makeEditorialElement('ul', 'editorial-list');
      papers.forEach(function(paper) {
        var row = makeEditorialElement('li', 'editorial-row em-paper');
        if (paper.id) row.id = paper.id;
        var copy = makeEditorialElement('div', 'em-paper-copy');
        var title = makeEditorialElement('h3', '', paper.title);
        var meta = [paper.authors, paper.year, paper.venue].filter(Boolean).join(' · ');
        if (paper.note && paper.status === 'done') {
          var note = makeEditorialElement('a', 'em-note-link', paper.title);
          note.href = repo + '/blob/main/' + paper.note;
          note.setAttribute('aria-haspopup', 'dialog');
          note.setAttribute('aria-label', 'Read notes for ' + paper.title);
          note.dataset.note = paper.note;
          title.replaceChildren(note);
        }
        copy.append(title);
        if (meta) copy.append(makeEditorialElement('p', 'editorial-meta em-meta', meta));

        var links = makeEditorialElement('div', 'em-paper-links');
        if (paper.id) links.append(makeEditorialElement('span', 'em-id', paper.id));
        if (paper.status && paper.status !== 'planned') {
          links.append(makeEditorialElement('span', 'em-status', paper.status));
        }
        if (paper.doi) {
          var doi = makeEditorialElement('a', 'em-doi-link with-arrow', 'Paper');
          doi.href = 'https://doi.org/' + paper.doi;
          doi.setAttribute('aria-label', 'Paper · ' + paper.title + ' (opens in a new tab)');
          doi.target = '_blank';
          doi.rel = 'noopener';
          links.append(doi);
        }
        row.append(copy, links);
        entries.append(row);
      });
      section.append(entries);
      return section;
    });

    var progress = makeEditorialElement('span', 'em-progress-text', completed + ' of ' + total + ' papers read');
    if (completed) {
      var bar = makeEditorialElement('progress', 'em-progress-bar');
      bar.max = total;
      bar.value = completed;
      bar.setAttribute('aria-label', 'Reading progress');
      progress.append(bar);
    }
    var actions = makeEditorialElement('div', 'em-actions');
    [['GitHub', repo], ['Roadmap', repo + '/blob/main/roadmap.md']].forEach(function(item) {
      var link = makeEditorialElement('a', 'editorial-link with-arrow', item[0]);
      link.href = item[1];
      link.target = '_blank';
      link.rel = 'noopener';
      actions.append(link);
    });
    stats.replaceChildren(progress, actions);
    stats.hidden = false;
    wrap.replaceChildren(...phaseSections);
    if (index) {
      index.replaceChildren(...phaseLinks);
      index.hidden = !phaseLinks.length;
    }

    bindNoteLinks();
    revealEntry(wrap);
    observePhaseHeadings();
  }, function() {
    wrap.innerHTML = '<p role="alert" class="editorial-meta">Couldn’t load the reading list. <button type="button" class="em-retry">Try again</button></p>';
    wrap.querySelector('button').addEventListener('click', renderEveryday);
    if (index) index.hidden = true;
  });
}

function observePhaseHeadings() {
  var index = document.querySelector('.everyday-index');
  if (!index || !index.children.length) return;
  var sections = document.querySelectorAll('.em-phase');
  var narrow = window.matchMedia('(max-width: 660px)');
  var active;
  var frame;

  function update() {
    frame = null;
    // The phase index sits next to the text on desktop and above it on phones.
    var bounds = index.getBoundingClientRect();
    var line = (narrow.matches ? bounds.bottom : bounds.top) + 24;
    var next = index.firstElementChild;
    for (var i = 1; i < sections.length; i++) {
      if (sections[i].getBoundingClientRect().top > line) break;
      next = index.children[i];
    }
    if (active === next) return;
    if (active) active.removeAttribute('aria-current');
    active = next;
    active.setAttribute('aria-current', 'location');
    if (index.scrollHeight > index.clientHeight) {
      var item = active.getBoundingClientRect();
      if (item.bottom > bounds.bottom) index.scrollTop += item.bottom - bounds.bottom;
      if (item.top < bounds.top) index.scrollTop -= bounds.top - item.top;
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  update();
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
}

function openNote(link) {
  var reader = makeEditorialElement('dialog', 'em-reader');
  reader.setAttribute('aria-label', 'Notes on ' + link.textContent);
  var toolbar = makeEditorialElement('div', 'em-reader-toolbar');
  var source = makeEditorialElement('a', 'editorial-link with-arrow', 'View on GitHub');
  source.href = link.href;
  source.target = '_blank';
  source.rel = 'noopener';
  var close = makeEditorialElement('button', 'em-reader-close', 'Close');
  close.type = 'button';
  close.autofocus = true;
  toolbar.append(source, close);
  var body = makeEditorialElement('article', 'em-reader-body');
  body.tabIndex = 0;
  reader.append(toolbar, body);
  document.body.append(reader);
  close.addEventListener('click', function() { reader.close(); });
  reader.addEventListener('click', function(event) {
    if (event.target === reader) reader.close();
  });
  reader.addEventListener('close', function() { reader.remove(); });
  reader.showModal();

  function load() {
    body.innerHTML = '<p role="status" class="editorial-meta">Loading note…</p>';
    emFetchText(EM_BASE + link.dataset.note).then(function(md) {
      if (!reader.open) return;
      var text = md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
      if (!window.marked || !window.marked.parse) {
        body.replaceChildren(makeEditorialElement('pre', 'em-plain-note', text));
        return;
      }
      // Only insert formatting and safe links from externally hosted Markdown.
      var template = document.createElement('template');
      template.innerHTML = window.marked.parse(text);
      template.content.querySelectorAll('*').forEach(function(node) {
        if (!/^(H[1-6]|P|BR|HR|STRONG|EM|DEL|CODE|PRE|UL|OL|LI|BLOCKQUOTE|TABLE|THEAD|TBODY|TR|TH|TD|A|IMG|SUP|SUB)$/.test(node.tagName)) {
          node.remove();
          return;
        }
        var attr = node.tagName === 'IMG' ? 'src' : 'href';
        var path = node.getAttribute(attr);
        var alt = node.getAttribute('alt');
        node.getAttributeNames().forEach(function(name) { node.removeAttribute(name); });
        if (node.tagName === 'IMG') node.alt = alt || '';
        if (path && (node.tagName === 'A' || node.tagName === 'IMG')) {
          var url = new URL(path, node.tagName === 'IMG' ? EM_BASE + link.dataset.note : link.href);
          if (url.protocol === 'https:') node.setAttribute(attr, url.href);
        }
      });
      body.replaceChildren(template.content);
    }).catch(function() {
      if (!reader.open) return;
      body.innerHTML = '<p role="alert">Couldn’t load this note. <button type="button" class="em-retry">Try again</button></p>';
      body.querySelector('button').addEventListener('click', load);
    });
  }
  load();
}

function bindNoteLinks() {
  document.querySelectorAll('.em-note-link').forEach(function(link) {
    link.addEventListener('click', function(event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openNote(link);
    });
  });
}
function extractYear(s){var m=(s||'').match(/\b(20\d{2}|19\d{2})\b/);return m?parseInt(m[1],10):0}
function renderResearch() {
  var research = document.getElementById('research');
  if (!research) return;
  research.innerHTML = '<div class="loading"><span class="loading-spinner"></span>Loading research...</div>';

  return j(dp() + 'data/research.json').then(function(list) {
    var sorted = (list || []).slice().sort(function(a, b) {
      return extractYear(b.period) - extractYear(a.period);
    });
    if (!sorted.length) {
      research.replaceChildren(makeEditorialElement('p', 'editorial-meta', 'No research experience listed yet.'));
      return;
    }

    var entries = makeEditorialElement('ul', 'editorial-list research-entries');
    sorted.forEach(function(record) {
      var entry = makeEditorialElement('li', 'editorial-row research-entry');
      entry.id = entryId('research', record);
      var period = makeEditorialElement('span', 'editorial-meta research-period', record.period);
      var copy = makeEditorialElement('div', 'research-copy');
      copy.append(makeEditorialElement('h2', '', record.title));

      var affiliations = [record.institution, record.location].filter(Boolean).join(' · ');
      if (affiliations) copy.append(makeEditorialElement('p', 'editorial-meta', affiliations));
      var supervisors = sanitizeSup(record.supervisors);
      if (supervisors) {
        var attribution = makeEditorialElement('p', 'editorial-meta');
        attribution.append('Supervisors · ', makeEditorialElement('em', '', supervisors));
        copy.append(attribution);
      }
      var summary = record.summary;
      if (summary) copy.append(makeEditorialElement('p', 'research-summary', summary));
      entry.append(period, copy);
      entries.append(entry);
    });
    research.replaceChildren(entries);
    revealEntry(research);
  }).catch(function() {
    research.innerHTML = '<p class="muted">Failed to load research. Please try again later.</p>';
  });
}

// Each collection has one live request and one list of subscribers per page.
// The saved list can paint first, but never overwrites a newer GitHub response.
function githubCollection(name, fetchLive) {
  const listeners = new Set();
  let current, pending, checkedAt = 0;

  function publish(rows, status, api) {
    rows = rows.map(repo => ({...repo,
      category: name === 'repos' ? api.classifyRepo(repo) : 'Contribution'
    }));
    current = {rows, status};
    for (const listener of listeners) listener(rows, status);
  }

  async function load() {
    const api = await import('./repositories.mjs?v=2');
    const snapshot = j(dp() + 'data/' + name + '.json').catch(() => null);
    snapshot.then(rows => {
      if (!current && rows) publish(rows, 'loading', api);
    });
    let rows;
    try {
      rows = await fetchLive(api);
    } catch (error) {
      const saved = current?.rows || await snapshot;
      if (!saved) throw error;
      publish(saved, 'saved', api);
      return;
    }
    publish(rows, 'live', api);
  }

  function refresh() {
    if (!pending) {
      pending = load().finally(() => { pending = null; checkedAt = Date.now(); });
    }
    return pending;
  }

  function resume() {
    if (listeners.size && !document.hidden && (current?.status !== 'live' || Date.now() - checkedAt > 300000)) {
      refresh().catch(() => {});
    }
  }
  window.addEventListener('online', resume);
  window.addEventListener('pageshow', resume);
  document.addEventListener('visibilitychange', resume);
  return function subscribe(listener) {
    listeners.add(listener);
    if (current) listener(current.rows, current.status);
    if (pending) return pending;
    if (current?.status === 'live' && Date.now() - checkedAt < 300000) return Promise.resolve();
    return refresh();
  };
}

const watchRepositories = githubCollection('repos', api => api.fetchRepositories());
const watchContributions = githubCollection('contributions', api => api.fetchContributions());

function setupRepoFilter(container) {
  const filter = document.getElementById('repo-filter');
  const rows = Array.from(container.querySelectorAll('[data-category]'));
  if (!filter) return;
  const categories = [...new Set(rows.map(row => row.dataset.category))].sort();
  const previous = filter.value;
  filter.replaceChildren(new Option('All categories', ''), ...categories.map(name => new Option(name, name)));
  if (categories.includes(previous)) filter.value = previous;
  filter.hidden = categories.length < 2;
  function filterRows() {
    rows.forEach(row => { row.hidden = !!filter.value && row.dataset.category !== filter.value; });
  }
  filter.onchange = filterRows;
  filterRows();
}

function renderGitHubRepos() {
  const container = document.getElementById('github-repos');
  const lists = {repos: null, contributions: null};
  const downloads = new Map();

  function status(name, state) {
    const message = document.getElementById(name + '-status');
    message.hidden = state !== 'saved' && state !== 'error';
    const label = name === 'repos' ? 'repositories' : 'contributions';
    message.textContent = state === 'error' ? 'Could not load ' + label + '.' :
      state === 'saved' ? 'Showing the last saved ' + label + '. GitHub is unavailable.' : '';
  }

  function updateDownloads() {
    for (const el of container.querySelectorAll('.ext-downloads')) {
      const values = downloads.get(el.dataset.repo) || {};
      const counts = [];
      if (values.vscode != null) counts.push(values.vscode.toLocaleString('en-US') + ' VS Code');
      if (values.openvsx != null) counts.push(values.openvsx.toLocaleString('en-US') + ' Open VSX');
      el.hidden = !counts.length;
      el.querySelector('.dl-count').textContent = counts.join(' / ');
    }
  }

  async function refreshDownloads(rows) {
    const api = await import('./repositories.mjs?v=2');
    const fresh = await api.fetchDownloads(rows);
    for (const [name, counts] of Object.entries(fresh)) {
      downloads.set(name, {...downloads.get(name), ...counts});
    }
    updateDownloads();
  }

  function escapeText(value) {
    return String(value).replace(/[&<>"']/g, function(character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  let lastList;
  function renderList(name, items, state) {
    status(name, state);
    lists[name] = items;
    if (name === 'repos') {
      if (state === 'live') refreshDownloads(items);
      for (const repo of items) {
        if (repo.downloads && !downloads.has(repo.name)) downloads.set(repo.name, repo.downloads);
      }
    }
    if (!lists.repos) return;
    const repos = lists.repos.concat(lists.contributions || []);
    // Avoid replacing focused links or resetting a filter on an unchanged refresh.
    const list = JSON.stringify(repos.map(({downloads, updated_at, ...row}) => row));
    if (lastList === list) return;
    const firstPaint = lastList === undefined;
    lastList = list;
    if (!repos.length) {
      container.innerHTML = '<li class="muted">No public repositories found.</li>';
      setupRepoFilter(container);
      return;
    }
    var html = repos.map(function(repo) {
      var language = repo.language ? escapeText(repo.language) : '';
      var name = escapeText(repo.name);
      var url = repo.html_url;
      var lang = language
        ? '<span class="repo-lang"><span class="lang-dot" data-lang="' + language + '"></span>' + language + '</span>'
        : '';

      // Stars
      var stars = repo.stargazers_count > 0
        ? '<span class="repo-stat" title="Stars"><svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><path d="M8 .25a.75.75 0 01.673.418l1.882 3.815 4.21.612a.75.75 0 01.416 1.279l-3.046 2.97.719 4.192a.75.75 0 01-1.088.791L8 12.347l-3.766 1.98a.75.75 0 01-1.088-.79l.72-4.194L.818 6.374a.75.75 0 01.416-1.28l4.21-.611L7.327.668A.75.75 0 018 .25z"></path></svg> ' + repo.stargazers_count.toLocaleString('en-US') + '</span>'
        : '';

      // Forks
      var forks = repo.forks_count > 0
        ? '<span class="repo-stat" title="Forks"><svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><path d="M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75v-.878a2.25 2.25 0 111.5 0v.878a2.25 2.25 0 01-2.25 2.25h-1.5v2.128a2.251 2.251 0 11-1.5 0V8.5h-1.5A2.25 2.25 0 013.5 6.25v-.878a2.25 2.25 0 111.5 0zM5 3.25a.75.75 0 10-1.5 0 .75.75 0 001.5 0zm6.75.75a.75.75 0 100-1.5.75.75 0 000 1.5zM8 12.25a.75.75 0 100-1.5.75.75 0 000 1.5z"></path></svg> ' + repo.forks_count.toLocaleString('en-US') + '</span>'
        : '';

      // Is this repo an extension?
      var isExt = repo.category === 'Extension';

      // Extension downloads placeholder (only for extension repos)
      var dlPlaceholder = isExt
        ? '<span class="repo-stat ext-downloads" hidden data-repo="' + name + '"><svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><path d="M2.75 14A1.75 1.75 0 011 12.25v-2.5a.75.75 0 011.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 00.25-.25v-2.5a.75.75 0 011.5 0v2.5A1.75 1.75 0 0113.25 14H2.75zM7.25 7.689V2a.75.75 0 011.5 0v5.689l1.97-1.969a.749.749 0 011.275.326.749.749 0 01-.215.734l-3.25 3.25a.75.75 0 01-1.06 0l-3.25-3.25a.749.749 0 01.326-1.275.749.749 0 01.734.215L7.25 7.689z"/></svg> <span class="dl-count">—</span></span>'
        : '';

      var category = escapeText(repo.category);
      return '<li class="editorial-row github-repo" data-category="' + category + '">' +
        '<span class="repo-category">' + category + '</span>' +
        '<h3><a href="' + escapeText(url) + '" target="_blank" rel="noopener">' + name + '</a></h3>' +
        (repo.description ? '<p class="repo-desc">' + escapeText(repo.description) + '</p>' : '') +
        '<div class="repo-meta editorial-meta">' + lang + stars + forks + dlPlaceholder + '</div>' +
        '</li>';
    }).join('');

    container.innerHTML = html;
    setupRepoFilter(container);
    updateDownloads();
    // On a direct fragment visit the scanner above can fill the entire page
    // before these rows arrive. Align just once, never on a later refresh.
    if (firstPaint && location.hash === '#repositories') {
      document.getElementById('repositories').scrollIntoView({block: 'start', behavior: 'instant'});
    }
  }

  watchRepositories((items, state) => renderList('repos', items, state))
    .catch(() => renderList('repos', [], 'error'));
  watchContributions((items, state) => renderList('contributions', items, state))
    .catch(() => renderList('contributions', [], 'error'));
}

function renderMoments() {
  var gallery = document.getElementById('gallery');
  if (!gallery) return;
  gallery.innerHTML = '<div class="loading" style="grid-column:1/-1"><span class="loading-spinner"></span>Loading gallery...</div>';

  return j(dp() + 'data/moments.json').then(function(list) {
    ensureLightbox(gallery);
    var photos = list.map(function(moment) {
      var figure = document.createElement('figure');
      if (moment.caption) figure.id = entryId('photo', {title: moment.caption});
      var button = makeEditorialElement('button', 'editorial-photo');
      var image = document.createElement('img');
      button.type = 'button';
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-label', moment.caption ? 'View photo: ' + moment.caption : 'View photo');
      image.src = moment.url;
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      button.append(image);
      figure.append(button);
      if (moment.caption) figure.append(makeEditorialElement('figcaption', 'editorial-meta', moment.caption));
      return figure;
    });
    gallery.replaceChildren(...photos);
    revealEntry(gallery);
  }).catch(function() {
    gallery.innerHTML = '<p class="muted" style="grid-column:1/-1">Failed to load gallery. Please try again later.</p>';
  });
}
