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

Write short English PR and commit titles, e.g. `feat(coach): explain pot odds`.
Use scopes `core`, `gameplay`, `coach`, `multiplayer`, `ui` or `i18n`.
Mark breaking changes with `!`. Unscoped `perf`, `fix`, `ci` and `build`
also have dedicated sections. Direct commits and PRs are included once.

For an untagged version in `package.json`, pushes to main refresh a GitHub
draft. Update `.github/release.json` with that version, a short English
headline and a Russian summary. Keep player-facing translations separate
in `lib/release-notes.json`. Use **Draft game release** with **Preview**
enabled to test formatting without publishing. Review the draft after
the final push. Keep the main technical changes visible, remove noise and
check contributor credits. Further pushes can replace edits.
Wait for the production deployment before pushing the matching tag.
Publishing checks the deployed SHA and keeps the draft title and body.
