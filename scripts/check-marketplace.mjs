#!/usr/bin/env node
/**
 * scripts/check-marketplace.mjs — Copilot Plugin Marketplace Consistency Gate
 *
 * Verifies that the gem-pr-review entry in xpepper/copilot-plugins exists,
 * points at this repository's root via the GitHub source form, pins source.ref
 * to its own version tag, and matches either plugin.json or the latest
 * published GitHub Release.
 *
 * The either-or acceptance avoids forcing a marketplace bump before a new
 * release tag exists (the R45 pattern from xpepper/pr-review-glm), while
 * failing if a bump is skipped after publishing or if version/ref drift apart.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isValidSemVer } from '../src/version.js';
import { handleCommonFlags, runIfDirect } from '../src/cli.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..');

export const MARKETPLACE_REPO = 'xpepper/copilot-plugins';
export const PLUGIN_NAME = 'gem-pr-review';
export const PLUGIN_REPO = 'xpepper/pr-review-gemini';
export const PLUGIN_ROOT = '.';
export const MANIFEST_PATH = '.github/plugin/marketplace.json';

// Use the Contents API (not raw.githubusercontent.com) to avoid ~5-minute CDN lag.
export const DEFAULT_MANIFEST_URL =
  `https://api.github.com/repos/${MARKETPLACE_REPO}/contents/${MANIFEST_PATH}`;
export const DEFAULT_LATEST_RELEASE_URL =
  `https://api.github.com/repos/${PLUGIN_REPO}/releases/latest`;
export const MAX_RESPONSE_BYTES = 1024 * 1024;

const GITHUB_API_ORIGIN = 'https://api.github.com';
const REQUEST_TIMEOUT_MS = 30_000;
const KNOWN_FLAGS = new Set(['-h', '--help', '-v', '--version']);

export function printUsage(output = console.log) {
  output(`
Usage: node scripts/check-marketplace.mjs [options]

Checks that the ${PLUGIN_NAME} entry in ${MARKETPLACE_REPO} points at
${PLUGIN_REPO} (root path "${PLUGIN_ROOT}"), pins source.ref to v<version>,
and matches either plugin.json or the latest published GitHub Release.

Options:
  -v, --version   Display current canonical version
  -h, --help      Display this help message

Environment:
  GEM_MARKETPLACE_MANIFEST_URL  Override the marketplace manifest API URL (HTTPS only)
  GEM_LATEST_RELEASE_URL        Override the latest release API URL (HTTPS only)
  GH_TOKEN                      Optional token sent only to https://api.github.com
  GITHUB_TOKEN                  Optional same-repo token used only for releases/latest
`);
}

function isTrustedGitHubApiUrl(parsed) {
  return (
    parsed.origin === GITHUB_API_ORIGIN &&
    !parsed.username &&
    !parsed.password
  );
}

function buildGitHubHeaders(url, { accept, token = null }) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') {
    throw new Error(
      `Refusing to fetch ${url}: GitHub API requests must run over HTTPS so tokens are never sent in plaintext.`
    );
  }
  const headers = {
    Accept: accept,
    'User-Agent': `${PLUGIN_NAME}-marketplace-check`,
  };
  if (token && isTrustedGitHubApiUrl(parsed)) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function resolveSameRepoReleaseToken(url, env) {
  const parsed = new URL(url);
  if (!isTrustedGitHubApiUrl(parsed)) {
    return null;
  }
  if (env.GH_TOKEN) {
    return env.GH_TOKEN;
  }
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPOSITORY) {
    return null;
  }
  if (parsed.pathname === `/repos/${env.GITHUB_REPOSITORY}/releases/latest`) {
    return env.GITHUB_TOKEN;
  }
  return null;
}

async function readBoundedJson(response, { maxBytes = MAX_RESPONSE_BYTES, label }) {
  const contentLengthHeader = response.headers?.get?.('content-length');
  if (contentLengthHeader !== null && contentLengthHeader !== undefined && contentLengthHeader !== '') {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      await response.body?.cancel?.().catch(() => {});
      throw new Error(`${label} response exceeds maximum size of ${maxBytes} bytes`);
    }
  }
  if (!response.body?.getReader) {
    throw new Error(`${label} response body is missing or unreadable`);
  }
  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(`${label} response exceeds maximum size of ${maxBytes} bytes`);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks, totalBytes).toString('utf8'));
}

/**
 * Fetches the live marketplace manifest from GitHub Contents API.
 * Never sends GITHUB_TOKEN because Actions' built-in token is repo-scoped
 * and fails with 403 against another repository.
 */
