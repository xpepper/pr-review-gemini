---
name: gem-pr-review
description: Comprehensive parallel AI code review for GitHub pull requests using specialized lenses and host-gated publishing.
license: MIT
compatibility: Node.js >= 20.0.0, GitHub CLI (gh), Agent Plugins 1.0
metadata:
  version: "1.0.2"
allowed-tools: Bash, gh, git, node
---

# Gem PR Review: Parallel Multi-Lens AI Code Review

## Purpose

`gem-pr-review` provides automated, multi-lens code review for GitHub pull requests following the Agent Plugins 1.0 standard.
It distributes review analysis across specialized lenses, captures high-signal findings with confidence ratings, grounds all inline comments in verified diff hunks, and safely submits host-gated GitHub reviews.

---

## When the MCP Tools Are Not Loaded

If no `gem_pr_review_*` tool is available in the session, run the plugin's CLI runner instead of reviewing by hand. From the repository under review:

```bash
node ~/.copilot/installed-plugins/<marketplace>/gem-pr-review/scripts/dogfood-pr.mjs <PR_NUMBER> --dry-run --json
```

That path is for a marketplace installation. For a direct installation (`copilot plugin install xpepper/pr-review-gemini`), or when the path does not exist, take the plugin directory from the `cache_path` field of the `gem-pr-review` entry under `installedPlugins` in `~/.copilot/config.json`. Stay in the repository under review and pass `<cache_path>/scripts/dogfood-pr.mjs` to `node` with the same arguments.

The plain output lists one line per finding (severity, location, title). `--json` adds each explanation in `findings[].commentary`. The findings are also cached in `.gem-pr-cache/pr_<PR_NUMBER>_<short_sha>.json` (the first seven characters of the head SHA; `pr_<PR_NUMBER>.json` holds the latest result), so `--publish-cached` can publish a selection later without rerunning inference.

---

## Review Modes

Reviewers can trigger different modes based on PR complexity and speed requirements:

* **`--balanced` (default)**:
  Runs 5 core lenses in parallel: Correctness & Concurrency, Contracts & Data, Security & Trust, Performance & Resources, Conventions & Maintainability.
* **`--quick`**:
  High-speed triage running 3 critical lenses: Correctness, Security, Conventions. Optimized for fast feedback on straightforward PRs.
* **`--full`**:
  Comprehensive review running 6 lenses: adds Test Quality & Coverage alongside all 5 balanced lenses.
* **`--deep`**:
  Deep-focus mode targeting complex algorithmic or concurrency changes, dedicating maximum reasoning effort to Correctness & Concurrency.
* **`--incremental`**:
  Re-review mode that hunts only the new commit range (`prior_head...current_head`) since the previous review, classifying commit relationships and revalidating previous findings.

---

## Specialist Review Lenses

Each specialist lens inspects the unified diff through an independent, focused perspective calibrated for universal, language-agnostic software engineering risks:

### 1. Correctness & Concurrency (`correctness`)
- **Where the argument breaks down**: Trace execution paths through edge cases, boundary conditions, and failure/exception escapes rather than trusting the happy path. Verify whether unhandled exceptions, promise rejections, or errors escape into unhandled execution contexts.
- **Precondition & Landing Surface Invariants**: Inspect assumptions about external state, file paths, git refs, environment variables, or resources before code executes. Verify whether activation triggers (CI workflows, dispatch inputs, flags, schedulers) assume pre-existing environment state without verification.
- **Concurrency & Async Lifecycle**: Uncoordinated concurrent mutations, race conditions, missing awaits, unhandled promise rejections, thread/process lifecycle leaks, deadlocks, or state corruption.
- **Calculation & Logic**: Faulty calculations, incorrect boolean conditions, off-by-one errors, and unhandled null/undefined values.

### 2. Contracts & Data (`contracts`)
- **Explicit Parameterization vs. Ambient State Coupling**: Flag reusable library functions, modules, or components that read implicit global, ambient process (e.g. `process.argv`, `process.cwd()`, `process.env`), or environment state instead of receiving explicit parameters via configuration, options, or dependency injection.
- **Interface Stability & Compatibility**: Breaking API or signature changes, schema drift, missing field defaults, or invalid assumptions about external payloads.
- **Data Exposure**: Surfacing existing internal data to a new external audience or output (logs, error payloads, responses) is an exposure, not a refactor. Verify invariant boundaries across component interfaces.

### 3. Security & Trust Boundaries (`security`)
- **Trust Boundary Crossings**: Injection sinks (SQL, shell, command execution, template injection, XSS), path traversal (user input resolving to filesystem or storage keys), and unsafe deserialization.
- **Landing Surface Authorization**: Verify that new or modified endpoints, actions, or workflows enforce proper access controls and cannot be invoked unauthenticated or with unintended elevated privileges.
- **Secret Exposure**: Hardcoded tokens, API keys, credentials, private keys, or sensitive internal data leaking into logs, responses, or error payloads.

### 4. Performance & Resources (`performance`)
- **Redundant Work & Side-Effect Duplication**: Duplicate or repeated subprocess invocations, file I/O operations, database queries (N+1), or network refetches when the result is already computed or can be computed once up-front.
- **Algorithmic Complexity Traps**: $O(N^2)$ loops over unbounded inputs, unindexed lookups, redundant re-traversals, and unnecessary large object allocations inside hot code paths.
- **Resource Lifecycles & Leaks**: Unclosed streams or handles, unreleased locks, persistent event listener accumulation, and memory retention.

### 5. Conventions & Maintainability (`conventions`)
- **Dead Code & Phantom Logic**: Dead variable initializations, unreachable branches, shadowed variables, and redundant conditional assignments that are immediately overwritten or never take effect.
- **Duplication & Single Source of Truth**: Copy-pasting boilerplate logic (e.g. flag parsing, banner printing, error formatting) across multiple sibling entrypoints or CLI commands rather than centralizing in a shared abstraction (DRY).
- **Architectural Cohesion**: Clean separation of concerns, clear abstraction boundaries, and domain-appropriate naming clarity.

### 6. Test Quality & Verification (`tests`)
- **Evidence Before Completion**: Verify whether newly introduced behaviors, failure paths, and edge cases are backed by passing automated tests.
- **Test Integrity**: Flaky assertions, non-deterministic timing, unrealistic mocking boundaries, or tests asserting implementation details instead of observable behavior.

---

## Pluggable Custom Review Roles & Specialist Lenses

In addition to standard built-in lenses, teams and users can plug in domain-specific custom review roles via `.github/gem-pr-review.json` (or `~/.copilot/gem-pr-review.json`) under `custom_roles` (or `roles`).

