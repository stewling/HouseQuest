'use strict';

// ============================================================================
// HouseQuest Version Info, CHANGELOG.md Parser & GitHub Update Checker
// Zero external dependencies — caches remote checks for 30 minutes.
// ============================================================================

const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const ROOT_DIR = path.join(__dirname, '..');
const REPO_SLUG = process.env.HOUSEQUEST_GITHUB_REPO || 'stewling/HouseQuest';
const REPO_URL = `https://github.com/${REPO_SLUG}`;

let cachedLocalInfo = null;
let cachedUpdateCheck = null;
const CHECK_TTL_MS = 30 * 60 * 1000;

function readPackageVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    return String(pkg.version || '1.0.0').trim();
  } catch {
    return '1.0.0';
  }
}

function resolveCommitSha() {
  const envSha = String(process.env.APP_BUILD_SHA || '').trim();
  if (envSha) return envSha.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { cwd: ROOT_DIR, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString('utf8')
      .trim()
      .slice(0, 7);
  } catch {
    return '';
  }
}

function parseChangelogMarkdown(mdText) {
  const releases = [];
  let current = null;
  let sectionKey = null;

  for (const rawLine of String(mdText || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    const verMatch = line.match(/^##\s+\[([^\]]+)\]\s*(?:-\s*(\d{4}-\d{2}-\d{2}))?\s*(?:[—–-]\s*(.*))?$/);
    if (verMatch) {
      current = {
        version: verMatch[1].trim(),
        date: (verMatch[2] || '').trim(),
        title: (verMatch[3] || '').trim(),
        added: [],
        changed: [],
        fixed: [],
      };
      releases.push(current);
      sectionKey = null;
      continue;
    }
    if (!current) continue;

    const secMatch = line.match(/^###\s+(Added|Changed|Fixed)/i);
    if (secMatch) {
      sectionKey = secMatch[1].toLowerCase();
      continue;
    }

    if (sectionKey && line.startsWith('- ')) {
      current[sectionKey].push(line.slice(2).trim());
    }
  }
  return releases;
}

function readChangelog() {
  try {
    const text = fs.readFileSync(path.join(ROOT_DIR, 'CHANGELOG.md'), 'utf8');
    return parseChangelogMarkdown(text);
  } catch {
    return [];
  }
}

function getLocalVersionInfo() {
  if (!cachedLocalInfo) {
    cachedLocalInfo = {
      version: readPackageVersion(),
      commit_sha: resolveCommitSha(),
      build_date: String(process.env.APP_BUILD_DATE || '').trim(),
      repo_url: REPO_URL,
      changelog: readChangelog(),
    };
  }
  return cachedLocalInfo;
}

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/, '').split('.').map(n => Number(n) || 0);
  const pb = String(b || '0.0.0').replace(/^v/, '').split('.').map(n => Number(n) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
  }
  return 0;
}

async function checkLatestVersion({ force = false } = {}) {
  const now = Date.now();
  if (!force && cachedUpdateCheck && now - cachedUpdateCheck._fetchedAt < CHECK_TTL_MS) {
    const { _fetchedAt: _ignore, ...pub } = cachedUpdateCheck;
    return pub;
  }

  const local = getLocalVersionInfo();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const [pkgRes, commitRes] = await Promise.all([
      fetch(`https://raw.githubusercontent.com/${REPO_SLUG}/main/package.json`, {
        headers: { 'User-Agent': 'HouseQuest-Version-Checker' },
        signal: controller.signal,
      }),
      fetch(`https://api.github.com/repos/${REPO_SLUG}/commits/main`, {
        headers: { 'User-Agent': 'HouseQuest-Version-Checker', Accept: 'application/vnd.github+json' },
        signal: controller.signal,
      }),
    ]);

    let latestVersion = local.version;
    if (pkgRes.ok) {
      const pkg = await pkgRes.json();
      if (pkg && pkg.version) latestVersion = String(pkg.version).trim();
    }

    let latestSha = '';
    let latestCommitMsg = '';
    let latestCommitDate = '';
    if (commitRes.ok) {
      const cm = await commitRes.json();
      latestSha = String(cm.sha || '').slice(0, 7);
      latestCommitMsg = String(cm.commit?.message || '').split('\n')[0].slice(0, 120);
      latestCommitDate = String(cm.commit?.committer?.date || '');
    }

    const semverCmp = compareSemver(latestVersion, local.version);
    const shaDiff = Boolean(latestSha && local.commit_sha && latestSha !== local.commit_sha);
    const updateAvailable = semverCmp > 0 || (semverCmp === 0 && shaDiff);

    cachedUpdateCheck = {
      _fetchedAt: now,
      checked_at: new Date(now).toISOString(),
      status: updateAvailable ? 'update_available' : 'up_to_date',
      latest_version: latestVersion,
      latest_sha: latestSha,
      latest_commit_msg: latestCommitMsg,
      latest_commit_date: latestCommitDate,
    };
  } catch {
    cachedUpdateCheck = {
      _fetchedAt: now,
      checked_at: new Date(now).toISOString(),
      status: 'offline',
      latest_version: local.version,
      latest_sha: '',
      latest_commit_msg: '',
      latest_commit_date: '',
    };
  } finally {
    clearTimeout(timer);
  }

  const { _fetchedAt: _ignore, ...pub } = cachedUpdateCheck;
  return pub;
}

function getCachedUpdateSummary() {
  if (!cachedUpdateCheck) return null;
  const { _fetchedAt: _ignore, ...pub } = cachedUpdateCheck;
  return pub;
}

module.exports = {
  getLocalVersionInfo,
  checkLatestVersion,
  getCachedUpdateSummary,
  compareSemver,
};
