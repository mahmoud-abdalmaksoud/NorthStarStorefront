# CI & Release Engineering Pipeline

This document describes the Continuous Integration (CI), Semantic Release, Application Packaging, and GitHub Container Registry (GHCR) publishing architecture for the **NorthStar Storefront** Angular 22 application (`mahmoud-abdalmaksoud/NorthStarStorefront`).

> **Scope:** This repository implements **CI and Release Engineering only**. It produces validated production ZIP archives, SHA-256 checksums, GitHub Releases, and versioned GHCR container images. Continuous Deployment (CD) to VPS or hosting infrastructure is intentionally out of scope.

---

## 1. Architecture Overview

### 1.1 CI Pipeline Architecture

The CI pipeline uses a reusable workflow design so pull request validation and release validation execute the exact same build and verification steps without duplication.

- **Trigger workflow:** `.github/workflows/ci.yml`
  - Runs on `push` to `main` and `pull_request` targeting `main`.
  - Uses concurrency cancellation for superseded pull request commits.
  - Grants only `contents: read` permission and **never** creates Git tags, GitHub Releases, or Docker pushes.
- **Reusable validation workflow:** `.github/workflows/_ci-validate.yml` (`workflow_call`)
  1. Checks out source code (`persist-credentials: false`).
  2. Sets up **Node.js 24 LTS** (matching `package.json` `engines.node`) with deterministic npm caching keyed on `package-lock.json`.
  3. Installs dependencies with `npm ci --no-audit --no-fund`.
  4. Runs the configured `lint` script if present in `package.json` (none is currently configured) and enforces strict TypeScript compilation across both `tsconfig.app.json` and `tsconfig.spec.json`.
  5. Runs Angular Vitest unit tests (`npm test`).
  6. Builds the Angular production bundle (`npm run build -- --configuration=production`).
  7. Normalizes `dist/ecommerce-frontend/browser/index.csr.html` to `index.html` (required because `angular.json` uses `outputMode: "server"`), validates required hashed bundles (`main-*.js`, `styles-*.css`), and verifies absence of source maps (`*.map`) and `node_modules`.
  8. Uploads the staged deployable static output as a workflow artifact (`angular-production-build`).

### 1.2 Release Pipeline Architecture

The release pipeline lives in `.github/workflows/release.yml` and runs exclusively via manual `workflow_dispatch`.

```text
workflow_dispatch (version: X.Y.Z on main)
  │
  ▼
1. validate-release (contents: read)
   ├─ Enforce ref == refs/heads/main & commit on origin/main
   ├─ Validate strict SemVer (MAJOR.MINOR.PATCH)
   └─ Fail if Git tag vX.Y.Z or GitHub Release vX.Y.Z already exists
  │
  ▼
2. ci-validate (reusable _ci-validate.yml, contents: read)
   └─ Deterministic npm ci, tsc, npm test, ng build --configuration=production
  │
  ├───────────────────────────────────────────┐
  ▼                                           ▼
3a. package-release (contents: read)      3b. validate-docker (contents: read)
    ├─ Create angular-app-vX.Y.Z.zip          ├─ Multi-stage Docker build (no push)
    ├─ Verify ZIP integrity & contents        ├─ Verify OCI labels & non-root user
    └─ Generate & verify .sha256 checksum     ├─ Verify no node/npm/node_modules/.map
  │                                           ├─ Start container & wait for healthy
  │                                           ├─ Test /healthz, /, SPA routes, headers
  │                                           ├─ Inspect Nginx logs for errors
  │                                           └─ Always stop & remove test container
  └─────────────────────┬─────────────────────┘
                        ▼  (Only if ALL upstream jobs succeed)
4. publish-github-release (contents: write)
   ├─ Re-verify checksum & tag uniqueness
   ├─ Create & push annotated Git tag vX.Y.Z
   └─ Create GitHub Release vX.Y.Z + attach ZIP & .sha256
  │
  ▼
5. publish-ghcr-image (contents: read, packages: write)
   ├─ Authenticate to ghcr.io via GITHUB_TOKEN
   ├─ Build & push ghcr.io/mahmoud-abdalmaksoud/northstarstorefront
   │    Tags: :vX.Y.Z, :X.Y, :X, :latest + full OCI labels
   └─ Verify all 4 tags exist via docker buildx imagetools inspect
```