### 1. Custom Role Definition Schema
Each role in `custom_roles` can specify:
- `name`: Human-readable display name (defaults to title-cased ID, e.g. `accessibility` -> `Accessibility`).
- `prompt` (or `instructions`): Domain-specific checklist and evaluation instructions provided to the specialist subagent.
- `model`: Model override for this specialist role (e.g. `"gpt-4o"`, `"claude-3.7-sonnet"`).
- `reasoningEffort`: Model reasoning effort level (`off`, `low`, `medium`, `high`).
- `tier`: Fallback tier (`light`, `medium`, `heavy`).
- `fallbacks`: Chain of backup models attempted if primary model hits quota or rate limits.

```json
{
  "custom_roles": {
    "accessibility": {
      "name": "Accessibility & WCAG",
      "prompt": "Evaluate WCAG 2.1 AA compliance, ARIA attributes, semantic HTML tags, keyboard navigation traps, focus states, and screen reader announcements.",
      "model": "gpt-4o",
      "reasoningEffort": "medium"
    },
    "database_migrations": {
      "name": "Database & Migrations",
      "prompt": "Verify zero-downtime migrations, column additions with defaults, lock times, missing foreign key indexes, and backward-compatible data transforms.",
      "tier": "heavy",
      "reasoningEffort": "high"
    }
  }
}
```

### 2. Flexible Role Composition
By default, custom roles run **alongside** the standard specialist lenses for the active mode (`balanced`, `quick`, `full`, `deep`).

- **Replace Standard Roles**: Set `"replace_standard_roles": true` in configuration or pass CLI `--replace-standard-roles` to execute *only* the custom or explicitly selected roles and skip all standard lenses.
- **Filter Active Roles**: Specify `"enabled_roles": ["accessibility", "security"]` in configuration or pass CLI `--role accessibility --role security` to run only the targeted subset of standard and custom roles.
- **Standard Lens Override**: Defining a custom role with a standard lens ID (e.g. `"security"`) overrides that standard lens's prompt and configuration while preserving its placement in the active mode.

### 3. CLI Flags & MCP Integration
- **CLI Options (`scripts/dogfood-review.mjs` & `scripts/self-review.mjs`)**:
  - `--role <id>`: Execute specific standard lens or custom role ID (repeatable or comma-separated: `--role=a11y,perf` or `--role a11y --role perf`).
  - `--replace-standard-roles`: Skip standard mode lenses and execute only the selected custom roles.
- **MCP Tool Parameters (`gem_pr_review_subagents`, `gem_self_review`, `gem_pr_review_self`)**:
  - `roles`: `string[]` — Optional list of review role IDs to execute.
  - `replaceStandardRoles`: `boolean` — Whether to skip standard lenses and only execute custom roles.
  - `customRoles`: `object` — Optional dictionary of runtime custom role definitions `{ [roleId]: { name, prompt, model, reasoningEffort } }`.

---

## Repository Review Guidelines & Domain Invariants (.github/gem-pr-review.md)

Repositories can define codebase-specific review guidelines, architecture invariants, conventions, and review checklists that subagents automatically discover and ingest during reviews.

### 1. File Discovery & Resolution
Guidelines are discovered and loaded with the following precedence:
1. **Explicit Custom Override**: Specified via CLI (`--guidelines <path>`), CI action input (`guidelines_path`), or configuration (`guidelines.path` in `.github/gem-pr-review.json`), evaluated directly as an override.
2. **Default Convention**: `.github/gem-pr-review.md` (recommended convention, checked when no custom override is configured).
3. **Fallback Convention**: `.github/review-instructions.md` (standard fallback, checked when default convention is not present).

If no guidelines file exists or `guidelines.enabled: false`, reviews proceed seamlessly using default lens instructions.

### 2. Guideline Structure & Specialist Section Routing
Guidelines are parsed into global rules and per-lens/role specific sections:
- **Global Invariants**: Content preceding the first section header or sections named `## Global Invariants`, `## General`, `## Project Rules`, or `## Architectural Rules` are injected into **all** specialist subagents.
- **Specialist Lens & Role Sections**: Sections matching standard lenses (e.g. `## Security`, `## Performance`, `## Correctness`, `## Contracts`, `## Conventions`, `## Tests`) or explicit role markers (`## Lens: Security`, `## Role: db`) are routed exclusively to the corresponding specialist subagent prompt.

```markdown
# Repository Review Guidelines

## Global Invariants
- All state changes must be accompanied by automated unit or integration tests.
- Never log, expose, or return raw authentication tokens, secret keys, or passwords.
- Public functions and exported API contracts must remain strictly backwards-compatible.

## Security
- Validate origin and sanitize payload data on all external webhook endpoints.
- Ensure all database queries use parameterized prepared statements.

## Performance
- Avoid N+1 query loops by batching lookups or using joins.
- Stream large responses rather than buffering full payloads into memory.
```

### 3. Prompt Injection & Prioritization
When loaded, repository guidelines are injected into each subagent's prompt directly following the specialist lens instructions under:
```markdown
## Repository Review Guidelines & Invariants:
[Guidelines text]
```
Subagents evaluate diff hunks with respect to both general engineering standards and the repository's explicit invariants.

### 4. Safety Bounds & Zero Machine Path Leakage
- **Bounded Reading**: Ingestion is bounded to 64 KB (`guidelines.max_bytes`) by default. Files exceeding the bound are safely truncated with an explanatory warning note.
- **Path Sanitization**: All reported paths in review summaries, logs, and outputs are strictly relative to the repository root, ensuring no local machine paths (e.g. absolute filesystem paths) are ever exposed.

### 5. CLI Flags, Action Inputs & MCP Tools
- **CLI Flags**: `--guidelines <path>` in `scripts/dogfood-review.mjs` and `scripts/self-review.mjs`.
- **GitHub Action Input**: `guidelines_path` in `action.yml`.
- **MCP Tool**: `gem_pr_review_guidelines` (alias: `pr_review_guidelines`) inspects and parses the active repository guidelines without executing a full review.

---

## Structured Findings Contract

Reviewers must format findings using structured representations so they can be parsed deterministically:

### Finding Fields
- **Severity**:
  - `[P0]`: Critical blocker (security vulnerability, crash, data corruption).
  - `[P1]`: Major bug (functional defect, regression, broken contract).
  - `[P2]`: Medium concern (edge-case flaw, performance degradation).
  - `[P3]`: Minor improvement (code quality, maintainability suggestion).
  - `[nit]`: Trivial cosmetic or stylistic note.
- **Location**: Exact file path and line number (`path/to/file.js:42`), matching the diff.
- **Side**: `RIGHT` (new / added / modified code) or `LEFT` (removed code). Defaults to `RIGHT`.
- **Confidence**: Numerical score from `0.0` to `1.0`. Only findings with confidence $\ge 0.7$ should be reported.
- **Title & Explanation**: Concise summary line followed by technical explanation and suggested concrete remediation.

