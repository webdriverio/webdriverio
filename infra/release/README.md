# Release Tools

Internal package used during WebdriverIO releases. It is not published to NPM.

It covers four maintainer workflows:

- **changelog** — write the `CHANGELOG.md` entry of the new version from merged PRs (via `lerna-changelog`)
- **unlabeled** — list the feat, fix and breaking commits whose PR has no changelog label, so the entry leaves them out
- **notes** — read the entry of one version from `CHANGELOG.md`, for the body of its GitHub release
- **backport** — cherry-pick PRs labeled `backport-requested` onto the maintenance LTS branch

## Workflow

The [Prepare Release](../../.github/workflows/prepare-release.yml) workflow runs `changelog` after `lerna version`, and puts the entry in the version PR, with a warning from `unlabeled` when a PR has no changelog label.
After the merge, [NPM Publish](../../.github/workflows/publish.yml) publishes the packages, pushes the `vX.Y.Z` tag, and makes the GitHub release with `notes`.

Called from the repo root:

```sh
# Prepare Release, after lerna versions the packages
pnpm run changelog
# equivalent:
pnpm -r --filter=@wdio/release run changelog

# Prepare Release: the PRs that the entry leaves out, in unlabeled.md
pnpm -r --filter=@wdio/release run unlabeled "$PWD/unlabeled.md"

# NPM Publish: the entry of 10.4.0 in notes.md
pnpm -r --filter=@wdio/release run notes 10.4.0 "$PWD/notes.md"

# as a triager on the maintenance branch
pnpm run backport
# equivalent:
pnpm -r --filter=@wdio/release run backport
```

`changelog`, `unlabeled` and `backport` require a `GITHUB_AUTH` token with `public_repo` scope. See [CONTRIBUTING.md](../../CONTRIBUTING.md#release-new-version).
