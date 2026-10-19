// A stand-in for the Tauri backend, for component tests: `fake.on("key_status", () => ...)` answers a command; anything not answered returns null, like an engine that has nothing to say.
// Use with `vi.mock("@tauri-apps/api/core", () => fakeCore())` at the top of a test file (the factory is hoisted, so it must come from an import, as here).
type Handler = (args: Record<string, unknown> | undefined) => unknown;

export const fake = {
  calls: [] as { cmd: string; args?: Record<string, unknown> }[],
  handlers: new Map<string, Handler>(),
  on(cmd: string, h: Handler) { this.handlers.set(cmd, h); },
  reset() { this.calls.length = 0; this.handlers.clear(); },
  called(cmd: string) { return this.calls.filter((c) => c.cmd === cmd); },
};

export const fakeCore = () => ({
  invoke: async (cmd: string, args?: Record<string, unknown>) => { fake.calls.push({ cmd, args }); const h = fake.handlers.get(cmd); return h ? h(args) : null; },
  convertFileSrc: (p: string) => p,
});