### Supported Output Formats

#### 1. Markdown Heading Format
```markdown
### [P1] Missing null check on user profile
- **File**: `src/auth.js:45`
- **Side**: RIGHT
- **Confidence**: 0.95

When `user.profile` is undefined for guest accounts, accessing `user.profile.id` throws a TypeError.

```javascript
// Suggested fix:
const profileId = user.profile?.id ?? null;
```
```

#### 2. Bullet List Format
```markdown
- **[P0]** `src/api.js:88` (confidence: 0.9): Unsanitized user query passed directly to SQL statement.
- **[P2]** `src/cache.js:12` (confidence: 0.8): Cache key collision possible when delimiter is present in input.
```

#### 3. Delimited JSON Envelope
```text
<<<PR_REVIEW_JSON>>>
[
  {
    "title": "Missing null check on user profile",
    "severity": "P1",
    "file": "src/auth.js",
    "line": 45,
    "side": "RIGHT",
    "confidence": 0.95,
    "body": "When user.profile is undefined, accessing user.profile.id throws a TypeError."
  }
]
<<<END_PR_REVIEW_JSON>>>
```

---

## Incremental Re-reviews & Finding Revalidation (`--incremental`)

When re-evaluating pull requests that have received prior reviews, the `--incremental` workflow ensures that work is not repeated unnecessarily:

1. **Prior Review Discovery**:
   Fetches previous reviews and inline comments submitted for the PR via GitHub API, extracting prior findings and the evaluated commit SHA.
2. **Commit Relationship Classification**:
   - `same_head`: The PR head commit has not changed since the last review. Avoids redundant re-reviews.
   - `incremental`: The PR head directly extends the prior reviewed commit. Re-review inspects only the delta (`prior_head...current_head`).
   - `diverged`: The branch diverged or was rebased. Gracefully falls back to a full review of `base...head`.
   - `none`: No prior reviews were found. Proceeds with a standard full review.
3. **Prior Finding Revalidation**:
   Matches previous findings against the incremental diff:
   - **`resolved`**: The file and line range were modified in the incremental commits, addressing the issue.
   - **`still open`**: The flagged code remains untouched in the new commits and still requires attention.
   - **`obsolete`**: The flagged file was deleted or the surrounding block was refactored out.
4. **Focused Specialist Inspection**:
   Specialist lenses evaluate only the newly added/modified code in the incremental range, merging still-open prior findings with new findings for comprehensive coverage.

---

## Host-Gated Publishing & Safety Controls

The host execution environment validates all model outputs before submitting to GitHub:

1. **Diff Anchor Validation**:
   Every finding's `file`, `line`, and `side` are matched against actual unified diff hunks (`@@ -old,+new @@`). Only commentable lines receive inline GitHub comments.
2. **Safe Demotion**:
   Findings referencing lines outside diff hunks, deleted files on `RIGHT`, or untracked paths are demoted to an "Additional Findings" section in the overall review summary. No findings are dropped.
3. **Inline Comment Capping**:
   At most 50 inline comments are submitted per review to avoid GitHub API rate limits and review fatigue. Excess findings are demoted by priority (`P0` > `P1` > `P2` > `P3` > `nit`).
4. **Stale Head Protection**:
   Verifies that the PR head SHA on GitHub matches the evaluated commit SHA before posting.
5. **Review Event Safety**:
   - `REQUEST_CHANGES` is strictly forbidden and automatically forced to `COMMENT`.
   - `APPROVE` is only permissible if explicitly configured via `approveMaxPriorityLevel` and never on the author's own pull request.

---

## Safe Review Publishing Execution Workflow

To avoid shell escape errors, rate-limiting, and broken markdown formatting (e.g. literal `\n\n` on GitHub):

### 1. Primary Method: MCP Tool or CLI Runner (Recommended)
- **Via MCP Server Tool**:
  If the `gem_pr_review_publish` (or `pr_review_publish`) tool is available, invoke it directly with structured JSON.
  `expectedHeadSha` is required: pass the current PR head SHA (from the diff fetch step) so the host rejects stale reviews:
  ```json
  {
    "prNumber": 123,
    "findings": [...],
    "expectedHeadSha": "abcdef1234567890",
    "reviewBody": "### 🟡 Changes recommended\n\nSummary text..."
  }
  ```
- **Via CLI Runner**:
  ```bash
  node scripts/dogfood-review.mjs <PR_NUMBER> --publish
  ```

### 2. Manual `gh api` Submission Rules (Formatting Safety)
If posting manually via `gh api` in bash/zsh:
- **CRITICAL**: Never pass multiline review markdown using single-quoted `-f body='...\n\n...'` or `-f 'comments[][body]=...'`. Single quotes in shells do NOT expand `\n`, which posts literal `\n\n` characters on GitHub.
- **ALWAYS** pipe the JSON payload via stdin using `--input -`:
  ```bash
  gh api --method POST repos/:owner/:repo/pulls/<PR_NUMBER>/reviews --input - <<'EOF'
  {
    "commit_id": "<HEAD_SHA>",
    "event": "COMMENT",
    "body": "### 🟡 Changes recommended\n\nExplanation of issues...",
    "comments": [
      {
        "path": "path/to/file.ext",
        "line": 42,
        "side": "RIGHT",
        "body": "**[P1] Finding Title** (confidence: 0.95)\n\nDetailed finding explanation."
      }
    ]
  }
  EOF
  ```

---

## Large-Diff Transport & Host-Supervised Reading (> 200 KB)

Pull requests with extensive changes can exceed LLM context windows or degrade review precision if completely inlined into prompts.
`gem-pr-review` includes an automated file-backed transport for diffs exceeding **200 KB** (`200 * 1024` bytes):

1. **Threshold Detection**:
   - Diffs $\le$ **200 KB** maintain direct backward compatibility via standard in-memory prompt inlining.
   - Diffs $>$ **200 KB** automatically activate file-backed paging transport.

2. **File-Backed Transport & Changed-File Manifest**:
   - The unified diff is persisted to temporary file storage during review execution and cleaned up immediately upon completion.
   - Reviewer prompts receive a structured changed-file manifest table detailing file status (`modified`, `added`, `deleted`, `renamed`, `binary`), additions, deletions, hunk counts, and byte sizes.

3. **Host-Supervised Inspection Tools**:
   Specialist review passes are equipped with host-supervised tools to inspect critical diff sections on demand:
   - **`diff_read`** (or `read`): Slices unified diff sections by file path, character offset, limit, or line range.
   - **`diff_grep`** (or `grep`): Searches diff content for literal or regex patterns with line numbers and file context.
   - **`diff_find`** (or `find`): Filters files in the changed manifest by filename pattern or status without consuming read operations.

