import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Every Style Bible / worlds action the screen can send must be on the Rust command's allow-list,
// otherwise the call is refused and the screen swallows the error (the Characters list in worlds once went missing this way).
describe("stylebible actions", () => {
  const rust = readFileSync("src-tauri/src/lib.rs", "utf8");
  const api = readFileSync("src/api.ts", "utf8");
  const allowed = new Set((rust.match(/async fn stylebible[\s\S]*?const ACTIONS: \[&str; \d+\] = \[([^\]]*)\]/)?.[1] ?? "").match(/"[a-z_]+"/g)?.map((x) => x.slice(1, -1)));

  it("finds the allow-list", () => { expect(allowed.size).toBeGreaterThan(5); });

  it("allows every action the screen calls", () => {
    const used = new Set<string>();
    for (const m of api.matchAll(/invoke<[^>]*(?:>[^>]*)*?>\("stylebible",\s*\{\s*dir,\s*action(?:,|:\s*"([a-z_]+)")/g)) if (m[1]) used.add(m[1]);
    for (const m of api.matchAll(/(?:stylebible|worlds):\s*\(dir: string, action: ([^,)]+)/g)) for (const a of m[1].match(/"[a-z_]+"/g) ?? []) used.add(a.slice(1, -1));
    expect(used.size).toBeGreaterThan(5);
    for (const a of used) expect(allowed.has(a), `"${a}" is not allowed in the stylebible command`).toBe(true);
  });
});
