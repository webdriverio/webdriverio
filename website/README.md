# webdriver.io

The source of [webdriver.io](https://webdriver.io), built with [Docusaurus 3](https://docusaurus.io) and hosted on [Vercel](https://vercel.com). Many pages are generated from the monorepo (command JSDoc, protocol specs, package READMEs), see [`AGENTS.md`](./AGENTS.md) for what is hand-written and what is generated.

## Local Development

From the repository root:

```sh
pnpm install
cd website
pnpm start               # English-only dev server on http://localhost:3000
```

`pnpm start` regenerates the English pages and skips the translation download.
Use `pnpm start:i18n` when the preview should include the other locales.
Re-run it after changing JSDoc, protocol specs, or package READMEs.

Pages that come from another repo, such as the Mobilecli engine docs, are downloaded from GitHub. To preview them from a local checkout, with a reload on every save, see [Previewing docs from a local checkout of another repo](../infra/docs/README.md#previewing-docs-from-a-local-checkout-of-another-repo).

## Build

```sh
pnpm exec docusaurus build --locale en   # fast, English only
pnpm run build                           # all locales, as deployed to production
pnpm run serve                           # serve the build locally
```

Every page is also emitted as Markdown (`/docs/<page>.md`), and `llms.txt` / `llms-full.txt` are written to the build root.

## Deployment

The site is built on GitHub Actions and the prebuilt output is deployed to Vercel by [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml):

- pull requests that touch the docs get a preview deployment, the URL is posted on the PR
- production deploys are triggered manually by a maintainer

Redirects, response headers and Markdown content negotiation live in [`vercel.json`](./vercel.json).
