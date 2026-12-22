Typing practice from your own books. Download the installer for your computer below.

## Mac (macOS 13 or later, Apple silicon and Intel)

1. Download `Pagewright_VERSION_universal.dmg`, open it and drag Pagewright to Applications.
2. This build isn't signed by Apple yet, so the first time you open Pagewright, macOS says it can't verify it. Click **Done**, then open **System Settings › Privacy & Security**, scroll down and click **Open Anyway** next to Pagewright. You only need to do this once.

## Windows (10 or 11, 64-bit)

1. Download `Pagewright_VERSION_x64-setup.exe`. If your browser says the file isn't commonly downloaded, choose to keep it.
2. Open it. This build isn't signed yet, so Windows says **Windows protected your PC**. Click **More info**, then **Run anyway**.

If there is no **Run anyway**, Smart App Control is on, and it doesn't allow unsigned apps: see [the README](https://github.com/OWNER_REPO/blob/TAG/README.md#windows).

## Debian, Ubuntu and Pop!\_OS (64-bit Intel/AMD)

Download `Pagewright_VERSION_amd64.deb` and double-click it to install it with your software store, or run this in a terminal from the download folder:

```sh
sudo apt install ./Pagewright_VERSION_amd64.deb
```

Works on Debian 12 or later, Ubuntu 22.04 or later and Pop!\_OS 22.04 or later.

## Fedora (64-bit Intel/AMD)

Download `Pagewright-VERSION-1.x86_64.rpm` and double-click it to install it with Software, or run this in a terminal from the download folder:

```sh
sudo dnf install ./Pagewright-VERSION-1.x86_64.rpm
```

Works on Fedora 41 or later.

A newer version installs over an older one; your settings and library are kept. With **Check for updates** on in Settings, Pagewright offers new versions and installs them itself. The `.app.tar.gz` and `latest.json` files below are for that; you don't need to download them.

## Code signing policy

The Windows setup program isn't signed yet. Pagewright is applying to SignPath Foundation, which signs open-source software for free. If it's accepted:

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- Committers and reviewers: [rathernotsay21](https://github.com/rathernotsay21), [jentran-trs](https://github.com/jentran-trs)
- Approvers: [rathernotsay21](https://github.com/rathernotsay21)

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it. [The full policy](https://github.com/OWNER_REPO#code-signing-policy) says when Pagewright goes online.

## What changed

See [CHANGELOG.md](https://github.com/OWNER_REPO/blob/TAG/CHANGELOG.md).
