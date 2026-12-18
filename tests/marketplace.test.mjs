import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  MARKETPLACE_REPO,
  PLUGIN_NAME,
  PLUGIN_REPO,
  PLUGIN_ROOT,
  DEFAULT_MANIFEST_URL,
  DEFAULT_LATEST_RELEASE_URL,
  MAX_RESPONSE_BYTES,
  checkMarketplaceConsistency,
  fetchMarketplaceManifest,
  fetchLatestReleaseVersion,
  runMarketplaceCheck,
} from '../scripts/check-marketplace.mjs';

const execFileAsync = promisify(execFile);

function makeManifest(overrides = {}) {
  const entry = {
    name: PLUGIN_NAME,
    version: '1.0.2',
    source: {
      source: 'github',
      repo: PLUGIN_REPO,
      path: PLUGIN_ROOT,
      ref: 'v1.0.2',
    },
    ...overrides,
  };
  if (overrides.source) {
    entry.source = {
      source: 'github',
      repo: PLUGIN_REPO,
      path: PLUGIN_ROOT,
      ref: 'v1.0.2',
      ...overrides.source,
    };
  }
  return {
    name: 'xpepper-copilot-plugins',
    plugins: [
      {
        name: 'other-plugin',
        version: '0.1.0',
        source: {
          source: 'github',
          repo: 'xpepper/other-plugin',
          path: '.',
          ref: 'v0.1.0',
        },
      },
      entry,
    ],
  };
}

function makeTempRepo(pluginJsonContent) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gem-marketplace-'));
  if (pluginJsonContent !== undefined) {
    fs.writeFileSync(path.join(dir, 'plugin.json'), pluginJsonContent, 'utf8');
  }
  return dir;
}

