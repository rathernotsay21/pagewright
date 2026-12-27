# Releasing Pagewright

1. Bump the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, and add its entry to `CHANGELOG.md`.
2. Merge to `main` with CI green.
3. Tag the merge and push the tag: `git tag v<version> && git push origin v<version>`. The tag must match the version in `package.json`.

The Release workflow (`.github/workflows/release.yml`) then builds the universal Mac DMG (`scripts/mac-dmg.sh`, with the window laid out in `src-tauri/dmg`), the `.deb`, the `.rpm` and the Windows setup program, opens the Mac app (`scripts/mac-open-check.sh`), installs, opens and uninstalls the Windows one (`scripts/windows-open-check.ps1`), installs and opens the Linux packages on Debian, Ubuntu and Fedora (`scripts/install-check.sh`), and publishes the release with `.github/release-notes.md`.

The Mac app is built on an Intel Mac, because GitHub often has no Apple silicon one free. `macos-open-check` opens it on Apple silicon too, but publishing doesn't wait for that, so check its result after each release. If it was cancelled because no Mac was free, re-run it.

The same tag also runs the Snap workflow (`.github/workflows/snap.yml`), which builds the snap, installs and opens it (`scripts/snap-check.sh`), and publishes it to the Snap Store's stable channel. It is separate, so a problem with the store never holds up the GitHub release.

It also runs the Microsoft Store workflow (`.github/workflows/msix.yml`), which builds the Store package and installs, opens and uninstalls it (`scripts/windows-msix-check.ps1`), but doesn't send it to the Store: see [Microsoft Store](#microsoft-store).

Running the Release workflow by hand only builds the installers, as workflow artifacts; it publishes nothing.

## Website

The page at https://rathernotsay21.github.io/pagewright/ is `site/`, put together by `scripts/site.ts`, which fills in the newest release's download links and copies in the covers, fonts and icons the app already has, and the typing engine (`src/lib/engine`) that the paragraph visitors can type runs on. The Website workflow (`.github/workflows/website.yml`) publishes it when one of those files changes on `main`, and the Release workflow starts it after each release. If the page still offers an older version, run the Website workflow by hand.

To change that paragraph, edit it in `site/index.html`, with the book and chapter above it. `site/app.webp` is a picture of the real app, 1000 by 700 with Alice open: take it again when the typing screen changes.

The install steps are in `README.md`, `.github/release-notes.md` and `site/index.html`: change them together. Publishing needs Settings > Pages > Source set to "GitHub Actions".

To see the page while changing it, with sample download links:

```sh
node scripts/site.ts dist-site && npx vite preview site --outDir ../dist-site
```

## Snap Store

Publishing needs the repository secret `SNAPCRAFT_STORE_CREDENTIALS`; without it the workflow builds and checks the snap but doesn't publish. To make or renew it, on a computer with `snapcraft`:

```sh
snapcraft export-login --snaps=pagewright --acls=package_access,package_push,package_update,package_release snap-login.txt
gh secret set SNAPCRAFT_STORE_CREDENTIALS --repo rathernotsay21/pagewright < snap-login.txt
rm snap-login.txt
```

The login expires (after a year, unless `--expires` says otherwise): make a new one when publishing is refused. The store holds a snap for manual review when its permissions in `snap/snapcraft.yaml` change, and the publish job then fails. Once a reviewer has allowed it, run all jobs of that tag's Snap workflow again to upload a fresh copy.

## Microsoft Store

The app is [Pagewright Typing](https://apps.microsoft.com/detail/9MXKBJP1NKL6) there (Store ID 9MXKBJP1NKL6). To send a version to the Store:

1. Open the tag's run of the Microsoft Store workflow, download `pagewright-microsoft-store` under **Artifacts**, and unzip it.
2. In [Partner Center](https://partner.microsoft.com/dashboard), open Pagewright Typing, start an update, and replace the package under **Packages** with the `.msix`.
3. Submit it. Microsoft reviews it, signs it and publishes it.

The package isn't signed, so it can't be installed by double-clicking it. The Store signs it.

The names and publisher in `src-tauri/windows/store/AppxManifest.xml` come from Partner Center's Product identity page, and the upload is refused if they differ. The package's version is the app's with one added to the first number (0.6.35 is 1.6.35.0), because the Store refuses versions that start with 0.

The Store needs a privacy policy: `PRIVACY.md`. Change it when what Pagewright keeps or sends changes.

## Updates

Installed copies find new versions through `latest.json`, which the workflow writes from the signed update files (`scripts/update-files.ts`) and attaches to each release. Its notes are the version's `CHANGELOG.md` entry, so the entry must exist before tagging.

The update files are signed with the release key: the repository secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. The app trusts only the matching public key in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`), and each build checks its signatures against that key, so a mismatched key fails the build instead of shipping updates nobody can install. Keep the private key and its password backed up: if they are lost, copies already installed can't take another update until they are reinstalled by hand with a new key.

This is separate from Windows code signing, which the setup program doesn't have. The steps past Windows' warning are in `README.md`, `.github/release-notes.md` and `site/index.html`: change them together.

Signing updates is switched on only for release builds (`--config src-tauri/tauri.updater.conf.json`), so `npm run tauri build` works without the key.
