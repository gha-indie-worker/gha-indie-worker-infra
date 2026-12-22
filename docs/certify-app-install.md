# Creating and installing the `indiebuild-certify` GitHub App

GitHub Apps cannot be created via the REST API (there is no
`POST /orgs/*/apps` endpoint — verified 404). Creation is web-only, via the
App Manifest flow. This is a one-time, ~5-minute, user-only step.

## 1. Create the App (web UI, manifest flow)

1. Base64-encode `docs/certify-app-manifest.json` (no line breaks):

   ```sh
   base64 -i docs/certify-app-manifest.json | tr -d '\n'
   ```

2. Open:

   ```
   https://github.com/settings/apps/new?manifest=<base64-from-step-1>
   ```

   (Use the personal account that owns the App, or an org with App-creation
   rights. The manifest pre-fills name, `contents: read` only, no events.)

3. Click **Create**. GitHub shows a conversion code and a redirect URL.
   Note the **App ID** from the App's settings page.

## 2. Generate the private key

On the App's settings page: **Generate a private key** → download the `.pem`.
This key is the only long-lived secret; it never leaves the runner.

## 3. Install the App

**Settings → Install App → Install** on each target org:
`ORESoftware`, `ores-forms`, `beamscale`, `gha-indie-worker`.
Grant access to the repos the `certify-*` workflows check out
(`ores-websocket` for the pilot). Permission stays `contents: read` only.

## 4. Set repo secrets

In `gha-indie-worker/gha-indie-worker-infra` → **Settings → Secrets and
variables → Actions**:

- `CERTIFY_APP_ID` — the numeric App ID
- `CERTIFY_APP_PRIVATE_KEY` — the full `.pem` contents

## 5. Verify the pilot

The pilot (`certify-ores-websocket-20.yml`, PR `ci/certify-app-token-pilot`)
is gated on `github.head_ref == 'ci/certify-ores-websocket-20-20260929'`, so
it does not run on its own PR branch. After steps 1–4:

```sh
git checkout -b ci/certify-ores-websocket-20-20260929 origin/main
# apply the pilot workflow change from the merged PR, then push
git push -u origin ci/certify-ores-websocket-20-20260929
```

The job should run on `indiebuild-gha-indie-worker-infra-1`, mint a
60-minute token, and check out `ORESoftware/ores-websocket` at the pinned
`EXPECTED_SHA`. Verify by runner name before merging the pilot PR.
