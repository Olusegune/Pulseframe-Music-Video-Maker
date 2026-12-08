# App updates

Installed copies can download and install a newer release. This needs a signing key that only the owner holds. It is separate from, and does not replace, a code-signing certificate (docs/CODE_SIGNING.md).

## Once

1. Run `powershell -ExecutionPolicy Bypass -File scripts/make-update-key.ps1` and choose a password.
2. Add the two GitHub secrets it names, and commit the change to `src-tauri/tauri.conf.json`.
3. Back up the key and password somewhere safe. If they are lost, installed copies cannot be updated and users must download again by hand.

## Each release

1. Push a version tag (`v1.2.3`). CI builds the installers, the signed update files and `latest.json`.
2. Check the draft release, then publish it. Do not mark it as a pre-release: installed copies only see published, normal releases.

Copies built before the key was added cannot update themselves; their users install the next version by hand once.
