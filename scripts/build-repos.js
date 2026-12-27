const fs = require('node:fs');
const path = require('node:path');
const data = path.join(__dirname, '..', 'data');
const token = process.env.GITHUB_TOKEN;

function save(name, rows) {
  fs.writeFileSync(path.join(data, name + '.json'), JSON.stringify(rows, null, 2) + '\n');
  console.log('Saved ' + rows.length + ' entries in ' + name + '.json');
}

async function build() {
  const {fetchRepositories, fetchContributions, fetchDownloads} = await import('../js/repositories.mjs');
  // The search API has a separate rate limit. Keep a good snapshot if just
  // that endpoint fails, without blocking updates to the owner's repositories.
  const [repos, contributions] = await Promise.all([
    fetchRepositories(token),
    fetchContributions(token).catch(error => {
      if (!fs.existsSync(path.join(data, 'contributions.json'))) throw error;
      console.warn('Keeping previous contributions:', error.message);
      return null;
    })
  ]);
  const output = path.join(data, 'repos.json');
  const previous = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, 'utf8')) : [];
  const downloads = await fetchDownloads(repos);
  for (const repo of repos) {
    const saved = previous.find(r => r.name === repo.name)?.downloads;
    const {vscode, openvsx} = {...saved, ...downloads[repo.name]};
    if (vscode != null || openvsx != null) repo.downloads = {vscode, openvsx};
  }
  save('repos', repos);
  if (contributions) save('contributions', contributions);
}

build().catch(error => {
  console.error('Repository update failed:', error);
  process.exitCode = 1;
});
