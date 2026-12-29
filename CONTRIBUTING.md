# Contributing

[Open an issue](https://github.com/litury/pixel-poker/issues/new/choose) to discuss a change.
For vulnerabilities, use [private reporting](SECURITY.md).

1. Follow the [local setup](README.md#run-locally).
2. Keep changes focused. Add a regression test for bug fixes.
3. Run `npm run check` and `npm run build`.
4. Explain how to reproduce and verify the change. For UI changes, include mobile and desktop screenshots with test data.

Keep commit subjects within 60 characters. Never include credentials or real player details.
See [credits and rights](CREDITS.md).

## Release notes

Write a short English PR title describing the change. Use the existing
`enhancement`, `bug`, `accessibility`, `documentation` or `dependencies` label
when applicable. Direct commits are also included.

For an untagged version in `package.json`, pushes to main refresh a GitHub
draft. Write concise player-facing summaries in both `en` and `ru` in
`lib/release-notes.json`. Both appear in the game and above the collapsible
English technical notes on GitHub. Use **Draft game release** with **Preview**
enabled to test formatting without changing the release.
After the final push, review the draft, name it `vX.Y.Z · Short headline`
and put player-facing changes first. Further pushes can replace edits.
Wait for the production deployment before pushing the matching tag.
Publishing checks the deployed SHA and keeps the draft title and body.
