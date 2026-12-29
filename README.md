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
