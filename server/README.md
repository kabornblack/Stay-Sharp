# Publishing API

A small Express server that edits the content files through the GitHub API. GitHub is the database; the server writes nothing to its own disk.

It imports the validator from `../src/content/schema.ts`, so it must run from a full checkout of this repo.

## Run locally

Requires Node 22.18+.

```sh
cd server
npm ci
npm run hash-password        # interactive; prints ADMIN_PASSWORD_HASH
cp .env.example .env         # then fill it in; .env is gitignored
npm start                    # http://localhost:3000
```

Set `CONTENT_BRANCH=dev` locally, so test writes do not touch `main`.

## Environment variables

| Name | Required | Value |
|---|---|---|
| `GITHUB_TOKEN` | yes | Fine-grained token, see below |
| `CONTENT_REPO` | yes | `owner/repo` holding the public entries, e.g. `kabornblack/Stay-Sharp` |
| `CONTENT_PATH` | no | Default `src/content/entries.json` |
| `CONTENT_BRANCH` | no | Branch to read and write. Default: the repo's default branch |
| `PRIVATE_REPO` | no | `owner/repo` holding the private entries. Unset: private scope returns 503 |
| `PRIVATE_PATH` | no | Default `private.json`. The file must already exist, containing `[]` or entries |
| `ADMIN_PASSWORD_HASH` | yes, to log in | Output of `npm run hash-password` |
| `SESSION_SECRET` | yes | At least 32 random characters. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |
| `ALLOWED_ORIGINS` | for browsers | Comma separated exact origins, e.g. `https://example.netlify.app`. No `*` |
| `TRUST_PROXY_HOPS` | no | Proxies in front of the server. Default 1 on Render, 0 elsewhere |
| `PORT` | no | Set by Render. Default 3000 |
| `NODE_VERSION` | on Render | `24.11.1` |

## Create the GitHub token

1. On GitHub, open your profile picture, then **Settings**.
2. In the left sidebar choose **Developer settings**, then **Personal access tokens**, then **Fine-grained tokens**.
3. Choose **Generate new token**. Give it a name and an expiry date, and note the date: writes fail when it expires.
4. **Resource owner**: the account that owns the content repos.
5. **Repository access**: **Only select repositories**, then pick only the content repo (and the private repo, if you have one).
6. **Permissions**, **Repository permissions**: set **Contents** to **Read and write**. Add nothing else (GitHub adds read access to metadata by itself).
7. Choose **Generate token** and paste it straight into Render. It is shown once.

Contents access covers every file and branch in the selected repo, including the site's code. Treat the token and the admin password accordingly.

## Render settings

New **Web Service**, connected to this repo.

| Setting | Value |
|---|---|
| Runtime | Node (native, not Docker) |
| Branch | The branch that contains `server/` |
| Root Directory | `server` |
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| Instance Type | Free |
| Build Filters, included paths | `server/**` and `src/content/schema.ts` |

Add the environment variables from the table above, including `NODE_VERSION=24.11.1`. The same version is in `.node-version`; the variable takes priority and leaves no doubt.

- Build filters are relative to the repo root. Without `src/content/schema.ts`, a rule change would not redeploy the server. Content commits do not redeploy it, and do not need to.
- Render's docs say native runtimes can read files outside the root directory. If the first deploy cannot find `schema.ts`, clear Root Directory and use `npm ci --prefix server` and `npm start --prefix server`.
- Set `CONTENT_BRANCH` to the branch your site is built from.

### Check after the first deploy

Login limiting is per IP address. Send one wrong password and look for `Failed login from <ip>` in the Render log. If that is not your own public IP, raise `TRUST_PROXY_HOPS` by one and try again. Otherwise different visitors may share one limit and lock you out.

## API

All bodies are JSON. `scope` is `public` or `private`.

| Request | Auth | Result |
|---|---|---|
| `GET /api/health` | no | `{ "ok": true }` |
| `GET /api/public/entries` | no | `{ "entries": [...] }`: public entries only, invalid ones left out as the build does. Cached for 30 seconds (cleared by a save or delete), 429 after 120 requests a minute per IP |
| `POST /api/login` `{ "password": "..." }` | no | Sets the session cookie. 401 on failure, 429 after 5 failures in 15 minutes |
| `POST /api/logout` | no | Clears the cookie |
| `GET /api/me` | no | `{ "authenticated": true or false }` |
| `GET /api/entries?scope=` | yes | `{ "entries": [...], "sha": "..." }`, where `sha` is the file's blob sha |
| `POST /api/entries?scope=` `{ "entry": {...}, "baseSha": "..." }` | yes | 201 created, 200 updated, with the new `sha`; `commit` is null if nothing changed |
| `DELETE /api/entries/:id?scope=&baseSha=` | yes | `{ "commit": "...", "sha": "..." }`, 404 if no such id. `baseSha` may be in a JSON body instead |

Errors are `{ "error": "..." }`. 400 is a validation failure (nothing is committed), 409 means the file changed on GitHub since `baseSha` was read (nothing is merged or retried), 502 means GitHub refused or could not be reached (if the token cannot write to the repo, the message says so and names the repo).

### curl examples

```sh
API=http://localhost:3000
read -rs PASSWORD   # typed, so it stays out of shell history
printf '{"password":"%s"}' "$PASSWORD" |
  curl -c cookies.txt -H 'Content-Type: application/json' --data-binary @- $API/api/login

# Note the "sha" in the response: every write needs it as baseSha.
curl -b cookies.txt "$API/api/entries?scope=public"
SHA=<sha from that response>

curl -b cookies.txt -H 'Content-Type: application/json' "$API/api/entries?scope=public" -d '{
  "baseSha": "'"$SHA"'",
  "entry": {
    "id": "example", "title": "Example", "summary": "A test entry.", "tags": [],
    "updated": "2026-01-01", "blocks": [{ "type": "notes", "text": "Hello." }]
  }
}'

# The write returned a new sha; use that one for the next change.
curl -b cookies.txt -X DELETE "$API/api/entries/example?scope=public&baseSha=<new sha>"
```

The password `printf` breaks on quotes and backslashes; it is only meant for testing. Delete `cookies.txt` afterwards.

Logging out clears the cookie in that browser only. To end every session, change `SESSION_SECRET`.
