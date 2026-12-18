# Implementation Plan & Progress: Copilot PR Review

## Core Principles
1. **Small, Sequential Increments**: Build from the ground up in small, provable, test-backed increments developed in sequence. Avoid large upfront designs that can't be validated early.
2. **Eat Our Own Dogfood (Auto-Review ASAP)**: As soon as a minimal reviewer is capable of running, review our subsequent PR increments using this tool on GitHub.

---

## Status: MVP Complete — Post-MVP Polish & Dogfooding

All MVP increments (0–22) are complete. Release `v1.0.1` is published, the
[Gem PR Review Marketplace listing](https://github.com/marketplace/actions/gem-pr-review)
is live, and the Action is listed in Code quality and Continuous integration.

### Post-MVP Priorities

- [x] Establish the `v0.3.3` release baseline: `main`, the release tag, published
  GitHub Release, Marketplace listing, manifest synchronization, tests, and
  verify-on-tag / explicit-publish workflow behavior.
- [x] Define a privacy-safe, evidence-based dogfooding record in
  [`docs/dogfooding-feedback.md`](docs/dogfooding-feedback.md).
- [x] Simplify `README.md` into a concise landing page and move installation,
  GitHub Action, and CLI reference material into focused documentation pages.
- [x] Lead the documentation with the plugin identity: plugin-first README,
  focused plugin reference ([`docs/plugin.md`](docs/plugin.md)), installation
  reorder with cross-links, and a `gem-pr-review` entry in the
  [`xpepper/copilot-plugins`](https://github.com/xpepper/copilot-plugins)
  Copilot plugin marketplace (root-source path `.`, ref-pinned `v0.3.3`,
  install verified).
- [x] Land PR [#51](https://github.com/xpepper/pr-review-gemini/pull/51) (`docs/plugin-first-docs`)
  against `main` after addressing its dogfooding review by this tool itself
  (squash-merged as `d57c701` on 2026-09-14 after two review rounds).
- [x] Apply the residual plugin docs polish from the 2026-09-13 final review:
  `plugin.md` alias-sentence wording and `installation.md` intro shape
  enumeration order (the README marketplace install half and the "full flag
  tables" wording shipped with PR #51 itself).
- [x] Continue the documentation information architecture with focused MCP,
  custom-role, repository-guideline, diagnostics, verification, and release
  reference pages (`docs/mcp-tools.md`, `docs/custom-roles.md`,
  `docs/guidelines.md`, `docs/diagnostics.md`, `docs/verification.md`,
  `docs/release.md`). Landed via PR #53 (squash `690ba55`, 2026-09-14)
  after a dogfood review whose 8 findings were all validated against the
  code and fixed before merge.
- [ ] Dogfood the reviewer on real pull requests and prioritize only reproducible,
  high-confidence polish opportunities.
  - Completed (host-gate hardening via PR #56, 2026-09-14, test-first):
    `expectedHeadSha` is required and enforced on both publish tools at the
    MCP boundary; a caller-supplied verify `headSha` is cross-checked against
    the PR's current head before creating the detached worktree; and the MCP
    diagnostics handler re-sanitizes caller-supplied telemetry objects before
    formatting. Docs updated and pinned by docs-consistency assertions.
  - Completed (CI review degradation, PR #57, test-first): validated against
    workflow runs for PRs #52 through #56. The CLI fallback runner now throws
    instead of returning an empty review; the Action fails the job with a
    titled `::error` annotation when every lens fails (dry-run and publish),
    warns with `::warning` on partial failure, and the step summary and
    `/gem-review` completion reply report the failure. Publish aborts include
    only explicitly sanitized, deduplicated lens causes in the CI log and
    escaped `::error` annotation (verified by hosted run `34890081003`).
    Documented in `docs/github-action.md` and pinned by a docs-consistency
    assertion.
  - Completed (PR #62): provision the hosted runner with pinned Copilot CLI
    `1.0.83`, map repository secret `COPILOT_TOKEN` to
    `COPILOT_GITHUB_TOKEN`, fail fork runs early and closed when the secret is
    unavailable, and execute action code from the immutable PR base commit.
    Hosted run `34894342377` executed all lenses with zero execution errors and
    a genuine zero-finding result.
  - Completed (PR #64 / issue #63, test-first): move Node.js 22 and pinned
    Copilot CLI `1.0.83` bootstrap into the composite Action; add the explicit
    required `copilot_token` input with no ambient credential fallback and mark
    the breaking contract as `v1.0.0`; scrub all GitHub token
    variables from setup/install; and retain immutable trusted-base execution.
    The repository's self-hosting workflow uses a versioned base marker only
    during rollout, so downstream examples no longer duplicate bootstrap.
    Hosted run `34899128103` executed all five lenses with zero execution
    errors; `npm run dogfood:pr 64` findings were individually validated.
    Published as `v1.0.0` after manifest, tag, and release-workflow
    verification.
  - Follow-up PR #70 normalized local composite-Action paths before
    `actions/setup-node` consumes the npm cache dependency path; published as
    patch release `v1.0.1`.
  - Completed (PR #73 / issue #65, test-first): consolidate modern and legacy
    contract validation in the YAML-safe detector. The workflow accepts the
    trusted-base copy only when its checksum matches the immutable `v1.0.1`
    artifact; older bases receive a credential-free sparse checkout of that
    artifact instead. Hosted review and the final incremental re-review passed.
  - Completed (PR #60, test-first): the CLI fallback runner
    honors `COPILOT_CLI_PATH` (resolved like the SDK branch; failure messages
    name only the binary's base name), and `docs/plugin.md` documents the two
    variables independently. Recorded, not actioned: a self-review P2 to
    resolve relative paths against the runner `cwd` (environment paths resolve
    against the process directory, matching the SDK branch) and a P2 on the
    plugin docs wording (the SDK runtime does need both variables).
  - Recorded, not actioned (PR #57 self-review P3): each formatter recomputes
    `lensExecution?.status !== 'failed'`, matching the existing
    documentation-consistency and verification pattern.
  - Fixed in PR #57 (dogfood P1): CLI failure messages no longer echo the
    review prompt; they report the exit code or errno and one stderr line with
    terminal escapes and control characters stripped.
  - Recorded, not actioned (PR #57): the P2 that `evaluateLensExecution`
    trusts unvalidated error entries (errors are produced in-process by the
    dispatcher) and the P2 on non-CSI escape residue (only printable text
    remains once control characters are removed).
  - Completed (PR #87, squash-merged as `b801dac` on 2026-12-08, docs only): the skill
    and `docs/cli.md` say what to do when the `gem_pr_review_*` MCP tools are
    not loaded (from the repository under review, run the installed plugin's
    `scripts/dogfood-pr.mjs <PR> --dry-run --json`; `cache_path` in `~/.copilot/config.json` locates it
    after a direct install) and where the finding explanations are
    (`findings[].commentary`, `.gem-pr-cache/pr_<N>_<short_sha>.json`, or the
    `pr_<N>.json` alias). Both review threads were addressed before merge.
  - Recorded, not actioned (PR #87 self-review P2s): document the
    `owner__name__` cache filename prefix that `--repo` adds; check whether
    `COPILOT_HOME` relocates the plugin directory and `config.json`.
  - Not yet investigated: why the MCP server did not load in the Copilot CLI
    session that prompted PR #87 (`mcp.json` launches `server/index.js` by a
    relative path).
- [x] Add a host-controlled documentation consistency check after the verified
  PR #46 false negative: select `tests/skills.test.mjs` only for documentation
  changes, skip untrusted or PR-modified tests, and block on a selected failure.
- [x] Add a marketplace consistency check (issue #58, branch
  `feat/marketplace-consistency-check`): `scripts/check-marketplace.mjs`
  (`npm run marketplace:check`) verifies the `gem-pr-review` entry in
  `xpepper/copilot-plugins` points at this repo root, pins `source.ref` to
  `v<version>`, and matches either `plugin.json` or the latest published GitHub
  Release; wired into `.github/workflows/release.yml`'s `verify-tag` job.
- [ ] Defer larger capabilities, including SARIF export, until dogfooding evidence
  establishes a user need.

### Future Opportunities (Backlog)
- [ ] Backlog: SARIF 2.1.0 report export for GitHub Code Scanning integration

---

## Completed Increments
- [x] **Increment 23 / CI Pipeline: merge gate + shared release gate**
  - [x] Dual-trigger `.github/workflows/ci.yml` (push main, PRs, workflow_call) running `version:check` + full suite on Node 20/24.
  - [x] Agent Plugins 1.0 bundle conformance and action.yml modern-contract tests.
  - [x] `release.yml` gates publish on `verify-tag` + shared CI at the tag ref.
  - [x] Branch protection on `main`: required checks `checks (20)`/`checks (24)`, admin bypass, no required approvals.
- [x] **Increment 22 / PR #40: Safe Verbose Review Diagnostics & Execution Telemetry**
  - [x] Implemented telemetry collector module in `src/diagnostics.js` (`createDiagnosticsCollector`, `measurePhase`, `startPhase`, `endPhase`, `formatDiagnosticReport`, `formatDiagnosticsJson`).
  - [x] Strict data redaction guarantees: `sanitizeTelemetry`, `redactSensitiveString` eliminating tokens, secrets, raw prompt/diff bodies, and developer machine paths.
  - [x] Integrated telemetry into `runReview` (`src/reviewer.js`) and `runSelfReview` (`src/self-review.js`), attaching diagnostic report on `--verbose`.
  - [x] Added `--verbose` (`-V`) and `--json` flag support to `scripts/dogfood-review.mjs`, `scripts/dogfood-pr.mjs`, `scripts/self-review.mjs`, and `src/cli.js`.
  - [x] Propagated `--verbose` in `/gem-review` comment command dispatcher and GitHub Action (`src/ci.js`, `action.yml`, `scripts/ci-action.mjs`).
  - [x] Added MCP tools `gem_pr_review_diagnostics` and `pr_review_diagnostics` in `server/index.js`.
  - [x] Added 36 unit tests across `tests/diagnostics.test.mjs`, `tests/ci.test.mjs`, `tests/dogfood.test.mjs`, `tests/mcp-server.test.mjs`, `tests/reviewer.test.mjs`, `tests/self-review.test.mjs`, and `tests/skills.test.mjs` (838 total tests passing across 158 suites).
  - [x] Dogfood-reviewed on PR #40 with 0 blocking findings and merged into `main` (commit `921e211`).
- [x] **Increment 21 / PR #39: Auto-Generated PR Architecture Summary & Mermaid Sequence Diagrams**
  - [x] Implemented PR architecture impact analyzer in `src/architecture.js` (`analyzeArchitecture`, `extractComponentsAndInteractions`, `synthesizeWalkthrough`, `formatArchitectureSummary`).
  - [x] Implemented Mermaid diagram generators (`generateMermaidSequenceDiagram`, `generateMermaidComponentDiagram`) with strict syntax and label sanitization (`sanitizeMermaidLabel`, `sanitizeMermaidId`).
  - [x] Integrated into `runReview` (`src/reviewer.js`) for `--full` and `--deep` modes or explicit `--architecture` flag; defined `ARCHITECTURE_LENS`.
  - [x] Integrated into `runSelfReview` (`src/self-review.js`) for local worktree architecture reports.
  - [x] Exposed MCP tools `gem_pr_review_architecture` and `pr_review_architecture` in `server/index.js`.
  - [x] Added `--architecture` / `--arch` and `--no-architecture` flags to `scripts/dogfood-review.mjs`, `scripts/dogfood-pr.mjs`, `scripts/self-review.mjs`, and `src/cli.js`.
  - [x] Added configuration in `src/config.js` (`architecture: { enabled: 'auto', diagrams: ['sequence', 'component'] }`).
  - [x] Added 27 new unit and integration tests across `tests/architecture.test.mjs`, `tests/reviewer.test.mjs`, `tests/config.test.mjs`, `tests/mcp-server.test.mjs`, and `tests/skills.test.mjs` (802 total tests passing across 149 suites).
  - [x] Dogfood reviewed on PR #39 with 0 defects and squash-merged to `main`.
- [x] **Increment 20 / PR #37: PR Review Thread Conversation Replies & Automated Resolution**
  - [x] Implemented review thread discovery and discussion state tracker in `src/prior.js` (`fetchReviewThreads`, `evaluateReviewThread`, `evaluateReviewThreads`).
  - [x] Supported conversational multi-turn replies and discussion states (`unresolved`, `author_replied`, `fix_pending`, `closed`).
  - [x] Implemented automated thread resolution verification against head diff and GraphQL mutation `resolveReviewThread`.
  - [x] Implemented `/gem-review resolve` comment command trigger in `src/ci.js` and `scripts/ci-action.mjs` with reaction lifecycles.
  - [x] Added MCP tools `gem_pr_review_threads` and `pr_review_threads` in `server/index.js` with host-gated diff safety gates.
  - [x] Added unit and integration tests across `tests/prior.test.mjs`, `tests/reviewer.test.mjs`, `tests/ci.test.mjs`, and `tests/mcp-server.test.mjs` (775 tests passing across 141 suites).
  - [x] Verified via dogfood reviewer on PR #37 with 0 findings across 3 review passes and squash-merged to `main`.
- [x] **Increment 19 / PR #33: Repository Review Guidelines & Domain Invariants (`.github/gem-pr-review.md`)**
  - [x] Implemented guidelines discovery in `src/guidelines.js` with priority order (`.github/gem-pr-review.md`, `.github/review-instructions.md`, custom path).
  - [x] Implemented markdown section parser (`parseGuidelines`) routing global rules and lens/role specific sections (`## Security`, `## Performance`, `## Lens: <id>`, `## Role: <id>`).
  - [x] Injected prioritized guidelines block into subagent prompts in `src/reviewer.js` and `src/subagents.js`.
  - [x] Integrated into `runSelfReview` (`src/self-review.js`), CI GitHub Action (`action.yml`, `src/ci.js`, `scripts/ci-action.mjs`), and CLI runners (`--guidelines <path>`).
  - [x] Implemented MCP inspection tools `gem_pr_review_guidelines` and `pr_review_guidelines` in `server/index.js`.
  - [x] Enforced safe 64 KB truncation with warning notice and sanitized repository-relative paths (zero machine path leakage).
  - [x] Hardened remote repository isolation, HTTP GET query parameter in `gh api`, and sensitive file protection.
  - [x] Defined repository review guidelines and project memory in `.github/gem-pr-review.md`.
  - [x] Hardened cache invalidation against concurrent SHA destruction, unified common CLI option parsing (`src/cli.js`), and preserved guidelines authenticity in MCP reviewer.
  - [x] Completed dogfood review on PR #33 with 0 blocking findings and squash-merged to `main`.
- [x] **Increment 18 / Issue #31: Interactive PR Comment Command Dispatcher (/gem-review) (PR #32)**
  - [x] Implemented comment command parser in `src/ci.js` (`parseCommentCommand`) extracting commands (`/gem-review`, `/gem-pr-review`) and flags (`--quick`, `--incremental`, `--role=<id>`, `--verify`, `--help`).
  - [x] Implemented author authorization gating in `src/ci.js` (`isAuthorizedCommenter`) checking `author_association` (`OWNER`, `MEMBER`, `COLLABORATOR`) or repo write permissions.
  - [x] Implemented GitHub reaction lifecycle management (`eyes` 👀 on start, `rocket` 🚀 while running, `+1` 👍 on success, `confused` 😕 on unauthorized/error).
  - [x] Updated `scripts/ci-action.mjs` to support `issue_comment` payloads, extracting PR number, head SHA, and executing target review.
  - [x] Updated `.github/workflows/gem-pr-review.yml` with `issue_comment: types: [created]` trigger, base branch checkout, and concurrency serialization isolated by `github.event_name`.
  - [x] Enforced detached verification boundary: restricted to same-repo only (forks fail closed), canonical profiles only (custom profiles require opt-in), and validation against shell injection.
  - [x] Added `verification_status` step output to `action.yml` and `writeGitHubStepOutputs`.
  - [x] Consolidated PR detection into `resolvePrContext(payload)` helper in `src/ci.js`.
  - [x] Added unit tests in `tests/ci.test.mjs` (608 tests passing across 118 suites).
  - [x] Addressed, replied to, and resolved all 48 inline review threads on PR #32; squash-merged into `main`.
- [x] **Increment 17 / Issue #29: Centralize CLI Entrypoint Infrastructure and Eliminate Sibling Boilerplate Duplication**
  - [x] Implemented centralized CLI helper module (`src/cli.js`):
    - `runIfDirect(importMetaUrl, mainFn)`: Standardized, safe direct execution wrapper handling top-level unhandled rejections, formatted errors, and proper exit codes (`process.exit(1)`).
    - `handleCommonFlags(argv, options)`: Unified `-v`/`--version` (invoking `printVersionBanner()`) and `-h`/`--help` (invoking caller-provided `printUsage()`) dispatch.
    - `isDirectRun(importMetaUrl, argv)`: Robust direct invocation detection replacing duplicate boilerplate, supporting symlinks, relative paths, and extensionless invocations.
    - `formatCliError(err)`: Standardized terminal error presentation.
  - [x] Refactored sibling CLI entrypoints in `scripts/` to consume `src/cli.js`:
    - `scripts/dogfood-pr.mjs`
    - `scripts/dogfood-review.mjs`
    - `scripts/self-review.mjs`
    - `scripts/ci-action.mjs`
    - `scripts/bump-version.mjs`
  - [x] Added zero-friction pre-commit hook installer (`npm run install-hook` or `node scripts/self-review.mjs --install-hook` / `--uninstall-hook`) to configure `.git/hooks/pre-commit` to execute `npm run self-review`.
  - [x] Added unit and integration tests in `tests/cli.test.mjs` and `tests/skills.test.mjs` (541 total passing across 109 suites with 0 failures).
  - [x] Dogfood review verified on GitHub PR #30 and merged to `main` (commit `d92295c`).
  - [x] Comprehensive documentation in `README.md` and `skills/gem-pr-review/SKILL.md`.
- [x] **Increment 16 / Issue #27: Reviewer Sensitivity & Quality Calibration: Benchmark and Improve Specialist Lenses Against Copilot Reviewer**
  - [x] Calibrated lens prompts in `src/reviewer.js` and `skills/gem-pr-review/SKILL.md` using universal language-agnostic dimensions:
    - *Contracts*: Explicit parameterization vs ambient state coupling (`process.argv` vs explicit options).
    - *Performance*: Redundant work & side-effect duplication (repeated subprocess/git log refetches when data can be computed once up-front).
    - *Conventions*: Dead code & phantom logic (unused initializations, unreachable branches, redundant assignments) and DRY duplication across sibling entrypoints.
    - *Correctness*: Precondition & landing surface assumptions (assuming external entities or environment state exist before verification; tracing execution arguments through error escape paths).
    - *Security*: Landing surface authorization gating, injection sinks, path traversal, and secret exposure.
    - *Tests*: Evidence before completion, verifying newly introduced behavior and edge cases with automated tests.
  - [x] Implemented automatic model catalog fallback to `auto` (`fallback_to_auto: true`) with error classifier `isModelUnavailableError` and unified `isRetriableModelError` in `src/subagents.js` and `src/config.js`.
  - [x] Added evaluation benchmark suite (`src/calibration.js`, `tests/calibration.test.mjs`) tracking recall, precision, and sensitivity across universal defect patterns from PR #26 dogfooding.
  - [x] Streamlined dogfood review runner via `scripts/dogfood-pr.mjs` and npm script `npm run dogfood:pr <PR_NUMBER>` with automatic model resolution (`--model auto`).
  - [x] Added 31 new unit and integration tests across 6 suites (445 total tests passing across 98 suites with 0 failures).
  - [x] Executed dogfood review loop against PR #28, resolving all 5 P2 findings (lens/severity matching, distinct finding precision, uniform auto fallback semantics).
  - [x] Updated documentation in `README.md` and `skills/gem-pr-review/SKILL.md`.
- [x] **Increment 15 / Issue #25: Automated Semantic Versioning, Release Management & Manifest Synchronization**
  - [x] Implemented canonical runtime version module (`src/version.js`) dynamically resolving version from `package.json` without hardcoding, with SemVer 2.0 validation (`isValidSemVer`, `parseSemVer`) and manifest sync inspection (`getManifestVersions`, `checkManifestSync`).
  - [x] Wired dynamic version into `server/index.js` MCP `serverInfo.version` and PR review summary headers (`src/reviewer.js`).
  - [x] Added `-v` and `--version` CLI flags across `scripts/dogfood-review.mjs`, `scripts/self-review.mjs`, and `scripts/ci-action.mjs`.
  - [x] Implemented zero-dependency atomic manifest bump utility (`scripts/bump-version.mjs`) synchronizing `package.json`, `plugin.json`, `mcp.json`, and `skills/gem-pr-review/SKILL.md`.
  - [x] Implemented conventional commit analyzer and SemVer calculation (`src/semver.js`): automatic major (breaking changes), minor (`feat:`), and patch (`fix:`, `perf:`, `chore:`) detection since latest git tag with categorized Markdown changelog generation.
  - [x] Added automated GitHub release workflow (`.github/workflows/release.yml`) for git tagging `vX.Y.Z` and publishing GitHub releases.
  - [x] Added `"version:check"`, `"bump"`, and `"release"` npm scripts to `package.json`.
  - [x] Added 43 new unit and integration tests across `tests/version.test.mjs`, `tests/ci.test.mjs`, and `tests/skills.test.mjs` (414 total tests passing across 92 suites with 0 failures).
  - [x] Addressed all PR review comments and findings on PR #26 across both review passes; all 16 review threads verified and resolved.
  - [x] Comprehensive documentation in `README.md` and `skills/gem-pr-review/SKILL.md`.
- [x] **Increment 14: Pluggable Custom Review Roles & Specialist Lenses**
  - [x] Implemented layered configuration support in `src/config.js` for `custom_roles` (and alias `roles`), `replace_standard_roles`, and `enabled_roles` with prototype pollution guards and sanitizers.
  - [x] Exported `getCustomRoles` and `formatDefaultRoleName` helpers with backward-compatible schemas.
  - [x] Updated dynamic lens planning in `src/subagents.js` (`resolveLensPlan`) supporting default mounting alongside standard lenses, replacing standard lenses (`replace_standard_roles: true`), filtering active roles (`enabled_roles`), and standard lens definition override by ID.
  - [x] Enhanced prompt builder in `src/reviewer.js` (`buildReviewerPrompt`) to inject domain-specific checklists and guidelines for custom specialist roles.
  - [x] Subagent parallel dispatcher (`dispatchSubagentsParallel`) executes custom roles concurrently, tags findings with custom role `lensId`, and isolates lens errors.
  - [x] Orchestrator integration in `runReview` and `runSelfReview` passing role options and formatting summary reports with human-readable custom role names.
  - [x] MCP tools extended in `server/index.js` (`gem_pr_review_subagents`, `gem_self_review`, `gem_pr_review_self`) with `roles`, `replaceStandardRoles`, and `customRoles` parameters.
  - [x] CLI flags added to `scripts/dogfood-review.mjs` and `scripts/self-review.mjs`: `--role <id>` and `--replace-standard-roles`.
  - [x] 37 new unit and integration tests across `tests/config.test.mjs`, `tests/subagents.test.mjs`, `tests/reviewer.test.mjs`, `tests/self-review.test.mjs`, `tests/mcp-server.test.mjs`, `tests/dogfood.test.mjs`, and `tests/skills.test.mjs` (371 total tests passing across 83 suites).
  - [x] Addressed all 7 review comments on PR #24 from @copilot-pull-request-reviewer; all review threads verified and resolved.
  - [x] Documented in `README.md` and `skills/gem-pr-review/SKILL.md`.
- [x] **Increment 13 / Issue #22: Reusable GitHub Action & Automated CI Review Workflow (action.yml)**
  - [x] Defined composite GitHub Action manifest (`action.yml`) at repository root with inputs (`github_token`, `pr_number`, `mode`, `fail_on`, `incremental`, `action`, `select`) and outputs (`verdict`, `findings_count`, `blocking_count`, `summary`).
  - [x] Implemented CI event payload resolution (`parseEventPayload`, `resolveCiEnvironment`) in `src/ci.js` (auto-extracting PR number, repository, and commit SHAs from `GITHUB_EVENT_PATH` and auto-selecting `--incremental` on `synchronize` events).
  - [x] Implemented CI quality gate (`evaluateCiQualityGate`) and runner (`scripts/ci-action.mjs`) exiting with code 1 when blocking defects meet or exceed `fail_on` threshold (e.g. `fail_on: P1`).
  - [x] Implemented GitHub Actions multiline step outputs and summary formatting (`writeGitHubStepOutputs`, `formatCiSummary`).
  - [x] Added starter workflow template `.github/workflows/gem-pr-review.yml`.
  - [x] 24 new unit and integration tests across `tests/ci.test.mjs` and `tests/skills.test.mjs` (334 tests passing across 82 suites).
  - [x] Comprehensive documentation in `README.md` and `skills/gem-pr-review/SKILL.md`.
- [x] **Increment 12 / Issue #20: Candidate Finding Recovery from Degraded/Malformed Model Output**
  - [x] Resilient envelope extraction (`extractJsonEnvelope`) handling unclosed or truncated `<<<PR_REVIEW_JSON>>>` markers and markdown code fences.
  - [x] Deterministic JSON repair (`repairJsonString`) resolving trailing commas, missing closing brackets/braces, unescaped literal newlines in commentary, comments, and smart quotes.
  - [x] Balanced-brace candidate scanner (`extractCandidateObjects`) recovering individual finding objects from corrupted arrays, truncated tails, or mixed prose with regex field extraction fallback.
  - [x] Structured contract validation and normalization (`normalizeFindingCandidate`, `isValidFindingCandidate`) for severities (standard P0-nit and descriptive mappings), line numbers, file paths, and confidence scores.
  - [x] Seamless pipeline integration into `parseMarkdownFindings` in `src/publish.js`, `src/subagents.js`, and `src/self-review.js`.
  - [x] 29 new unit and integration tests across `tests/recovery.test.mjs`, `tests/publish.test.mjs`, `tests/subagents.test.mjs`, `tests/self-review.test.mjs`, and `tests/skills.test.mjs` (309 tests passing across 74 suites).
  - [x] Documentation in `README.md` and `skills/gem-pr-review/SKILL.md`.
- [x] **Increment 11 / Issue #18: One-Shot Coding-Task Self-Review (`gem_self_review`)**
  - [x] Local git worktree diff acquisition (`getWorktreeDiff`) across staged changes (`git diff --cached`), unstaged modifications (`git diff`), and untracked files (`git status --porcelain`).
  - [x] Synthetic unified diff generator (`generateSyntheticDiff`) for untracked files with valid headers and line commentability.
  - [x] Local multi-lens self-review engine (`src/self-review.js`, `runSelfReview`) without remote GitHub PR or network mutation dependencies.
  - [x] Fail-closed safety gate (`evaluateSelfReviewVerdict`): returns explicit `passed` vs `failed` status (`PASS` vs `FAIL`), blocking completion on P0 or P1 defects with actionable remediation instructions.
  - [x] MCP tools integration (`gem_self_review` and alias `gem_pr_review_self`) in `server/index.js`.
  - [x] CLI runners: `scripts/self-review.mjs` (and npm script `npm run self-review`) and `--self` flag in `scripts/dogfood-review.mjs`.
  - [x] 31 new unit tests across `tests/self-review.test.mjs`, `tests/mcp-server.test.mjs`, `tests/dogfood.test.mjs`, and `tests/skills.test.mjs` (280 tests passing across 68 suites).
  - [x] Documentation in `README.md` and `skills/gem-pr-review/SKILL.md`.
- [x] **Increment 10 / Issue #16: Automatic Fallback Model Retry on Quota/Capacity Errors (without timeouts)**
  - [x] Fallback tier configuration (`heavy_fallbacks`, `medium_fallbacks`, `light_fallbacks`, `fallbacks`) in `src/config.js` and per-lens fallbacks.
  - [x] Accurate quota & capacity error classification (`isQuotaOrCapacityError`, `isQuotaError`, HTTP 429, resource exhaustion, capacity overload) in `src/subagents.js` without swallowing unrelated bugs.
  - [x] Automatic failover retry in `dispatchSubagentsParallel` and `runReview` to retry failing lenses against configured fallback models without dropping completed sibling lens passes.
  - [x] Zero plugin-imposed timeouts or stuck-reviewer heuristics.
  - [x] 20 new unit tests across `tests/config.test.mjs`, `tests/subagents.test.mjs`, `tests/reviewer.test.mjs`, and `tests/skills.test.mjs` (249 tests passing across 62 suites).
  - [x] Documentation in `README.md` and `skills/gem-pr-review/SKILL.md`.
- [x] **Increment 9: Interactive Finding Selection & Cached Publish-Later (Issue #14)**
  - [x] Interactive console finding table (`formatFindingsTable`, `formatFindingRow`) showing index, severity, confidence, location, and title.
  - [x] Flexible finding selection parser (`parseSelectionInput`) supporting indices (`1, 3`), ranges (`2-4`), exclusions (`-2`, `!3`), and severity filters (`p0, p1`, `min:p2`, `no-nits`).
  - [x] In-session / workspace review caching (`saveReviewCache`, `getReviewCache`, `invalidateReviewCache`, `listReviewCaches`) keyed by PR number and head commit SHA.
  - [x] Head freshness and stale cache rejection/invalidation preventing obsolete comment anchoring.
  - [x] MCP tool `gem_pr_review_publish_cached` to publish without rerunning model inference passes.
  - [x] CLI flags `--publish-cached`, `--all`, `--interactive`, and `--select` in `scripts/dogfood-review.mjs`.
  - [x] 38 new unit tests across 4 test suites (229 tests passing across 61 suites).
- [x] **Increment 8: Large-Diff Transport & File-Backed Paging (> 200 KB)**
  - [x] Threshold detection (`LARGE_DIFF_THRESHOLD_BYTES = 200 * 1024`) in diff acquisition and reviewer pipeline.
  - [x] File-backed diff transport (`createFileBackedDiff`) with secure temporary lifecycle and cleanup.
  - [x] Structured changed-file manifest (`generateDiffManifest`, `formatDiffManifest`) with file statuses, line additions/deletions, and byte sizes.
  - [x] Host-supervised reading tools (`diff_read`, `diff_grep`, `diff_find`) capped at ~640 KB across 16 reads (up to 1 MB maximum) with path traversal defenses.
  - [x] MCP tools integration (`gem_pr_review_diff_read` and enhanced `gem_pr_review_diff`).
  - [x] Agent skill update (`skills/gem-pr-review/SKILL.md`) and documentation in `README.md`.
  - [x] 26 new unit tests across 5 test suites (191 tests passing).
  - [x] Merged via PR #13 after dogfood review.
- [x] **Increment 7b / Issue #11: Per-Lens Model & Reasoning-Effort Overrides**
  - [x] Configuration support in `src/config.js` (`resolveConfig`, `loadConfig`) for `lenses: { [lensId]: { model, reasoningEffort, tier } }`.
  - [x] Resolution precedence in `src/subagents.js`: `lens override -> tier configuration -> plugin defaults`.
  - [x] Prototype pollution defense on untrusted lens keys (`UNSAFE_OBJECT_KEYS`).
  - [x] Documentation fixes in `README.md` (`reasoningEfforts` keys using `light`/`medium`/`heavy` and `lenses` schema).
  - [x] 10 unit tests in `tests/config.test.mjs` and `tests/subagents.test.mjs` (165 tests passing).
  - [x] Merged via PR #12.

---

## Roadmap

### Phase 1: Groundwork & Repository Setup
- [x] Initialize repository with `.gitignore`, `package.json`, `plugin.json`, `README.md`, and `TODO.md`.
- [x] Connect remote and push initial commit to GitHub (`xpepper/pr-review-gemini`).
- [x] Configure test runner (`node:test`) and initial verification suite.

### Phase 2: Configuration & Model Tiers
- [x] Design configuration schema (`~/.copilot/pr-review.json` & `.github/pr-review.json`).
- [x] Implement config loader for model tiers (`light`, `medium`, `heavy`) & reasoning efforts (`low`, `medium`, `high`, `off`).
- [x] Unit test config loading, fallbacks, and validation.

### Phase 3: Diff Acquisition & Hunk Anchoring (MCP Tool)
- [x] Create minimal MCP server structure (`mcp.json` + `server/`).
- [x] Implement `getPrDiff` (fetching via `gh` CLI).
- [x] Implement unified diff hunk parser (extracting valid hunk ranges for inline comments).
- [x] Unit test diff parser against representative multi-file, rename, add, and delete diffs.

### Phase 4: Minimum Viable Reviewer (First Dogfooding Target)
- [x] Create `skills/pr-review/SKILL.md` with core review prompt and basic review lens.
- [x] Implement host-gated review publisher with diff-anchor validation and safety gates (`src/publish.js`).
- [x] End-to-end dry run on a synthetic or test PR to verify the complete dogfood loop.

### Phase 5: Multi-Lens Parallel Subagents via Copilot SDK
- [x] Implement `pr_review_subagents` using `@github/copilot-sdk`.
- [x] Connect tier mapping (`light`, `medium`, `heavy`) and reasoning effort per lens.
- [x] Support review modes (`--quick`, `--balanced`, `--full`, `--deep`).

### Phase 6: Incremental Re-reviews & Advanced Features
- [x] Implement `pr_review_prior` discovery for `--incremental` re-reviews (`src/prior.js`).
- [x] Implement detached-worktree test verification (`pr_review_verify` in `src/verify.js`).
- [x] Gated approval policies (`approveMaxPriorityLevel`).

### Phase 7: Advanced Resiliency, Large Diff Transport & Interaction
- [x] **Increment 8: Large-Diff Transport & File-Backed Paging (> 200 KB)**: File-backed diff transport with bounded changed-file manifest and read tools (`read`, `grep`, `find`) to handle large PRs without context overflow.
- [x] **Increment 9: Interactive Finding Selection & Cached Publish-Later**: Interactive selection UI before posting (`--all` vs picking specific findings) and in-session retention to publish without rerunning inference.
- [x] **Increment 10: Automatic Fallback Model Retry on Quota / Rate-Limit**: Automatic retry with configured fallback tier (e.g. `heavy_fallbacks`) on quota or capacity errors, without plugin-imposed timeouts.
- [x] **Increment 11: One-Shot Coding-Task Self-Review (`gem_self_review`)**: Fail-closed tool for coding agents to inspect uncommitted git worktree changes (staged, tracked, untracked) before concluding a task.
- [x] **Increment 12: Candidate Finding Recovery from Degraded/Malformed Model Output**: Deterministically recover contract-valid candidate findings from partial/malformed model output rather than dropping entire review passes.
