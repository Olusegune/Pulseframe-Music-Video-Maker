# App updates

Installed copies can download and install a newer release. This needs a signing key that only the owner holds. It is separate from, and does not replace, a code-signing certificate (docs/CODE_SIGNING.md).

## The key

Made on 2026-12-30: `%USERPROFILE%\.tauri\pulseframe-update.key`, no password; its public half is in `src-tauri/tauri.conf.json`. Never commit it. Back it up privately: if it is lost, installed copies cannot be updated and users must download again by hand.

GitHub builds sign updates only when the repository secret `TAURI_SIGNING_PRIVATE_KEY` holds the key. Without it, build on the owner's computer and attach the setup file, its `.sig` and `latest.json` to the release. The signature belongs to that exact file, so replace the setup file GitHub built.

## Each release

1. Push a version tag (`v1.2.3`). CI builds the installers, the signed update files and `latest.json`.
2. Check the draft release, then publish it. Do not mark it as a pre-release: installed copies only see published, normal releases.

Copies built before the key was added cannot update themselves; their users install the next version by hand once.
