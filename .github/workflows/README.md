# GitHub Actions

This folder contains the following GitHub Actions:

- [CI][CI] - all CI jobs for the project
  - lints the code
  - `typecheck`s the code
  - runs the test suite
  - runs `buddy security:scan`, failing on high or critical findings
  - runs on `ubuntu-latest`
- [CodeQL][CodeQL] - static analysis of the TypeScript, reported to code scanning
- [Dependency Review][Dependency Review] - fails a pull request that adds a dependency with a high or critical vulnerability
- [Performance][Performance] - runs Lighthouse against its budgets every week
- [Release][Release] - on a `v*` tag, generates the changelog and creates the GitHub release
- [Labeler][Labeler] - labels pull requests from `.github/labeler.yml`
- [Deploy][Deploy] - deploys each green push to `main` with `buddy deploy`
- [Engine][Engine] - builds the pinned zig-search for the production host, which `scripts/pool/deploy.ts` installs
- [Preview][Preview] - deploys every pull request to `pr-<number>.<preview domain>` with `buddy deploy:preview`, comments the URL, and removes it when the pull request closes

[CI]: ./ci.yml
[CodeQL]: ./codeql.yml
[Dependency Review]: ./dependency-review.yml
[Performance]: ./performance.yml
[Release]: ./release.yml
[Labeler]: ./labeler.yml
[Deploy]: ./deploy.yml
[Engine]: ./engine.yml
[Preview]: ./preview.yml

CodeQL and Dependency Review are free on public repositories. A private repository needs GitHub Code Security; until the repository variable `STACKS_CODE_SECURITY` is `true`, both jobs are skipped instead of failing.