---

## 2. Semantic Versioning Rules

This repository follows **Semantic Versioning 2.0.0** (`MAJOR.MINOR.PATCH`):

- **MAJOR** (`2.0.0`): Breaking changes to routes, configuration contracts, or runtime requirements.
- **MINOR** (`1.1.0`): Backwards-compatible feature additions or storefront enhancements.
- **PATCH** (`1.0.1`): Backwards-compatible bug fixes, security patches, or styling/performance fixes.

### Tagging & Safety Invariants

- Workflow input accepts strict `MAJOR.MINOR.PATCH` **without** a leading `v` (for example `1.0.0`).
- Git tags and GitHub Releases always use the `v` prefix (for example `v1.0.0`).
- Pull requests and ordinary pushes to `main` **never** create releases or push container images.
- Releases are strictly restricted to commits on `main`.
- Existing tags and existing GitHub Releases are **never** overwritten; duplicate requests fail immediately in `validate-release` and again before tagging in `publish-github-release`.
- Concurrency is serialized (`group: release-pipeline`, `cancel-in-progress: false`) to prevent parallel release race conditions.

---

## 3. How to Trigger a Release

### Option A — GitHub Web UI

1. Ensure your changes are merged into `main` and CI is green.
2. Go to **Actions** → **Release & Publish**.
3. Click **Run workflow**.
4. Confirm **Use workflow from** is set to `Branch: main`.
5. Enter the target semantic version in `version` (for example `1.0.0`).
6. Click **Run workflow**.

### Option B — GitHub CLI (`gh`)

```bash
gh workflow run release.yml \
  --repo mahmoud-abdalmaksoud/NorthStarStorefront \
  --ref main \
  -f version=1.0.0
```

Monitor the run:

```bash
gh run watch --repo mahmoud-abdalmaksoud/NorthStarStorefront
```

---

## 4. Downloading & Verifying Release Packages

Each stable release `v<VERSION>` attaches two assets alongside GitHub's standard source archives:

- `angular-app-v<VERSION>.zip` — deployable static Angular production bundle (root `index.html`, hashed JS/CSS chunks, `images/`, `media/`, `favicon.ico`, `northstar.svg`, `robots.txt`; zero `node_modules` or source maps).
- `angular-app-v<VERSION>.zip.sha256` — SHA-256 digest file.

### Download & Verify (Linux / macOS)

```bash
VERSION="1.0.0"

gh release download "v${VERSION}" \
  --repo mahmoud-abdalmaksoud/NorthStarStorefront \
  --pattern "angular-app-v${VERSION}.zip*"

sha256sum -c "angular-app-v${VERSION}.zip.sha256"
unzip -l "angular-app-v${VERSION}.zip"
```

### Download & Verify (Windows PowerShell)

```powershell
$Version = "1.0.0"

gh release download "v$Version" `
  --repo mahmoud-abdalmaksoud/NorthStarStorefront `
  --pattern "angular-app-v$Version.zip*"

$Expected = (Get-Content "angular-app-v$Version.zip.sha256").Split()[0].ToLowerInvariant()
$Actual   = (Get-FileHash -Algorithm SHA256 "angular-app-v$Version.zip").Hash.ToLowerInvariant()
if ($Expected -ne $Actual) { throw "Checksum mismatch!" }
Write-Host "SHA-256 verified: $Actual"
```

---

## 5. Pulling & Running Docker Images from GHCR

Every stable release publishes the following tags to GHCR:

- `ghcr.io/mahmoud-abdalmaksoud/northstarstorefront:v1.0.0` (exact immutable release)
- `ghcr.io/mahmoud-abdalmaksoud/northstarstorefront:1.0` (minor tracking tag)
- `ghcr.io/mahmoud-abdalmaksoud/northstarstorefront:1` (major tracking tag)
- `ghcr.io/mahmoud-abdalmaksoud/northstarstorefront:latest` (latest stable release)