export async function fetchMarketplaceManifest({
  url,
  env = process.env,
  fetchFn = fetch,
} = {}) {
  const targetUrl = url ?? env.GEM_MARKETPLACE_MANIFEST_URL ?? DEFAULT_MANIFEST_URL;
  const headers = buildGitHubHeaders(targetUrl, {
    accept: 'application/vnd.github.raw',
    token: env.GH_TOKEN || null,
  });
  const response = await fetchFn(targetUrl, {
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(
      `marketplace ${MARKETPLACE_REPO} manifest fetch failed: HTTP ${response.status}`
    );
  }
  return readBoundedJson(response, { label: `marketplace ${MARKETPLACE_REPO} manifest` });
}

/**
 * Fetches the latest published non-draft, non-prerelease GitHub Release version.
 * Returns { version: null } when the repository has no published release (HTTP 404).
 */
export async function fetchLatestReleaseVersion({
  url,
  env = process.env,
  fetchFn = fetch,
} = {}) {
  const targetUrl = url ?? env.GEM_LATEST_RELEASE_URL ?? DEFAULT_LATEST_RELEASE_URL;
  const headers = buildGitHubHeaders(targetUrl, {
    accept: 'application/vnd.github+json',
    token: resolveSameRepoReleaseToken(targetUrl, env),
  });
  const response = await fetchFn(targetUrl, {
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (response.status === 404) {
    return { version: null };
  }
  if (!response.ok) {
    throw new Error(
      `${PLUGIN_REPO} latest release fetch failed: HTTP ${response.status}`
    );
  }
  const data = await readBoundedJson(response, { label: `${PLUGIN_REPO} latest release` });
  const tagName = data?.tag_name;
  if (typeof tagName !== 'string' || !tagName.startsWith('v')) {
    throw new Error(
      `${PLUGIN_REPO} latest release tag_name ${JSON.stringify(tagName)} is missing or does not start with "v"`
    );
  }
  const version = tagName.slice(1);
  if (!isValidSemVer(version)) {
    throw new Error(
      `${PLUGIN_REPO} latest release tag_name ${JSON.stringify(tagName)} is not valid SemVer`
    );
  }
  return { version };
}

/**
 * Pure marketplace consistency check.
 *
 * @param {object} params
 * @param {object} params.manifest - Parsed marketplace.json document
 * @param {string} params.pluginVersion - Version read from plugin.json
 * @param {string|null} [params.latestReleaseVersion=null] - Latest published GitHub Release version (without leading "v")
 * @returns {{ problems: string[] }}
 */
export function checkMarketplaceConsistency({
  manifest,
  pluginVersion,
  latestReleaseVersion = null,
}) {
  const problems = [];
  const plugins = Array.isArray(manifest?.plugins) ? manifest.plugins : null;
  if (!plugins) {
    return {
      problems: [`marketplace ${MARKETPLACE_REPO} manifest has no plugins[] array`],
    };
  }

  const matches = plugins.filter((p) => p?.name === PLUGIN_NAME);
  if (matches.length === 0) {
    return {
      problems: [`marketplace ${MARKETPLACE_REPO} has no ${PLUGIN_NAME} entry`],
    };
  }
  if (matches.length > 1) {
    return {
      problems: [
        `marketplace ${MARKETPLACE_REPO} has ${matches.length} duplicate ${PLUGIN_NAME} entries; expected exactly 1`,
      ],
    };
  }

  const entry = matches[0];
  if (entry.source?.source !== 'github') {
    problems.push(
      `marketplace ${MARKETPLACE_REPO} entry ${PLUGIN_NAME} must use the github source form, found ${JSON.stringify(entry.source?.source)}`
    );
  }
  if (entry.source?.repo !== PLUGIN_REPO) {
    problems.push(
      `marketplace ${MARKETPLACE_REPO} entry ${PLUGIN_NAME} must point at ${PLUGIN_REPO}, found ${String(entry.source?.repo)}`
    );
  }
  if (entry.source?.path !== PLUGIN_ROOT) {
    problems.push(
      `marketplace ${MARKETPLACE_REPO} entry ${PLUGIN_NAME} must use the repo root (path ${JSON.stringify(PLUGIN_ROOT)}), found ${JSON.stringify(entry.source?.path)}`
    );
  }

  const accepted = new Set();
  if (!isValidSemVer(pluginVersion)) {
    problems.push(
      `plugin.json version ${JSON.stringify(pluginVersion)} is missing or not valid SemVer`
    );
  } else {
    accepted.add(pluginVersion);
  }

  if (latestReleaseVersion !== null && latestReleaseVersion !== undefined) {
    if (!isValidSemVer(latestReleaseVersion)) {
      problems.push(
        `latest published release version ${JSON.stringify(latestReleaseVersion)} is not valid SemVer`
      );
    } else {
      accepted.add(latestReleaseVersion);
    }
  }

  if (!isValidSemVer(entry.version)) {
    problems.push(
      `marketplace ${MARKETPLACE_REPO} entry ${PLUGIN_NAME} version ${JSON.stringify(entry.version)} is missing or not valid SemVer`
    );
  } else if (accepted.size > 0 && !accepted.has(entry.version)) {
    const releaseNote = latestReleaseVersion
      ? `the latest published release v${latestReleaseVersion}`
      : 'no published release';
    problems.push(
      `marketplace ${MARKETPLACE_REPO} entry ${PLUGIN_NAME} version ${entry.version} matches neither plugin.json ${String(pluginVersion)} nor ${releaseNote} — update both version and source.ref together in ${MARKETPLACE_REPO}`
    );
  }

  if (entry.source?.ref !== `v${String(entry.version)}`) {
    problems.push(
      `marketplace ${MARKETPLACE_REPO} entry ${PLUGIN_NAME} must pin source.ref to v${String(entry.version)} (its own version), found ${JSON.stringify(entry.source?.ref)}`
    );
  }

  return { problems };
}

/**
 * Runs the marketplace consistency check against plugin.json in rootDir.
 */
export async function runMarketplaceCheck({
  rootDir = DEFAULT_ROOT_DIR,
  io = console,
  env = process.env,
  fetchFn = fetch,
  manifestUrl,
  latestReleaseUrl,
} = {}) {
  let plugin;
  try {
    plugin = JSON.parse(fs.readFileSync(path.join(rootDir, 'plugin.json'), 'utf8'));
  } catch (err) {
    const message = `Failed to read plugin.json: ${err.message}`;
    io.error(message);
    return { success: false, exitCode: 1, error: message, problems: [message] };
  }

  let manifest;
  let latestRelease;
  try {
    [manifest, latestRelease] = await Promise.all([
      fetchMarketplaceManifest({ url: manifestUrl, env, fetchFn }),
      fetchLatestReleaseVersion({ url: latestReleaseUrl, env, fetchFn }),
    ]);
  } catch (err) {
    io.error(err.message);
    return { success: false, exitCode: 1, error: err.message, problems: [err.message] };
  }

  const { problems } = checkMarketplaceConsistency({
    manifest,
    pluginVersion: plugin?.version,
    latestReleaseVersion: latestRelease.version,
  });

  if (problems.length > 0) {
    io.error(problems.join('\n'));
    return { success: false, exitCode: 1, problems };
  }

  const arm = latestRelease.version && latestRelease.version !== plugin.version
    ? `latest published release v${latestRelease.version} (plugin.json ${plugin.version} in flight)`
    : `plugin.json version (${plugin.version})`;
  io.log(`PASS ${PLUGIN_NAME} entry present in ${MARKETPLACE_REPO}`);
  io.log(`PASS entry points at ${PLUGIN_REPO} (root path "${PLUGIN_ROOT}")`);
  io.log(`PASS entry version matches ${arm}, source.ref pinned to the matching tag`);
  return { success: true, exitCode: 0, problems: [] };
}

export async function main() {
  const rawArgs = process.argv.slice(2);
  const unknownArgs = rawArgs.filter((arg) => !KNOWN_FLAGS.has(arg));
  if (unknownArgs.length > 0) {
    console.error(`Unknown argument(s): ${unknownArgs.join(' ')}`);
    printUsage(console.error);
    process.exit(1);
  }
  handleCommonFlags(rawArgs, { printUsage });
  const result = await runMarketplaceCheck();
  process.exit(result.exitCode);
}

runIfDirect(import.meta.url, main);