describe('Marketplace consistency check', () => {
  describe('checkMarketplaceConsistency', () => {
    it('passes when the entry matches plugin.json and source.ref matches its version', () => {
      const result = checkMarketplaceConsistency({
        manifest: makeManifest({ version: '1.0.2', source: { ref: 'v1.0.2' } }),
        pluginVersion: '1.0.2',
        latestReleaseVersion: '1.0.2',
      });

      assert.deepEqual(result.problems, []);
    });

    it('passes when the entry matches the latest published release while plugin.json is ahead', () => {
      const result = checkMarketplaceConsistency({
        manifest: makeManifest({ version: '1.0.2', source: { ref: 'v1.0.2' } }),
        pluginVersion: '1.0.3',
        latestReleaseVersion: '1.0.2',
      });

      assert.deepEqual(result.problems, []);
    });

    it('passes when the entry uses valid SemVer prerelease versions', () => {
      const result = checkMarketplaceConsistency({
        manifest: makeManifest({ version: '1.1.0-rc.1', source: { ref: 'v1.1.0-rc.1' } }),
        pluginVersion: '1.1.0-rc.1',
        latestReleaseVersion: '1.0.2',
      });

      assert.deepEqual(result.problems, []);
    });

    it('fails when manifest has no plugins array', () => {
      const result = checkMarketplaceConsistency({
        manifest: {},
        pluginVersion: '1.0.2',
        latestReleaseVersion: '1.0.2',
      });

      assert.equal(result.problems.length, 1);
      assert.match(result.problems[0], /xpepper\/copilot-plugins/);
      assert.match(result.problems[0], /plugins\[\]/);
    });

    it('fails when the gem-pr-review entry is missing', () => {
      const result = checkMarketplaceConsistency({
        manifest: { plugins: [{ name: 'other-plugin' }] },
        pluginVersion: '1.0.2',
        latestReleaseVersion: '1.0.2',
      });

      assert.equal(result.problems.length, 1);
      assert.match(result.problems[0], /no gem-pr-review entry/);
    });

    it('fails when duplicate gem-pr-review entries exist', () => {
      const manifest = makeManifest();
      manifest.plugins.push({
        name: PLUGIN_NAME,
        version: '1.0.2',
        source: { source: 'github', repo: PLUGIN_REPO, path: PLUGIN_ROOT, ref: 'v1.0.2' },
      });

      const result = checkMarketplaceConsistency({
        manifest,
        pluginVersion: '1.0.2',
        latestReleaseVersion: '1.0.2',
      });

      assert.equal(result.problems.length, 1);
      assert.match(result.problems[0], /duplicate/i);
    });

    it('fails when source coordinates do not point at this repository root via github', () => {
      const result = checkMarketplaceConsistency({
        manifest: makeManifest({
          source: {
            source: 'local',
            repo: 'someone/other-repo',
            path: 'plugins/gem-pr-review',
            ref: 'v1.0.2',
          },
        }),
        pluginVersion: '1.0.2',
        latestReleaseVersion: '1.0.2',
      });

      assert.equal(result.problems.length, 3);
      assert.match(result.problems.join('\n'), /github source form/);
      assert.match(result.problems.join('\n'), /xpepper\/pr-review-gemini/);
      assert.match(result.problems.join('\n'), /repo root/);
    });

    it('fails when pluginVersion is missing or invalid SemVer', () => {
      const result = checkMarketplaceConsistency({
        manifest: makeManifest(),
        pluginVersion: 'v1.0.2',
        latestReleaseVersion: '1.0.2',
      });

      assert.ok(result.problems.some((p) => /plugin\.json version/.test(p)));
    });

    it('fails when entry version lags behind both plugin.json and latest published release (issue #58)', () => {
      const result = checkMarketplaceConsistency({
        manifest: makeManifest({ version: '0.3.3', source: { ref: 'v0.3.3' } }),
        pluginVersion: '0.4.1',
        latestReleaseVersion: '0.4.0',
      });

      assert.equal(result.problems.length, 1);
      assert.match(result.problems[0], /0\.3\.3/);
      assert.match(result.problems[0], /0\.4\.1/);
      assert.match(result.problems[0], /v0\.4\.0/);
      assert.match(result.problems[0], /xpepper\/copilot-plugins/);
    });

    it('fails when entry version is invalid SemVer or missing', () => {
      const result = checkMarketplaceConsistency({
        manifest: makeManifest({ version: 'not-semver', source: { ref: 'vnot-semver' } }),
        pluginVersion: '1.0.2',
        latestReleaseVersion: '1.0.2',
      });

      assert.ok(result.problems.some((p) => /not-semver/.test(p)));
    });

    it('fails when entry source.ref disagrees with entry version', () => {
      const result = checkMarketplaceConsistency({
        manifest: makeManifest({ version: '1.0.2', source: { ref: 'v1.0.1' } }),
        pluginVersion: '1.0.2',
        latestReleaseVersion: '1.0.2',
      });

      assert.equal(result.problems.length, 1);
      assert.match(result.problems[0], /source\.ref/);
      assert.match(result.problems[0], /v1\.0\.2/);
      assert.match(result.problems[0], /v1\.0\.1/);
    });

    it('accepts only plugin.json when latestReleaseVersion is null', () => {
      const stale = checkMarketplaceConsistency({
        manifest: makeManifest({ version: '1.0.1', source: { ref: 'v1.0.1' } }),
        pluginVersion: '1.0.2',
        latestReleaseVersion: null,
      });
      assert.equal(stale.problems.length, 1);
      assert.match(stale.problems[0], /no published release/);

      const matched = checkMarketplaceConsistency({
        manifest: makeManifest({ version: '1.0.2', source: { ref: 'v1.0.2' } }),
        pluginVersion: '1.0.2',
        latestReleaseVersion: null,
      });
      assert.deepEqual(matched.problems, []);
    });
  });

  describe('fetchMarketplaceManifest and fetchLatestReleaseVersion', () => {
    it('refuses non-HTTPS URLs without invoking fetch', async () => {
      let called = false;
      const fakeFetch = async () => {
        called = true;
        throw new Error('should not be called');
      };

      await assert.rejects(
        () => fetchMarketplaceManifest({
          url: 'http://api.github.com/repos/xpepper/copilot-plugins/contents/.github/plugin/marketplace.json',
          env: { GH_TOKEN: 'secret-token' },
          fetchFn: fakeFetch,
        }),
        /over HTTPS/
      );
      await assert.rejects(
        () => fetchLatestReleaseVersion({
          url: 'http://api.github.com/repos/xpepper/pr-review-gemini/releases/latest',
          env: { GITHUB_TOKEN: 'secret-token', GITHUB_REPOSITORY: PLUGIN_REPO },
          fetchFn: fakeFetch,
        }),
        /over HTTPS/
      );
      assert.equal(called, false);
    });

    it('sends GH_TOKEN only to api.github.com and never sends GITHUB_TOKEN cross-repo', async () => {
      const seenHeaders = [];
      const fakeFetch = async (url, init) => {
        seenHeaders.push({ url, headers: init.headers });
        return new Response(JSON.stringify(makeManifest()), { status: 200 });
      };

      await fetchMarketplaceManifest({
        url: DEFAULT_MANIFEST_URL,
        env: { GITHUB_TOKEN: 'repo-scoped-token' },
        fetchFn: fakeFetch,
      });
      assert.equal(seenHeaders[0].headers.Authorization, undefined);
      assert.equal(seenHeaders[0].headers.Accept, 'application/vnd.github.raw');

      await fetchMarketplaceManifest({
        url: DEFAULT_MANIFEST_URL,
        env: { GH_TOKEN: 'user-token', GITHUB_TOKEN: 'repo-scoped-token' },
        fetchFn: fakeFetch,
      });
      assert.equal(seenHeaders[1].headers.Authorization, 'Bearer user-token');

      await fetchMarketplaceManifest({
        url: 'https://example.com/marketplace.json',
        env: { GH_TOKEN: 'user-token' },
        fetchFn: fakeFetch,
      });
      assert.equal(seenHeaders[2].headers.Authorization, undefined);
    });

    it('sends GITHUB_TOKEN to releases/latest only for the matching GITHUB_REPOSITORY', async () => {
      const seenHeaders = [];
      const fakeFetch = async (url, init) => {
        seenHeaders.push({ url, headers: init.headers });
        return new Response(JSON.stringify({ tag_name: 'v1.0.2' }), { status: 200 });
      };

      await fetchLatestReleaseVersion({
        url: DEFAULT_LATEST_RELEASE_URL,
        env: { GITHUB_TOKEN: 'repo-token', GITHUB_REPOSITORY: PLUGIN_REPO },
        fetchFn: fakeFetch,
      });
      assert.equal(seenHeaders[0].headers.Authorization, 'Bearer repo-token');
      assert.equal(seenHeaders[0].headers.Accept, 'application/vnd.github+json');

      await fetchLatestReleaseVersion({
        url: 'https://api.github.com/repos/other/repo/releases/latest',
        env: { GITHUB_TOKEN: 'repo-token', GITHUB_REPOSITORY: PLUGIN_REPO },
        fetchFn: fakeFetch,
      });
      assert.equal(seenHeaders[1].headers.Authorization, undefined);

      await fetchLatestReleaseVersion({
        url: `https://evil.example/repos/${PLUGIN_REPO}/releases/latest`,
        env: { GITHUB_TOKEN: 'repo-token', GITHUB_REPOSITORY: PLUGIN_REPO },
        fetchFn: fakeFetch,
      });
      assert.equal(seenHeaders[2].headers.Authorization, undefined);

      await fetchLatestReleaseVersion({
        url: `https://api.github.com:8443/repos/${PLUGIN_REPO}/releases/latest`,
        env: { GITHUB_TOKEN: 'repo-token', GITHUB_REPOSITORY: PLUGIN_REPO },
        fetchFn: fakeFetch,
      });
      assert.equal(seenHeaders[3].headers.Authorization, undefined);
    });

    it('rejects oversized API responses by Content-Length and streamed byte count', async () => {
      await assert.rejects(
        () => fetchMarketplaceManifest({
          url: DEFAULT_MANIFEST_URL,
          env: {},
          fetchFn: async () => new Response('{}', {
            status: 200,
            headers: { 'content-length': String(MAX_RESPONSE_BYTES + 1) },
          }),
        }),
        /exceeds maximum size/
      );

      const oversizedPayload = JSON.stringify({ padding: 'x'.repeat(MAX_RESPONSE_BYTES + 10) });
      await assert.rejects(
        () => fetchLatestReleaseVersion({
          url: DEFAULT_LATEST_RELEASE_URL,
          env: {},
          fetchFn: async () => new Response(oversizedPayload, { status: 200 }),
        }),
        /exceeds maximum size/
      );
    });

    it('throws on non-OK HTTP responses from marketplace manifest fetch', async () => {
      await assert.rejects(
        () => fetchMarketplaceManifest({
          url: DEFAULT_MANIFEST_URL,
          env: {},
          fetchFn: async () => ({ ok: false, status: 403, json: async () => ({}) }),
        }),
        /HTTP 403/
      );
    });

    it('handles releases/latest responses, 404, and malformed tags fail-closed', async () => {
      const ok = await fetchLatestReleaseVersion({
        url: DEFAULT_LATEST_RELEASE_URL,
        env: {},
        fetchFn: async () => new Response(JSON.stringify({ tag_name: 'v1.2.3-beta.1' }), { status: 200 }),
      });
      assert.deepEqual(ok, { version: '1.2.3-beta.1' });

      const missing = await fetchLatestReleaseVersion({
        url: DEFAULT_LATEST_RELEASE_URL,
        env: {},
        fetchFn: async () => new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 }),
      });
      assert.deepEqual(missing, { version: null });

      await assert.rejects(
        () => fetchLatestReleaseVersion({
          url: DEFAULT_LATEST_RELEASE_URL,
          env: {},
          fetchFn: async () => new Response('{}', { status: 500 }),
        }),
        /HTTP 500/
      );

      await assert.rejects(
        () => fetchLatestReleaseVersion({
          url: DEFAULT_LATEST_RELEASE_URL,
          env: {},
          fetchFn: async () => new Response(JSON.stringify({ tag_name: '1.0.2' }), { status: 200 }),
        }),
        /tag_name/
      );

      await assert.rejects(
        () => fetchLatestReleaseVersion({
          url: DEFAULT_LATEST_RELEASE_URL,
          env: {},
          fetchFn: async () => new Response(JSON.stringify({ tag_name: 'vnot-semver' }), { status: 200 }),
        }),
        /tag_name/
      );
    });
  });

  describe('runMarketplaceCheck', () => {
    function makeIo() {
      const logs = [];
      const errors = [];
      return {
        logs,
        errors,
        log: (msg) => logs.push(msg),
        error: (msg) => errors.push(msg),
      };
    }

    it('returns exitCode 0 and reports plugin.json match when aligned', async () => {
      const rootDir = makeTempRepo(JSON.stringify({ name: PLUGIN_NAME, version: '1.0.2' }));
      const io = makeIo();
      try {
        const result = await runMarketplaceCheck({
          rootDir,
          io,
          fetchFn: async (url) => new Response(
            JSON.stringify(url === DEFAULT_MANIFEST_URL ? makeManifest() : { tag_name: 'v1.0.2' }),
            { status: 200 }
          ),
          env: {},
        });
        assert.equal(result.exitCode, 0);
        assert.equal(result.success, true);
        assert.match(io.logs.join('\n'), /PASS.*plugin\.json version \(1\.0\.2\)/);
        assert.equal(io.errors.length, 0);
      } finally {
        fs.rmSync(rootDir, { recursive: true, force: true });
      }
    });

    it('returns exitCode 0 and reports latest published release arm when plugin.json is ahead', async () => {
      const rootDir = makeTempRepo(JSON.stringify({ name: PLUGIN_NAME, version: '1.0.3' }));
      const io = makeIo();
      try {
        const result = await runMarketplaceCheck({
          rootDir,
          io,
          fetchFn: async (url) => new Response(
            JSON.stringify(url === DEFAULT_MANIFEST_URL ? makeManifest() : { tag_name: 'v1.0.2' }),
            { status: 200 }
          ),
          env: {},
        });
        assert.equal(result.exitCode, 0);
        assert.match(io.logs.join('\n'), /latest published release v1\.0\.2/);
        assert.match(io.logs.join('\n'), /1\.0\.3 in flight/);
      } finally {
        fs.rmSync(rootDir, { recursive: true, force: true });
      }
    });

    it('returns exitCode 1 with problems when marketplace entry lags', async () => {
      const rootDir = makeTempRepo(JSON.stringify({ name: PLUGIN_NAME, version: '0.4.1' }));
      const io = makeIo();
      try {
        const result = await runMarketplaceCheck({
          rootDir,
          io,
          fetchFn: async (url) => new Response(
            JSON.stringify(
              url === DEFAULT_MANIFEST_URL
                ? makeManifest({ version: '0.3.3', source: { ref: 'v0.3.3' } })
                : { tag_name: 'v0.4.0' }
            ),
            { status: 200 }
          ),
          env: {},
        });
        assert.equal(result.exitCode, 1);
        assert.equal(result.success, false);
        assert.match(io.errors.join('\n'), new RegExp(MARKETPLACE_REPO.replace('/', '\\/')));
        assert.match(io.errors.join('\n'), /0\.3\.3/);
      } finally {
        fs.rmSync(rootDir, { recursive: true, force: true });
      }
    });

    it('returns exitCode 1 when plugin.json is missing or invalid JSON', async () => {
      const missingDir = makeTempRepo();
      const ioMissing = makeIo();
      try {
        const res = await runMarketplaceCheck({ rootDir: missingDir, io: ioMissing, env: {} });
        assert.equal(res.exitCode, 1);
        assert.match(ioMissing.errors.join('\n'), /plugin\.json/);
      } finally {
        fs.rmSync(missingDir, { recursive: true, force: true });
      }

      const badDir = makeTempRepo('{not valid json');
      const ioBad = makeIo();
      try {
        const res = await runMarketplaceCheck({ rootDir: badDir, io: ioBad, env: {} });
        assert.equal(res.exitCode, 1);
        assert.match(ioBad.errors.join('\n'), /plugin\.json/);
      } finally {
        fs.rmSync(badDir, { recursive: true, force: true });
      }
    });

    it('returns exitCode 1 when a network fetch fails', async () => {
      const rootDir = makeTempRepo(JSON.stringify({ name: PLUGIN_NAME, version: '1.0.2' }));
      const io = makeIo();
      try {
        const res = await runMarketplaceCheck({
          rootDir,
          io,
          env: {},
          fetchFn: async () => {
            throw new Error('network unavailable');
          },
        });
        assert.equal(res.exitCode, 1);
        assert.match(io.errors.join('\n'), /network unavailable/);
      } finally {
        fs.rmSync(rootDir, { recursive: true, force: true });
      }
    });

    it('supports --help flag via CLI', async () => {
      const { stdout } = await execFileAsync('node', ['scripts/check-marketplace.mjs', '--help']);
      assert.match(stdout, /Usage: node scripts\/check-marketplace\.mjs/);
      assert.match(stdout, /GEM_MARKETPLACE_MANIFEST_URL/);
      assert.match(stdout, /GEM_LATEST_RELEASE_URL/);
    });

    it('rejects unknown CLI arguments with exit code 1 and prints usage', async () => {
      await assert.rejects(
        () => execFileAsync('node', ['scripts/check-marketplace.mjs', '--strict']),
        (err) => {
          assert.equal(err.code, 1);
          assert.match(err.stderr, /Unknown argument.*--strict/);
          assert.match(err.stderr, /Usage: node scripts\/check-marketplace\.mjs/);
          return true;
        }
      );
    });
  });
});