### Authenticate (Required for Private GHCR Packages)

```bash
echo "$GHCR_READ_PAT" | docker login ghcr.io -u <GITHUB_USERNAME> --password-stdin
```

*(If the GHCR package visibility is set to Public, authentication is not required for `docker pull`.)*

### Pull a Versioned Image

```bash
docker pull ghcr.io/mahmoud-abdalmaksoud/northstarstorefront:v1.0.0
```

### Run Locally

The container runs Nginx as non-root user `nginx` listening on port **`8080`**:

```bash
docker run -d \
  --name northstar-storefront \
  -p 8080:8080 \
  ghcr.io/mahmoud-abdalmaksoud/northstarstorefront:v1.0.0
```

Hardened read-only root filesystem mode (supported out of the box via `/tmp` writable temp paths in `nginx.conf`):

```bash
docker run -d \
  --name northstar-storefront \
  --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=64m \
  --cap-drop ALL \
  --security-opt no-new-privileges:true \
  -p 8080:8080 \
  ghcr.io/mahmoud-abdalmaksoud/northstarstorefront:v1.0.0
```

### Verify Locally

```bash
# Container health status
docker inspect --format '{{.State.Health.Status}}' northstar-storefront

# Liveness probe
curl -i http://127.0.0.1:8080/healthz

# SPA root and client-side fallback route
curl -i http://127.0.0.1:8080/
curl -i http://127.0.0.1:8080/shop

# Inspect OCI metadata labels
docker image inspect --format '{{json .Config.Labels}}' \
  ghcr.io/mahmoud-abdalmaksoud/northstarstorefront:v1.0.0
```

### Build Locally from Source

```bash
docker build -t northstar-storefront:local .
docker run --rm -p 8080:8080 northstar-storefront:local
```

---

## 6. Required GitHub Repository Settings & Permissions

### 6.1 GitHub Actions & Token Permissions

All workflows follow strict least-privilege defaults:

- Top-level `permissions: {}` disables all implicit scopes.
- `ci.yml` and `_ci-validate.yml`: `contents: read` only.
- `release.yml` validation/packaging/docker-test jobs: `contents: read` only.
- `release.yml` `publish-github-release` job: `contents: write` only.
- `release.yml` `publish-ghcr-image` job: `contents: read` and `packages: write`.
- Authentication uses the built-in ephemeral **`GITHUB_TOKEN`** — no long-lived Personal Access Tokens (PATs) are required.

Verify these repository settings under **Settings → Actions → General**:

1. **Actions permissions:** Allow enterprise/GitHub-owned and verified actions (all third-party actions are pinned to full 40-character commit SHAs).
2. **Workflow permissions:** Keep default as **Read repository contents and packages permissions** (the release workflow explicitly requests `contents: write` and `packages: write` only in its final publish jobs).

### 6.2 Branch Protection on `main`

Under **Settings → Branches → Branch protection rules** (or **Rulesets**) for `main`:

- Require pull requests before merging.
- Require status checks to pass before merging: select **`CI Validation / Validate, Test & Build (Angular 22)`**.
- Block force pushes and branch deletions.
- Restrict who can push tags matching `v*` (optional tag ruleset) so only maintainers / release workflows create release tags.

### 6.3 Optional Manual Approval Gate

If you want a second human approval before publishing, create a GitHub Environment named `release` under **Settings → Environments**, configure **Required reviewers** and restrict deployment branches to `main`, and add `environment: release` to `publish-github-release` and `publish-ghcr-image` in `.github/workflows/release.yml`.

### 6.4 GHCR Package Visibility & Linking

After the first release publishes `northstarstorefront` to GHCR:

1. Open the repository's **Packages** tab (or `https://github.com/mahmoud-abdalmaksoud?tab=packages`).
2. Confirm the package is linked to `mahmoud-abdalmaksoud/NorthStarStorefront` (linked automatically via `org.opencontainers.image.source`).
3. Under **Package settings**, verify Actions write access is granted for this repository and set visibility to **Private** or **Public** according to your distribution policy.

---

## 7. Security Controls Implemented

