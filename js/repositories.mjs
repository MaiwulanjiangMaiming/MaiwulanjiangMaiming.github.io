// Shared by the website and the scheduled build. Keep GitHub's public metadata
// intact, including a missing description when the repository has none.
export const owner = 'MaiwulanjiangMaiming';
const extensions = new Set(['NiftiSpy', 'MatrixSpy', 'Project-Manager-X']);

async function json(url, options = {}) {
  const response = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(8000), ...options });
  if (!response.ok) throw new Error(new URL(url).hostname + ' returned ' + response.status);
  return response.json();
}

function repoInfo(repo, name) {
  const {html_url, description, language, stargazers_count, forks_count, topics, updated_at} = repo;
  return {name, html_url, description, language, stargazers_count, forks_count,
    topics: topics || [], updated_at};
}

const mostStars = (a, b) => b.stargazers_count - a.stargazers_count;

export async function fetchRepositories(token) {
  const headers = {Accept: 'application/vnd.github+json'};
  if (token) headers.Authorization = 'Bearer ' + token;
  const rows = new Map();
  for (let page = 1; ; page++) {
    const repos = await json('https://api.github.com/users/' + owner +
      '/repos?sort=updated&per_page=100&type=owner&page=' + page, {headers});
    if (!Array.isArray(repos)) throw new Error('Invalid GitHub response');
    for (const repo of repos) {
      if (repo.private || repo.fork || repo.name.toLowerCase() === owner.toLowerCase()) continue;
      rows.set(repo.name, repoInfo(repo, repo.name));
    }
    if (repos.length < 100) break;
  }
  return [...rows.values()].sort(mostStars);
}

export function classifyRepo(repo) {
  if (extensions.has(repo.name) || repo.name === 'Markedit-Voice') return 'Extension';
  if (repo.name === 'EverydayMRI') return 'Research';
  if (/^Dual(WeChat|ChatGPT)$|toolkit/i.test(repo.name)) return 'Tool';
  const text = [repo.description, ...repo.topics].join(' ');
  if (/github\.io|website|personal|blog|portfolio/i.test(text)) return 'Website';
  if (/research|paper|thesis|dissertation|academic|study/i.test(text)) return 'Research';
  if (/library|framework|sdk|\bapi\b/i.test(text)) return 'Library';
  if (/\bcli\b|tool|utility|script|automation/i.test(text)) return 'Tool';
  if (/tutorial|learning|course|notes|cheatsheet/i.test(text)) return 'Learning';
  if (/demo|example|playground|sandbox/i.test(text)) return 'Demo';
  return 'Project';
}

// Stores publish separate figures. A failed request must never become a zero.
export async function fetchDownloads(repos) {
  const names = repos.map(repo => repo.name).filter(name => extensions.has(name));
  const counts = {};
  if (!names.length) return counts;
  const criteria = names.map(name => ({filterType: 7, value: owner + '.' + name.toLowerCase()}));
  const marketplace = json('https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery?api-version=3.0-preview.1', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Accept: 'application/json; api-version=3.0-preview.1'},
    body: JSON.stringify({filters: [{criteria}], assetTypes: [], flags: 256})
  }).then(data => {
    for (const ext of data.results[0].extensions) {
      const name = names.find(n => n.toLowerCase() === ext.extensionName.toLowerCase());
      const count = ext.statistics?.find(s => s.statisticName === 'install')?.value;
      if (name && Number.isFinite(count)) (counts[name] ??= {}).vscode = count;
    }
  });
  const openVSX = names.map(async name => {
    const data = await json('https://open-vsx.org/api/' + (owner + '/' + name).toLowerCase());
    if (Number.isFinite(data.downloadCount)) (counts[name] ??= {}).openvsx = data.downloadCount;
  });
  await Promise.allSettled([marketplace, ...openVSX]);
  return counts;
}

// PRs establish the upstream project. Commit search also returns mirrors of the
// same history, so compare full SHAs before displaying any commit-only project.
async function searchContributions(type, token) {
  const headers = {Accept: 'application/vnd.github+json'};
  if (token) headers.Authorization = 'Bearer ' + token;
  const query = (type === 'issues' ? 'is:pr is:merged ' : '') +
    'is:public author:' + owner + ' -user:' + owner;
  const items = [];
  for (let page = 1; ; page++) {
    const params = new URLSearchParams({q: query, per_page: 100, page});
    const result = await json('https://api.github.com/search/' + type + '?' + params, {headers});
    if (result.incomplete_results || !Array.isArray(result.items) || result.total_count > 1000) {
      throw new Error('Incomplete GitHub search results');
    }
    items.push(...result.items);
    if (items.length >= result.total_count) return items;
    if (!result.items.length) throw new Error('Missing GitHub search page');
  }
}

export async function fetchContributions(token) {
  const [pulls, commits] = await Promise.all([
    searchContributions('issues', token), searchContributions('commits', token)
  ]);
  const names = new Set();
  for (const pr of pulls) {
    if (!pr.pull_request?.merged_at) continue;
    names.add(new URL(pr.html_url).pathname.split('/').slice(1, 3).join('/'));
  }
  const seen = new Set(commits.filter(c => names.has(c.repository.full_name)).map(c => c.sha));
  // Prefer the oldest repository when a commit appears in several copies.
  commits.sort((a, b) => a.repository.id - b.repository.id);
  for (const {repository, sha} of commits) {
    if (repository.private || repository.fork || seen.has(sha)) continue;
    seen.add(sha);
    names.add(repository.full_name);
  }

  // The search API omits star counts and languages. Read the actual repositories
  // so contributions and personal projects use the exact same metadata.
  const headers = {Accept: 'application/vnd.github+json'};
  if (token) headers.Authorization = 'Bearer ' + token;
  const rows = new Map();
  await Promise.all([...names].map(async name => {
    if (name.split('/')[0].toLowerCase() === owner.toLowerCase()) return;
    const repo = await json('https://api.github.com/repos/' + name, {headers, cache: 'default'});
    if (repo.private || repo.owner.login.toLowerCase() === owner.toLowerCase()) return;
    rows.set(repo.full_name, repoInfo(repo, repo.full_name));
  }));
  return [...rows.values()].sort((a, b) => mostStars(a, b) || a.name.localeCompare(b.name));
}
