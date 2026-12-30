# Findings & notes

A static, single-page collection of notes. Cards are collapsed by default; open the ones that matter to you.

Built with Vite, React and TypeScript. Requires Node 22.18+ (the version is pinned in `.nvmrc`).

## Commands

```sh
npm install
npm run dev      # local development, includes private entries
npm run validate # check the content files
npm run build    # validate, type-check and build to dist/
npm run preview  # serve the production build
```

## After cloning

This repo is public. Turn on the hook that blocks commits containing secrets or private files:

```sh
git config core.hooksPath .githooks
```

The publishing API lives in [server/](server/README.md).

## The editor

`#/write` is a password-protected editor that publishes through the [API](server/README.md). Nothing on the public page links to it.

It needs `VITE_API_URL`, the address of the API, **when the site is built**:

- Locally: copy `.env.example` to `.env.local` and set `VITE_API_URL=http://localhost:3000`, then add `http://localhost:5173` to the server's `ALLOWED_ORIGINS`.
- On Render: add `VITE_API_URL` to the **static site's** environment variables and redeploy it. Add the static site's origin to the API's `ALLOWED_ORIGINS`.

The session is an HttpOnly cookie. If the site and the API are on different domains, browsers that block third-party cookies (Safari on iPhone does by default) cannot stay logged in. Two `onrender.com` addresses count as different domains. To avoid it, add a **Rewrite** rule to the static site from `/api/*` to `https://<your-api>.onrender.com/api/*`, and set `VITE_API_URL=/`.

Unsaved work is kept in the browser's `localStorage` until it is saved or discarded.

## Live entries

The public page shows the entries built into it straight away, then asks `GET /api/public/entries` (on load, and again when the tab returns to the foreground, at most every 30 seconds unless an editor tab in the same browser saved or deleted) and updates the list if it differs, so a save or delete shows without waiting for a rebuild. If the API is unset, asleep, down or returns something invalid, the built-in entries stay. It needs the same `VITE_API_URL` and `ALLOWED_ORIGINS` settings as the editor, and `CONTENT_BRANCH` on the API should be the branch the site is built from.

## Editing content

Public entries live in `src/content/entries.json`. The shape is defined in `src/types.ts` and checked by `src/content/schema.ts`. Give each entry a unique kebab-case `id`.

Invalid content throws in development and fails `npm run build`. If an invalid entry ever reaches production, it is logged and skipped, and the rest of the page renders.

Link straight to an entry with `#/e/<id>`.

## Private, dev-only content

`src/content/private.local.json` is gitignored, so a fresh clone does not have it. The site builds and runs without it. To recreate it, add the file with an array of entries:

```json
[
  {
    "id": "my-private-note",
    "title": "My private note",
    "summary": "Only visible while running npm run dev.",
    "tags": ["private"],
    "updated": "2026-01-01",
    "blocks": [
      { "type": "bullets", "items": ["First point", "Second point"] },
      { "type": "notes", "text": "A thought I am not ready to share." }
    ]
  }
]
```

Restart `npm run dev` if the new entries do not appear.

These entries are shown only when `import.meta.env.DEV` is true and are left out of production builds. The file is not backed up by git, so keep your own copy.
