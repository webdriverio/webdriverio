## Release v{{version}}

Version {{previous}} → **{{version}}** on the npm `latest` dist-tag. Started by @{{actor}} (`releaseType: {{releaseType}}`{{forcePublish}}).

| Package | Current | New |
|---|---|---|
{{packages}}

{{unlabeled}}

## Next steps
- [ ] Click **Approve workflows to run** on this PR: a PR opened by GitHub Actions waits for it.
- [ ] Review the versions and the `CHANGELOG.md` entry below. It is also the body of the GitHub release. If a warning lists commits with no changelog label, label their PRs and run Prepare Release again.
- [ ] Squash merge this PR when the tests pass.
- [ ] The merge starts [NPM Publish]({{publishUrl}}). On its newest run, click **Review deployments**, select `release`, then **Approve and deploy**. If it warns about `feat` or `fix` PRs merged after this PR, release them anyway only with the approval comment `late-merges-ok`.
- [ ] Check the packages on npm, the tag `v{{version}}` and the GitHub release.

New merges on main after this PR? Run Prepare Release again: it refreshes this PR.
If the publish fails, click **Re-run failed jobs**: `lerna publish from-package` publishes only the versions that are not on npm yet, and the tag and release steps skip themselves when they are done.

## Changelog entry

{{notes}}
