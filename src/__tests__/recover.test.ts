import { beforeEach, describe, expect, it, vi } from "vitest";
import { ask } from "@tauri-apps/plugin-dialog";
import { api } from "../api";
import { offerRecovery } from "../recover";

vi.mock("@tauri-apps/plugin-dialog", () => ({ ask: vi.fn() }));
vi.mock("../api", () => ({ api: { recoverProject: vi.fn() } }));

const recover = vi.mocked(api.recoverProject);

describe("offering to restore a project that lost its project file", () => {
  beforeEach(() => { vi.mocked(ask).mockReset(); recover.mockReset(); });

  it("says nothing when there is no usable backup", async () => {
    recover.mockResolvedValue({ available: false });
    expect(await offerRecovery("C:/x/Film.pulseframe")).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });

  it("changes nothing unless the person says yes", async () => {
    recover.mockResolvedValue({ available: true, at: 1797111000, files: 3 });
    vi.mocked(ask).mockResolvedValue(false);
    expect(await offerRecovery("C:/x/Film.pulseframe")).toBe(false);
    expect(recover).toHaveBeenCalledTimes(1);
    expect(recover).toHaveBeenCalledWith("C:/x/Film.pulseframe", false);
  });

  it("restores after a yes", async () => {
    recover.mockResolvedValue({ available: true, at: 1797111000, files: 1 });
    vi.mocked(ask).mockResolvedValue(true);
    expect(await offerRecovery("C:/x")).toBe(true);
    expect(recover).toHaveBeenLastCalledWith("C:/x", true);
  });
});
