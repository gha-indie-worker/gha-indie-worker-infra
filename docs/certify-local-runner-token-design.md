# certify-* on the local runner: short-lived per-job token design

Status: **proposal, awaiting decision**. No `certify-*` workflow has been
migrated yet. This document records the audit and the proposed design so the
decision can be made without re-investigating.

## Audit (2026-12-22, `origin/main`)

- 22 `certify-*.yml` files, 26 jobs on `ubuntu-24.04`, 3 jobs on
  `${{ matrix.os }}` (`macos-14`/`windows-2025` — cannot run on the aarch64
  Linux container; out of scope for this design).
- Every file uses exactly one secret: `secrets.ORE_SOURCE_PAT` (50 references).
  No other secrets. All files set `permissions: contents: read`.
- The PAT is used to:
  - `actions/checkout` of private `ORESoftware/*` (and `ores-forms/*`,
    `beamscale/*`) repos at a pinned `EXPECTED_SHA` (26 `token:` uses);
  - `gh auth setup-git` / `GIT_CONFIG` URL rewriting so `cargo` can fetch
    private git dependencies (13 `GH_TOKEN`, plus `url.insteadOf` rewrites);
  - `ZED_PKG_TOKEN` / `ZED_PKG_GITHUB_TOKEN` for Zed package fetches (2 files).
- 13 of 22 are one-shot, `if: github.head_ref == 'ci/certify-...'` gated;
  19 trigger on `pull_request`. They run `cargo check/test/clippy --locked`,
  `rustfmt --check`, and `tjsv` parity checks. No writes, no applies.
- The local runner container has `rustup`/`cargo` (1.99.1 pre-warmed) and
  `python3`, but **no `gh` and no Node** (Node is fine: `actions/setup-node`
  v4 is proven in the container). `gh` would need to be installed by the
  workflow (checksum-verified release binary) or replaced by the
  `url.insteadOf` pattern already used in 2 files.

## Problem

`ORE_SOURCE_PAT` is a long-lived, broad-scope personal token. Putting it on a
self-hosted runner means it is present in the runner's environment for the
whole job, on a machine the operator controls, and it cannot be revoked per
job. That is why `certify-*` has stayed hosted.

## Proposed design: GitHub App installation token, minted per job

1. **Create a GitHub App** (e.g. `indiebuild-certify`) installed only on the
   orgs that own certify targets (`ORESoftware`, `ores-forms`, `beamscale`,
   `gha-indie-worker`), with **only `contents: read`** permission. No
   `pull-requests`, no `administration`, no `workflows`.
2. **Store only the App private key** (and App ID) as repo secrets
   `CERTIFY_APP_ID` / `CERTIFY_APP_PRIVATE_KEY`. The private key never leaves
   the runner; it is used only to mint tokens.
3. **Mint a short-lived installation token at job start** with a dedicated
   step (e.g. `actions/create-github-app-token` or a small `curl` JWT flow
   against `api.github.com/app/installations/{id}/access_tokens`). Tokens
   expire after **60 minutes** (GitHub's maximum) and are scoped to the
   App's `contents: read` only. The token is passed to `actions/checkout`
   and exported as `GH_TOKEN` for the cargo-fetch steps, then unset.
4. **Keep the existing safety properties**: pinned `EXPECTED_SHA` checkout,
   `persist-credentials: false`, `contents: read`, `if: github.head_ref`
   gating for one-shots, and the post-job immutability assertion.
5. **Migrate in batches, verified by runner name**: first one
   `ubuntu-24.04` file with no `gh` dependency (use `url.insteadOf`), then
   one with `gh auth setup-git` (after adding the `gh` install step), then
   the rest. The 3 `matrix.os` files stay hosted.

## Alternatives considered

- **Fine-grained PATs per repo**: still long-lived, still broad in time;
  15+ repos to manage. Rejected.
- **Keep `ORE_SOURCE_PAT` but mask it**: masking hides it in logs only; the
  token is still present and long-lived on the runner. Rejected.
- **Do nothing / keep all `certify-*` hosted**: safe, but leaves 26 jobs on
  hosted minutes. Acceptable fallback if the App setup is not wanted.

## Decision needed

1. Approve creating the GitHub App with `contents: read` only, and who
   installs it on `ORESoftware` / `ores-forms` / `beamscale`.
2. Approve replacing `ORE_SOURCE_PAT` with per-job App tokens in
   `certify-*` (and, separately, rotating/revoking the pasted PAT that was
   used during the runner migration — it is still unrotated).
3. Confirm the first pilot file to migrate.