4. **Access Budget Safeguards**:
   To prevent context saturation and runaway tool recursion, host-supervised reading is strictly capped:
   - Maximum **16 reads** per review pass.
   - Access budget capped at **~640 KB** across operations (with a hard ceiling of 1 MB maximum).
   - Attempts exceeding the budget or accessing paths outside the diff (e.g. path traversal) are rejected safely.

---

## Interactive Finding Selection & Cached Publish-Later

`gem-pr-review` provides reviewer controls to triage findings interactively and publish cached findings later without rerunning expensive model subagents:

### 1. Interactive Finding Selection
- **Interactive Triage Prompt**:
  When publishing reviews interactively, reviewers are presented with a clean findings table displaying:
  - Finding index (`[1]`, `[2]`, ...)
  - Severity (`[P0]`, `[P1]`, `[P2]`, `[P3]`, `[nit]`)
  - Confidence rating (e.g. `95%`)
  - Diff location (`file:line (side)`)
  - Concise title
- **Flexible Selection Syntax**:
  - `all` or `*`: Select all findings.
  - `none`: Deselect all findings.
  - Comma-separated indices: `1, 3, 5`
  - Ranges: `1-3`
  - Exclusions: `all, -2` or `1-4, !2`
  - Severity filters: `p0, p1`, `min:p2` / `>=p2`
  - Stylistic filters: `no-nits`
  - `q` or `cancel`: Abort review publishing cleanly without changes.
- **Direct CLI Overrides**:
  - `--all`: Publish all findings immediately without prompting.
  - `--interactive`: Explicitly force interactive finding selection prompt.
  - `--select="<spec>"`: Batch-select findings matching specification (e.g. `--select="p0,p1"`).

### 2. In-Session Caching & Publish-Later (`--publish-cached`)
- Every review pass automatically caches evaluated findings keyed by PR number and head commit SHA (defaults to `.gem-pr-cache/` in project root).
- Reviewers can inspect findings locally during a dry-run and publish them later without rerunning subagent model inference:
  ```bash
  # Step 1: Run analysis and inspect findings
  node scripts/dogfood-review.mjs 123 --dry-run

  # Step 2: Publish cached findings later
  node scripts/dogfood-review.mjs 123 --publish-cached
  ```
- **MCP Tool `gem_pr_review_publish_cached`**:
  Agents can publish cached findings programmatically using the MCP server tool:
  ```json
  {
    "prNumber": 123,
    "expectedHeadSha": "abcdef1234567890",
    "selectedIndices": [0, 2]
  }
  ```

### 3. Head Freshness & Stale Check Invalidation
- Cached findings are strictly verified against the current PR head SHA on GitHub before publication.
- If the PR head commit has moved (new commits pushed), cached findings are flagged as stale and rejected/invalidated to prevent anchoring comments to obsolete code.

### 4. Preservation of Host-Gated Safety Guarantees
- All selected or cached findings remain subject to host-enforced diff hunk validation (`isLineCommentable`).
- Unanchored findings are safely demoted to the review summary body; comments remain strictly capped at 50; and author safety checks are enforced.

---

## Automatic Fallback Model Retry & Model Catalog Resilience (Zero Timeouts)

`gem-pr-review` provides automated failover resilience against API rate limits, model capacity constraints, and local host model catalog unavailability:

### 1. Quota & Capacity Error Classification
When executing review passes across specialist subagents, errors are classified in real time:
- **HTTP 429 & Rate Limits**: Status 429, `RATE_LIMIT_EXCEEDED`, TPM/RPM limits.
- **Capacity & Quota Exhaustion**: `RESOURCE_EXHAUSTED`, `INSUFFICIENT_QUOTA`, server capacity limits, model overload errors.
- **Fail-Fast on Bugs**: Unrelated errors (syntax errors, type errors, invalid credentials) fail immediately without retrying to preserve debugging clarity.