- **Zero hardcoded secrets**; ephemeral `GITHUB_TOKEN` only.
- **Full commit SHA pinning** on every third-party GitHub Action (`actions/*`, `docker/*`).
- **Script injection prevention:** All `inputs.*` and `github.*` values are passed through `env:` variables rather than interpolated directly inside shell `run:` commands.
- **Pull request isolation:** Pull requests only execute `_ci-validate.yml` with `contents: read`; privileged Docker pushing and release publishing exist exclusively in `workflow_dispatch`-only `release.yml`.
- **Hardened runtime container:** Multi-stage build drops Node.js, npm, `node_modules`, devDependencies, and source maps; Nginx runs as non-root `USER nginx` on unprivileged port `8080` with read-only webroot (`chmod -R a-w /usr/share/nginx/html`), `server_tokens off`, dotfile blocking, and security headers.

---

## 8. Troubleshooting

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| `Releases must be triggered from the 'main' branch` | Workflow dispatched from a feature branch. | Re-run **Release & Publish** with branch set to `main`. |
| `Invalid semantic version` | Version included a leading `v` (e.g. `v1.0.0`) or pre-release suffix. | Pass strict `MAJOR.MINOR.PATCH` (e.g. `1.0.0`). |
| `Git tag 'vX.Y.Z' already exists` | Version was previously released or tagged. | Bump to the next semantic version (e.g. `1.0.1`), or follow Recovery below if an aborted release left an orphan tag. |
| `403 Forbidden` / `denied: permission_denied` pushing to GHCR | Existing GHCR package is not linked to this repository or lacks Actions write access. | Open **Package settings → Manage Actions access** and grant `Write` to `mahmoud-abdalmaksoud/NorthStarStorefront`. |
| Angular initial bundle budget warning | `angular.json` warns at `375 kB` and errors at `500 kB`. | Current initial bundle is ~`421 kB` (warning only, does not fail CI). Keep initial bundle below `500 kB` or optimize lazy loading. |
| `validate-docker` health check fails | Nginx failed to start or `/healthz` did not return `healthy`. | Review the container logs printed by `validate-docker`; test locally with `docker build` + `docker run`. |

---

## 9. Recovery from Failed Releases

Because `validate-release`, `ci-validate`, `package-release`, and `validate-docker` all complete **before** any Git tag, GitHub Release, or GHCR push occurs, most failures require **zero cleanup** — fix the issue on `main` and re-run with the same version.

If a failure occurs **after** `publish-github-release` has pushed tag `v<VERSION>`:

### Case A — Tag `v<VERSION>` was pushed, but GitHub Release creation failed

1. Verify whether the release exists:
   ```bash
   gh release view v1.0.0 --repo mahmoud-abdalmaksoud/NorthStarStorefront
   ```
2. Delete the orphaned remote tag so the release workflow can be re-run cleanly (only if the tag has not been consumed publicly):
   ```bash
   git push origin :refs/tags/v1.0.0
   git tag -d v1.0.0 2>/dev/null || true
   ```
3. Fix the root cause (e.g., transient GitHub API outage) and re-trigger `release.yml` for `1.0.0`.

### Case B — GitHub Release `v<VERSION>` succeeded, but GHCR image push (`publish-ghcr-image`) failed

Because `publish-ghcr-image` is a separate job in `release.yml`:

1. **Preferred (no tag deletion needed):** Fix the GHCR issue (for example, package permissions or transient registry error), then open the failed workflow run in GitHub Actions and click **Re-run failed jobs**.
   - GitHub Actions will re-run **only** `publish-ghcr-image` using the exact validated `commit_sha`, tags, and metadata from the original run without touching the Git tag or GitHub Release.
2. **Alternative (full clean rollback for an unreleased/unannounced version):**
   ```bash
   # Delete the GitHub Release and remote tag, then re-run release.yml
   gh release delete v1.0.0 --yes --cleanup-tag --repo mahmoud-abdalmaksoud/NorthStarStorefront
   ```
   *(If `v1.0.0` was already announced or downloaded by consumers, **never** delete or move the tag; instead publish a new patch release `1.0.1`.)*
