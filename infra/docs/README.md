# Documentation Generation

Internal package that builds the content of [webdriver.io](https://webdriver.io) from sources across this repository and a few external ones. It is not published to NPM.

## What it generates

- protocol API pages from `@wdio/protocols`
- WebdriverIO command pages from JSDoc comments in `packages/webdriverio/src/commands`
- reporter and service pages from package READMEs
- the ecosystem directory of official and community plugins
- 3rd-party plugin pages listed in [`src/3rd-party`](./src/3rd-party)
- community event pages from `https://events.webdriver.io`
- Electron / Tauri / Dioxus desktop-testing docs from `webdriverio/desktop-mobile`
- contributing guidelines and awesome-resources pages
- translated docs from `webdriverio/i18n`

The built site is deployed to Vercel by `.github/workflows/deploy.yml`.

## Workflow

From the repo root:

```sh
# generate markdown into website/ (includes translation download)
pnpm run docs:generate

# English only, for local preview
pnpm run docs:generate:en

# sidebar coverage, preserved URLs, and llms.txt links
pnpm run docs:check

# retrieval eval against a built site
pnpm run docs:eval
```

`docs:generate` requires `GITHUB_AUTH` so translations can be downloaded from `webdriverio/i18n`. With the [GitHub CLI](https://cli.github.com/): `GITHUB_AUTH=$(gh auth token) pnpm run docs:generate`.

## Previewing docs from a local checkout of another repo

Some pages come from another repo: the Mobilecli engine from `webdriverio/driver`, the Electron, Tauri and Dioxus services from `webdriverio/desktop-mobile`, and the READMEs of 3rd-party plugins. They are downloaded from GitHub at a pinned commit or branch, so a change that is not pushed yet does not show.

To read them from a local checkout, set `DOCS_LOCAL_REPOS` to a list of `owner/repo=folder`, with a comma between the entries. A folder is relative to the root of this repo. A file of a repo in the list is read from its folder, whatever the branch or the commit.

Run these in two terminals, from the repo root:

```sh
# start the site, with the docs of the driver read from ../driver
DOCS_LOCAL_REPOS="webdriverio/driver=../driver" pnpm watch:docs

# write the pages again every time a file of them changes in ../driver
DOCS_LOCAL_REPOS="webdriverio/driver=../driver" pnpm watch:docs:local
```

More than one repo: `DOCS_LOCAL_REPOS="webdriverio/driver=../driver,webdriverio/desktop-mobile=../desktop-mobile"`.

`watch:docs:local` only writes the pages of the docs that changed. What a whole run makes of these repos, such as the Mobilecli engine line on the API pages or the README of a service, needs the first command again.

To watch a new set of external docs, add one line to `EXTERNAL_DOCS` in [`src/watchLocalDocs.ts`](./src/watchLocalDocs.ts).

## Adding a 3rd-party plugin

Add an entry to the matching JSON file in [`src/3rd-party`](./src/3rd-party) and regenerate the docs.