### 2. Model Catalog & Auto Fallback Resilience
- **Model Unavailability Detection (`isModelUnavailableError`)**: Detects when configured models are not available, unsupported, unentitled, or not found in the local environment catalog (e.g. `claude-3.5-haiku` or `gpt-4o` unavailable in the user's host Copilot subscription).
- **Automatic Fallback to `auto`**: When configured primary and fallback models fail due to model unavailability (or quota exhaustion when enabled), the orchestrator automatically retries with model `'auto'`.
- **Configurable `fallback_to_auto`**: Controlled via configuration (`fallback_to_auto: true`, default `true`).
- **Zero Loss of Sibling Passes**: Completed passes by sibling subagents running in parallel are fully preserved and never dropped or re-evaluated.

### 3. Zero Timeouts
- Review subagents execute without artificial plugin-imposed execution deadlines, timers, or stuck-reviewer heuristics.

---

## One-Shot Coding-Task Self-Review (`gem_self_review`)

`gem-pr-review` provides a fail-closed self-review tool for coding agents to inspect local uncommitted working tree changes before finalizing tasks or creating commits, ensuring defects are caught and corrected early without requiring a published GitHub pull request.

### 1. Local Git Worktree Diff Acquisition
- Inspects uncommitted changes across the local repository without remote PR or GitHub API dependencies:
  - **Staged changes**: `git diff --cached`
  - **Unstaged changes**: `git diff`
  - **Untracked files**: Automatically discovered via `git status --porcelain` and converted into synthetic unified diffs with valid hunk headers.
  - **Combined scope**: `git diff HEAD` combined with untracked synthetic diffs (default `scope: "all"`).
- Handles clean working trees gracefully: returns immediate `status: "passed"` with zero defects when no uncommitted changes exist.

### 2. Local Multi-Lens Analysis
- Dispatches specialist review lenses (e.g. Correctness, Contracts, Security, Performance, Conventions) locally using Copilot SDK or configured model tiers.
- Supports all standard modes: `--quick` (3 lenses), `--balanced` (5 lenses), `--full` (6 lenses), and `--deep` (focused correctness).
- Reuses existing prompt builders, structured Markdown findings envelopes, and deduplication logic without network mutations.

### 3. Fail-Closed Safety Gate
- Returns an explicit status and verdict:
  - `status: "passed"` (`verdict: "PASS"`) when zero blocking issues are found.
  - `status: "failed"` (`verdict: "FAIL"`) when blocking issues (`P0` or `P1`) are detected.
- **Configurable Threshold (`failOn`)**: Defaults to `P1`, blocking on any `P0` or `P1` defect. Can be configured to `P0`, `P2`, etc.
- **Actionable Remediation**: Formats concrete remediation steps for each blocking defect so coding agents can immediately self-correct before committing.

### 4. MCP Tool Reference (`gem_self_review`)
Agents can invoke self-review via MCP:
- **Tool**: `gem_self_review` (or alias `gem_pr_review_self`)
- **Arguments**:
  - `scope` *(string)*: `"all"` (default), `"staged"`, `"unstaged"`, or `"head"`.
  - `mode` *(string)*: `"balanced"` (default), `"quick"`, `"full"`, or `"deep"`.
  - `includeUntracked` *(boolean)*: Include new untracked files (default: `true`).
  - `failOn` *(string)*: Severity threshold to trigger failure (`"P0"`, `"P1"`, `"P2"`, default: `"P1"`).
  - `diffText` *(string, optional)*: Direct unified diff text override.
  - `customInstructions` *(string, optional)*: Additional review guidance.

### 5. CLI Execution
- **Dedicated Self-Review Runner**:
  ```bash
  # Review all uncommitted changes
  npm run self-review

  # Fast triage on staged changes only
  node scripts/self-review.mjs --staged --quick

  # Machine-readable JSON output
  node scripts/self-review.mjs --json
  ```
- **Dogfood Review Runner Integration**:
  ```bash
  node scripts/dogfood-review.mjs --self --quick
  ```
- **Exit Code**: Returns `0` on `status: "passed"` and `1` on `status: "failed"`, suitable for pre-commit git hooks and agent loop guardrails.

---

## Candidate Finding Recovery from Degraded/Malformed Model Output

Specialist subagent review passes and local self-review passes format findings inside `<<<PR_REVIEW_JSON>>>...<<<END_PR_REVIEW_JSON>>>` envelopes. Under token limits, generation cutoffs, or minor LLM syntax anomalies, models may produce malformed, unclosed, or truncated outputs. `gem-pr-review` features a resilient candidate finding recovery pipeline (`recoverFindingsFromText`, `repairJsonString`, `extractCandidateObjects`, `extractJsonEnvelope`) to ensure high-signal findings are never dropped:

### 1. Resilient Envelope Extraction (`extractJsonEnvelope`)
- Recovers finding blocks even when the closing delimiter (`<<<END_PR_REVIEW_JSON>>>`) is truncated or missing due to token generation limits.
- Strips surrounding or interior markdown code fences (````json ... ````) seamlessly.
- Falls back to scanning raw JSON arrays or objects directly when delimiter tags are omitted.

### 2. Deterministic JSON Repair (`repairJsonString`)
- **Trailing Comma Cleanup**: Strips illegal trailing commas before closing `}` and `]`.
- **Unescaped Character Handling**: Automatically escapes literal newlines and control characters inside JSON string values (`body`, `commentary`).
- **Quote Normalization**: Converts smart or curly quotes to standard JSON double quotes.
- **Unclosed Bracket / Brace Balancing**: Automatically closes unclosed arrays and objects at the end of truncated responses.
- **Truncated Tail Pruning**: If an LLM stream terminates midway through an incomplete trailing object, prunes back to the last valid comma, preserving all preceding valid findings.

### 3. Individual Candidate Scanner (`extractCandidateObjects`)
- When whole-envelope JSON parsing fails even after repair, scans the response text for balanced `{ ... }` candidate object blocks.
- Recovers individual finding candidate objects even if interspersed with free-form markdown commentary or unclosed delimiters.
- Extracts partial fields (title, severity, file, line, body) via regex fallback when the final object was cut off midway.

### 4. Structured Contract Normalization (`normalizeFindingCandidate`)
- Validates each candidate against the structured findings contract:
  - Normalizes severities: supports standard `P0`–`nit` as well as descriptive labels (`critical`/`blocker` -> `P0`, `high`/`major` -> `P1`, `medium`/`warning` -> `P2`, `low`/`minor` -> `P3`, `cosmetic`/`trivial` -> `nit`).
  - Clamps confidence scores between `0.0` and `1.0`.
  - Normalizes line numbers to positive integers.
  - Cleans git diff path prefixes (`a/`, `b/`).
- Filters out non-finding metadata objects (e.g. tool configs, random JSON) so only valid defect findings enter the review pipeline.

### 5. Seamless Pipeline Integration
- Integrated directly into `parseMarkdownFindings`:
  - Remote PR reviews (`runReview`, `publishReview`, `dogfood-review.mjs`)
  - Cached reviews (`publishCachedReview`, `gem_pr_review_publish_cached`)
  - Local one-shot self-reviews (`runSelfReview`, `scripts/self-review.mjs`, `gem_self_review`)
  - Incremental re-reviews (`revalidatePriorFindings`)
  All workflows automatically benefit with zero configuration required.

---

## Reusable GitHub Action & Automated CI Review Workflow (`action.yml`)

`gem-pr-review` provides an official composite GitHub Action (`action.yml`) enabling automated AI code reviews directly within GitHub Actions CI pipelines.

### 1. Action Manifest Inputs & Outputs

#### Inputs (`action.yml`)
| Input | Description | Required | Default |
| :--- | :--- | :---: | :--- |
| `github_token` | GitHub token for authenticating API requests and posting reviews | No | `${{ github.token }}` |
| `pr_number` | Pull request number to review (auto-detected from `GITHUB_EVENT_PATH` if omitted) | No | *auto-detected* |
| `mode` | Review mode (`quick`, `balanced`, `full`, `deep`) | No | `balanced` |
| `fail_on` | Severity threshold that triggers CI job failure (`P0`, `P1`, `P2`, `P3`, or `none`) | No | `none` |
| `incremental` | Whether to run an incremental re-review (`auto`, `true`, `false`). In `auto` mode, `synchronize` events automatically trigger incremental reviews | No | `auto` |
| `action` | Review action: `publish` (post review to PR) or `dry-run` (generate summary only) | No | `publish` |
| `select` | Finding filter specification (e.g. `p0,p1`, `min:p2`, `1,3`) | No | *all findings* |

#### Outputs (`action.yml`)
| Output | Description | Example |
| :--- | :--- | :--- |
| `verdict` | Overall review verdict based on quality gate (`PASS` or `FAIL`) | `PASS` |
| `findings_count` | Total number of findings detected across all specialist review lenses | `3` |
| `blocking_count` | Number of blocking findings meeting or exceeding `fail_on` threshold | `0` |
| `documentation_consistency_status` | Documentation check status (`passed`, `failed`, `skipped`, `not_applicable`, or `not_run`) | `passed` |
| `summary` | Complete markdown review summary | `## PR Review Summary...` |

### 2. Event Payload & Synchronize Auto-Detection
When running in GitHub Actions, `gem-pr-review` inspects `GITHUB_EVENT_PATH`:
- Automatically extracts the pull request number, target repository, and webhook action (`opened`, `synchronize`, `reopened`).
- When `incremental: auto` (default), **`synchronize` events** (when new commits are pushed to an open PR) automatically activate `--incremental` mode. This ensures only newly changed diffs are inspected and prior findings are revalidated without repeating redundant analysis.

### 3. CI Quality Gate (`fail_on`)
Teams can use `gem-pr-review` as an automated branch protection check:
- Setting `fail_on: P1` configures the action to fail (exit code 1) if any `P0` or `P1` defect is detected.
- Setting `fail_on: P0` blocks only on critical security flaws or severe data corruption issues.
- Setting `fail_on: none` (default) allows reviews to publish findings as comments without failing the build.

### Documentation Consistency Check
When a PR changes `README.md`, `docs/`, or `.github/workflows/`, the Action
selects the allowlisted `tests/skills.test.mjs` check. A failing selected check
fails CI and is included in the review summary. The Action skips it, with an
explicit status, for cross-repository PRs and when that test file is modified;
it never executes untrusted fork code or a PR-modified selected test.

### 4. Reusable Starter Workflow
A complete starter workflow template is provided at
[`gem-pr-review.yml`](../../.github/workflows/gem-pr-review.yml):

```yaml
name: 'Gem PR Review'

on:
  pull_request:
    types: [opened, synchronize, reopened]
  issue_comment:
    types: [created]

permissions:
  contents: read
  pull-requests: write
  issues: write

concurrency:
  group: ${{ github.workflow }}-${{ github.event_name }}-${{ github.event.pull_request.number || github.event.issue.number }}
  cancel-in-progress: true

jobs:
  review:
    name: AI PR Code Review
    if: |
      github.event_name == 'pull_request' ||
      (
        github.event_name == 'issue_comment' &&
        github.event.issue.pull_request != null &&
        (contains(github.event.comment.body, '/gem-review') || contains(github.event.comment.body, '/gem-pr-review'))
      )
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v7

      - name: Run Gem PR Review
        uses: xpepper/pr-review-gemini@main
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          mode: balanced
          fail_on: P1
          incremental: auto
          action: publish
```

> [!NOTE]
> **Host-Gated Security & Execution Boundary**: By default, `pr-review-gemini` operates strictly as a diff-only static analysis tool. The CI runner keeps the repository checked out on the trusted base branch (`main`) and inspects PR diffs directly via GitHub API (`gh pr diff`), ensuring untrusted code from external pull requests is never checked out into the runner workspace.
>
> Detached worktree test verification (`--verify`) is an optional, maintainer-initiated feature that executes test suites against the PR head in an isolated temporary worktree with process group timeout supervision and scrubbed environment variables (stripping GitHub tokens and CI secrets). In CI environments, `--verify` is restricted to same-repository branches and canonical safe built-in profiles (`test`, `build`, `lint`). Verification automatically fails closed on cross-repository/fork PRs or API origin check errors to guarantee that untrusted fork code is never executed. Custom verification profiles require explicit opt-in (`enableCustomCiProfiles: true`) and strict command validation rejecting shell metacharacters and unapproved executables.

---

## Interactive PR Comment Command Dispatcher (`/gem-review`)

`gem-pr-review` includes an interactive pull request comment command dispatcher allowing reviewers and authors to trigger reviews directly from PR conversation threads using `/gem-review` or `/gem-pr-review`.

### 1. Command Syntax & Supported Flags

```
/gem-review [options]
/gem-pr-review [options]
```

| Flag | Description |
| :--- | :--- |
| `--quick` | Fast 3-lens review (Correctness, Contracts, Conventions) |
| `--balanced` | Standard 5-lens review (default) |
| `--full` | Exhaustive 6-lens review (includes Security, Performance, and Test Quality) |
| `--deep` | Focused single-lens review with high reasoning effort |
| `--incremental` | Review only changes since last review and revalidate prior findings |
| `--role=<id>` | Run specific specialist review roles (e.g. `--role=a11y`, `--role=perf`) |
| `--replace-standard-roles` | Run only specified custom roles, skipping standard lenses |
| `--verify` | Execute detached worktree test verification against PR head commit |
| `--fail-on=<sev>` | Set CI quality gate threshold (`P0`, `P1`, `P2`, `P3`, or `none`) |
| `--select=<filter>` | Filter published findings (e.g. `--select="p0,p1"`, `--select="min:p2"`) |
| `--dry-run` | Generate review summary without posting review comments to the PR |
| `--help`, `-h` | Display usage guide in PR comment thread |

### 2. Host-Gated Security & Authorization

To protect CI runner minutes and model quota from unauthorized consumption, comment commands are strictly host-gated:
- **Authorized Users**: Only commenters with `author_association` equal to `OWNER`, `MEMBER`, or `COLLABORATOR`, or explicitly configured allowed users, can trigger review runs.
- **Friendly Denial**: If an unauthorized user (such as an outside contributor with association `FIRST_TIME_CONTRIBUTOR` or `NONE`) writes `/gem-review`, the action immediately adds a 😕 (`confused`) reaction and posts a friendly denial explanation without running subagents.

### 3. Visual Lifecycle Management

The dispatcher provides immediate visual feedback directly on the invoking comment:
- **👀 Acknowledgment (`eyes`)**: Reacted immediately upon detecting a `/gem-review` command.
- **🚀 In-Progress (`rocket`)**: Reacted when subagents start running.
- **👍 Success (`+1`)**: Reacted when the review finishes successfully, accompanied by a concise completion reply comment.
- **😕 Denial or Error (`confused`)**: Reacted if the commenter lacks permissions or if an execution error occurs.

---

## Semantic Versioning, Release Management & Manifest Synchronization

`gem-pr-review` adheres to the Agent Plugins 1.0 specification and enforces automated semantic versioning across all package declarations.

### 1. Centralized Dynamic Version Resolution
Canonical version information is dynamically resolved from `package.json` via `src/version.js` rather than hardcoded string literals:
- **MCP Server**: Reports canonical version in `serverInfo.version` during JSON-RPC `initialize`.
- **Review Summaries**: Review markdown summaries embed the runtime plugin version (e.g. `gem-pr-review v0.1.0`).
- **CLI Runners**: Supported via `-v` and `--version` across all runners:
  - `node scripts/dogfood-review.mjs --version`
  - `node scripts/self-review.mjs --version`
  - `node scripts/ci-action.mjs --version`
  - `node scripts/bump-version.mjs --version`

### 2. Multi-Manifest Atomic Synchronization
The package manifest configuration spans 4 files required by Agent Plugins 1.0:
1. `package.json` — Root package declaration
2. `plugin.json` — Agent Plugins 1.0 manifest
3. `mcp.json` — Model Context Protocol server definition
4. `skills/gem-pr-review/SKILL.md` — Declarative skill frontmatter metadata

The zero-dependency utility `scripts/bump-version.mjs` guarantees atomic synchronization across all 4 manifests:
```bash
# Verify all manifests are strictly synchronized
npm run version:check
# or: node scripts/bump-version.mjs --check

# Preview version bump without modifying files
node scripts/bump-version.mjs patch --dry-run
node scripts/bump-version.mjs minor --dry-run
node scripts/bump-version.mjs major --dry-run
```

### 3. Conventional Commit SemVer Calculation & Changelogs
`scripts/bump-version.mjs` automatically inspects git commits since the previous release tag to calculate the next SemVer bump and generate categorized release notes:
- **Breaking changes** (`feat!:`, `fix!:`, or `BREAKING CHANGE:` in body) -> **Major** bump (`1.0.0`)
- **Features** (`feat:`) -> **Minor** bump (`0.2.0`)
- **Fixes / Perf / Chores** (`fix:`, `perf:`, `refactor:`, `docs:`) -> **Patch** bump (`0.1.1`)

```bash
# Automatically calculate next bump from conventional commits and preview
node scripts/bump-version.mjs auto --dry-run --changelog

# Full release: bump manifests, update CHANGELOG.md, commit, and create git tag
npm run release
```

### 4. Release Automation Workflow
The GitHub Actions workflow at
[`release.yml`](../../.github/workflows/release.yml) triggers automatically on
`v*` tag pushes:
1. Verifies manifest synchronization (`node scripts/bump-version.mjs --check`).
2. Runs the full test suite (`npm test`).
3. Generates release changelog notes from conventional commits.
4. Publishes an official GitHub Release via `gh release create`.

---

## Streamlined Dogfood PR Review Helper (`npm run dogfood:pr`)

To make real multi-lens dogfood reviews quick and frictionless before merging pull requests, `gem-pr-review` provides a dedicated runner script and npm shortcut:

```bash
# Review a PR using automatic model resolution (--model auto)
npm run dogfood:pr <PR_NUMBER>

# Fast triage on a PR
npm run dogfood:pr <PR_NUMBER> --quick

# Interactive finding triage before publishing to GitHub
npm run dogfood:pr <PR_NUMBER> --publish --interactive

# Direct CLI invocation
node scripts/dogfood-pr.mjs <PR_NUMBER> [options]
```

### Key Capabilities:
- **Default `--model auto`**: Automatically resolves the host environment's default active model without requiring manual catalog inspection or configuration flags.
- **Hunk Anchoring & Safety Gates**: Verifies git diff hunk commentability before publishing, ensuring no comments fail or get dropped.
- **Actionable Findings Table**: Formats detected candidate findings into a clear triage table showing index, severity, confidence, diff location, and description.
- **Interactive Triage**: Pair with `--publish --interactive` to pick, exclude, or filter findings before submitting host-gated GitHub reviews.

---

## Centralized CLI Infrastructure & Pre-Commit Hook Integration

To eliminate duplication across sibling CLI entrypoints (`scripts/dogfood-pr.mjs`, `scripts/dogfood-review.mjs`, `scripts/self-review.mjs`, `scripts/ci-action.mjs`, `scripts/bump-version.mjs`), `src/cli.js` provides centralized, reusable CLI entrypoint infrastructure:

- **`runIfDirect(importMetaUrl, mainFn)`**: Safe direct execution wrapper handling top-level unhandled rejections, formatted errors, and proper exit codes (`process.exit(1)`).
- **`handleCommonFlags(argv, options)`**: Centralized flag handling for `-v`/`--version` (invoking `printVersionBanner()`) and `-h`/`--help` (invoking caller-provided `printUsage()`).
- **`isDirectRun(importMetaUrl, argv)`**: Direct invocation detection supporting symlinks, relative paths, and extensionless invocations.
- **`formatCliError(err)`**: Standardized terminal error presentation.

### Pre-Commit Hook Installer (`--install-hook`)

Configure `.git/hooks/pre-commit` to automatically execute `npm run self-review` before git commits:

```bash
# Install git pre-commit hook
npm run install-hook
# or: node scripts/self-review.mjs --install-hook

# Remove git pre-commit hook
node scripts/self-review.mjs --uninstall-hook
```

---

## PR Review Thread Verification & Automated Resolution

`gem-pr-review` provides automated tracking, conversational evaluation, and auto-resolution of inline GitHub PR review comment threads.

### 1. Review Thread Discovery & Conversation State Tracking
Inline PR review comments are discovered via GitHub GraphQL API (`reviewThreads` query) with seamless fallback to REST API (`/repos/{owner}/{repo}/pulls/{num}/comments`):
- **Turn Tracking**: Differentiates original finding comments, subsequent reviewer comments, and author responses.
- **Discussion State**: Classifies threads as `resolved`, `outdated`, `author_replied`, or `unresolved` (`still_open`).
- **Context Extraction**: Extracts target file path, line numbers, diff hunk coordinates, root finding summary, and author response text.

### 2. Multi-Turn Verification Against Unified Diff Hunks
When authors push code fixes or respond to review comments:
- **Code Fix Verification**: Compares the finding's file and line range against new diff hunks (with a +/- 3 line window). If modified hunks introduce expected fixes or if the file was deleted, the thread is marked `RESOLVED` or `OBSOLETE`.
- **Author Reply Analysis**: Distinguishes between conversational author replies and verified code fixes. If the author replied explaining a fix or clarification, `gem-pr-review` drafts a contextual confirmation reply.
- **Status Summary**: Emits a structured Markdown section (`Review Thread Verification & Automated Resolution`) listing verified threads and open threads requiring attention.

### 3. Automated Resolution & Confirmation Replies
- **CLI Flag `--resolve`**: When passed to `scripts/dogfood-review.mjs` or `scripts/dogfood-pr.mjs`, verified threads are automatically resolved via GitHub GraphQL mutation `resolveReviewThread`.
- **Conversational Replies**: Before resolving a thread, posts an automated verification confirmation reply via `addPullRequestReviewThreadReply` (or REST comment replies endpoint).
- **PR Comment Command `/gem-review resolve`**: Maintains interactive review workflow in GitHub PR comments. Authorized commenters can post `/gem-review resolve` (or `/gem-review --resolve`) to trigger automated verification and thread resolution directly in CI.

### 4. MCP Tools: `gem_pr_review_threads` & `pr_review_threads`
Inspect and resolve review threads programmatically through MCP:
- `gem_pr_review_threads` (and alias `pr_review_threads`):
  - Parameters: `prNumber` (required), `repo` (optional), `resolve` (optional boolean, default false), `autoReply` (optional boolean, default true), `diffText` (optional).
  - Returns: `threads`, `counts` (`total`, `resolved`, `resolvable`, `authorReplied`, `stillOpen`), `summary`, and `resolution` execution results.

---

## PR Architecture Walkthrough & Mermaid Sequence Diagrams

`gem-pr-review` provides automated architectural impact analysis and generates valid GitHub Flavored Markdown Mermaid sequence diagrams and component flowcharts for pull requests.

### 1. Architecture & System Impact Analysis
The architecture analyzer inspects changes across module boundaries, subsystem interactions, and public interfaces:
- **Module Boundaries**: Traces imports, exports, and dependency relationships between changed components.
- **Subsystem Grouping**: Categorizes modified files into architectural subsystems (`Core Review Engine`, `MCP Server Protocol`, `CLI & Tooling`, `Config & Infrastructure`, `Workflows`, `Test Suite`).
- **Public API & Contract Changes**: Surfaces added, modified, or removed exports, functions, classes, CLI flags, and MCP tools.
- **Walkthrough Narrative**: Synthesizes a structured overview explaining system-level impacts and component changes.

### 2. Valid Mermaid Diagrams Generation
- **Sequence Diagram (`sequenceDiagram`)**:
  Generates clean `sequenceDiagram` visualizing call flow, message exchanges, and responses between callers, CLI entrypoints, MCP server handlers, and core modules.
- **Component Flowchart (`flowchart TD`)**:
  Visualizes component relationships and subsystem interactions with sanitized node labels to prevent syntax rendering errors.
- **Mermaid Syntax Sanitization**:
  Automatically strips HTML tags, escapes quotation marks and brackets, and normalizes identifiers to guarantee error-free rendering in GitHub Flavored Markdown.

### 3. Activation & Modes
- **Automatic Inclusion**:
  Automatically included in review output when review mode is `--full` or `--deep`.
- **CLI Flag `--architecture` (or `--arch`)**:
  Force-enables architecture summary and Mermaid diagrams for any review mode (e.g. `npm run dogfood:pr <PR_NUMBER> --architecture` or `node scripts/self-review.mjs --architecture`).
- **Suppression `--no-architecture`**:
  Disables architecture generation when only minimal defect finding is needed.

### 4. MCP Tools: `gem_pr_review_architecture` & `pr_review_architecture`
Inspect PR architecture programmatically via MCP:
- `gem_pr_review_architecture` (and alias `pr_review_architecture`):
  - Parameters: `prNumber` (optional integer), `diffText` (optional string), `repo` (optional string).
  - Returns: `summary`, `components`, `interactions`, `publicApiChanges`, `subsystems`, `sequenceDiagram`, `componentDiagram`, and `markdown`.

---

## Safe Verbose Review Diagnostics & Telemetry

`gem-pr-review` provides structured, safe execution telemetry across all review workflows. It captures operational metrics, model resolution paths, phase timings, and safety gate decisions while enforcing strict redaction guarantees to ensure zero sensitive data exposure.

### 1. Structured Telemetry & Diagnostics Collector
Review runs collect structured execution telemetry without impacting performance:
- **Phase Timings**: Precise start, end, and duration timings across review phases (`diffFetch`, `guidelinesLoad`, `cacheLookup`, `subagentsInference`, `verification`, `synthesis`, `threadResolution`, `architecture`, `publishing`).
- **Configuration & Model Resolution**: Records resolved review mode, requested vs effective models, reasoning effort levels, fallback chain executions, and active feature flags.
- **Diff & Guidelines Metadata**: Logs changed file counts, additions, deletions, total diff byte size, transport strategy (inline vs file-backed), and repository guideline ingestion status.
- **Cache Telemetry**: Tracks cache hit/miss status, cached finding counts, and commit head freshness checks.
- **Specialist Lens Lifecycles**: Records per-lens execution time, model attempt count, fallback transitions, token usage metrics, raw candidate finding counts, and schema parse statuses.
- **Finding Anchoring & Classification**: Tracks total findings, severity distribution (`P0`, `P1`, `P2`, `P3`, `nit`), verified diff anchors, candidate recoveries, and deduplication counts.
- **Publication & Safety Decisions**: Logs publish verdicts (`APPROVE`, `REQUEST_CHANGES`, `COMMENT`), blocking counts, and host-gated safety determinations.

### 2. Strict Redaction & Sanitization Guarantees
All telemetry is sanitized before persistence or formatting:
- **Zero Raw Code/Prompt Exposure**: Raw diff hunks, file contents, prompt templates, and free-form model commentary are never retained in diagnostic payloads.
- **Secret & Token Scrubbing**: API tokens, authorization headers, passwords, and private keys are scrubbed matching patterns for GitHub tokens (`ghp_`, `gho_`, `github_pat_`), bearer tokens, and generic credentials.
- **Developer Machine Path Redaction**: Local machine filesystem paths (developer workstation and user home directory paths) are sanitized into repository-relative paths or replaced with `[REDACTED_PATH]`.

### 3. CLI & CI Flags
- **`--verbose` / `-V`**:
  Attaches a structured diagnostic report to the review summary output across all runners (`dogfood-review.mjs`, `dogfood-pr.mjs`, `self-review.mjs`).
- **`--json`**:
  Outputs sanitized telemetry and review results as structured JSON suitable for pipeline ingestion.
- **Interactive PR Comment Dispatch (`/gem-review --verbose`)**:
  When invoked with `--verbose` in PR comments, appends a collapsible `<details><summary>Review Execution Diagnostics</summary>...</details>` report to the markdown reply.
- **GitHub Action (`action.yml`)**:
  - Input `verbose`: Enable diagnostic telemetry reporting in CI (default: `'false'`).
  - Output `diagnostics`: Sanitized JSON string of the complete execution telemetry payload.

### 4. MCP Tools: `gem_pr_review_diagnostics` & `pr_review_diagnostics`
Inspect and format review diagnostics programmatically via MCP:
- `gem_pr_review_diagnostics` (and alias `pr_review_diagnostics`):
  - Parameters:
    - `prNumber` (optional integer): Retrieve cached telemetry for a PR review pass.
    - `diagnostics` (optional object): Raw or collected telemetry object to format.
    - `format` (optional string, `'markdown'` | `'json'`, default: `'markdown'`): Formatted report or JSON string.
    - `cacheDir` (optional string): Custom session cache directory.
  - Also, `gem_pr_review_subagents` and `gem_self_review` accept `verbose: true` to attach diagnostics to the result summary and payload.








