# Releasing Pagewright

1. Bump the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, and add its entry to `CHANGELOG.md`.
2. Merge to `main` with CI green.
3. Tag the merge and push the tag: `git tag v<version> && git push origin v<version>`. The tag must match the version in `package.json`.

The Release workflow (`.github/workflows/release.yml`) then builds the universal Mac DMG, the `.deb` and the `.rpm`, installs the Linux packages on Debian, Ubuntu and Fedora (`scripts/install-check.sh`), and publishes the release with `.github/release-notes.md`.

Running the workflow by hand only builds the installers, as workflow artifacts; it publishes nothing.
