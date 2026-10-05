R = r"C:\Users\eduni\code\pulseframe"
OLD, NEW = "1.14.0", "1.14.1"


def edit(rel, fn):
    p = R + "\\" + rel
    s = open(p, encoding="utf-8", newline="").read()
    nl = "\r\n" if "\r\n" in s else "\n"
    t = fn(s.replace("\r\n", "\n"))
    assert t != s.replace("\r\n", "\n"), rel
    open(p, "w", encoding="utf-8", newline="").write(t.replace("\n", nl))
    print("bumped", rel)


edit("package.json", lambda s: s.replace(f'"version": "{OLD}"', f'"version": "{NEW}"', 1))
edit("package-lock.json", lambda s: s.replace(f'"version": "{OLD}"', f'"version": "{NEW}"', 2))
edit(r"src-tauri\tauri.conf.json", lambda s: s.replace(f'"version": "{OLD}"', f'"version": "{NEW}"', 1))
edit(r"src-tauri\Cargo.toml", lambda s: s.replace(f'version = "{OLD}"', f'version = "{NEW}"', 1))
edit(r"src-tauri\Cargo.lock", lambda s: s.replace(f'name = "pulseframe"\nversion = "{OLD}"', f'name = "pulseframe"\nversion = "{NEW}"', 1))
