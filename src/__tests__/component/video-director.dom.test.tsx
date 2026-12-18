// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VideoDirector } from "../../VideoDirector";
import { api } from "../../api";

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

const direct = {
  aspect: "21:9", flagged: 1, caps_checked: ["2026-12-18"],
  shots: [
    { shot: "S01-01", scene: 1, kinds: ["close-up"], seconds: 6, best: { label: "Kling", provider: "kie", model: "k" }, current: { label: "HappyHorse 1.1", provider: "fal", model: "h" }, changes_model: true,
      current_hard: [], current_soft: ["takes no reference pictures: 2 would be left out (Sege, Amara); the start picture has to carry the look"], options: 2 },
    { shot: "S01-02", scene: 1, kinds: ["standard"], seconds: 4, best: null, current: null, changes_model: false, current_hard: [], current_soft: [], options: 3 }],
  not_connected: [{ label: "Muse Video 2", provider: "meta", note: "Not connected in this app." }],
};

describe("the Video Director", () => {
  it("names what the model in use leaves out, offers a better fit without switching, and lists what is not connected", async () => {
    vi.spyOn(api, "keyStatus").mockResolvedValue({ kie: true, fal: false, google: true } as never);
    const run = vi.spyOn(api, "advisor").mockResolvedValue(direct as never);
    render(<VideoDirector dir="C:/film" />);
    expect(await screen.findByText(/would be left out \(Sege, Amara\)/)).toBeTruthy();
    expect(screen.getByText(/Your model stays until you change it/)).toBeTruthy();
    expect(screen.getByText("Muse Video 2")).toBeTruthy();
    expect(screen.queryByText("S01-02")).toBeNull();                       // a shot with nothing left out is not listed
    expect(run).toHaveBeenCalledWith("C:/film", "direct", { providers: ["kie", "google"] });   // the engine has no keys: the app says which providers are connected
    expect(run).toHaveBeenCalledTimes(1);                                  // read once; nothing is written or applied
  });

  it("compares the models for one shot, marking a preview, a missing key and a shot a model cannot do", async () => {
    vi.spyOn(api, "keyStatus").mockResolvedValue({ kie: true } as never);
    const run = vi.spyOn(api, "advisor").mockImplementation(((_d: string, action: string) => Promise.resolve(action === "direct" ? direct : {
      shot: "S01-01", best: null, changes_model: false, not_connected: [{ label: "Muse Video 2", usd: 0.48, price_basis: "documented", would_help: ["takes all 2 of this shot's reference pictures"], why_not: "Needs its own key." }],
      models: [
        { label: "Kling 4.5 Preview", provider: "fal", model: "k45", preview: true, key: true, documented: true, usd: 1.18, price_basis: "listed", hard: [], soft: ["takes no reference pictures: 2 would be left out"], unknown: [], current: false, fits: true },
        { label: "Cheap", provider: "kie", model: "c", preview: false, key: false, documented: false, usd: 0.3, price_basis: "charged", hard: ["takes no end picture"], soft: [], unknown: [], current: true, fits: false }] })) as never);
    render(<VideoDirector dir="C:/film" />);
    fireEvent.click(await screen.findByRole("button", { name: "Compare the models" }));
    expect(await screen.findByText(/in use/)).toBeTruthy();
    expect(screen.getByText(/preview/)).toBeTruthy();
    expect(screen.getByText(/no key/)).toBeTruthy();
    expect(screen.getByText(/Cannot do this shot: takes no end picture/)).toBeTruthy();
    expect(screen.getByText(/No provider documentation recorded/)).toBeTruthy();
    expect(screen.getByText(/Muse Video 2 is not connected, so it cannot be used yet/)).toBeTruthy();
    expect(run).toHaveBeenCalledWith("C:/film", "director_shot", { shot: "S01-01", providers: ["kie"] });
  });

  it("says plainly when nothing is left out, and shows nothing when the engine has no answer", async () => {
    vi.spyOn(api, "advisor").mockResolvedValue({ ...direct, flagged: 0, shots: [direct.shots[1]] } as never);
    const { unmount } = render(<VideoDirector dir="C:/film" />);
    expect(await screen.findByText(/can take everything each shot asks of it/)).toBeTruthy();
    unmount();
    vi.spyOn(api, "advisor").mockRejectedValue(new Error("no engine"));
    const { container } = render(<VideoDirector dir="C:/film" />);
    await Promise.resolve();
    expect(container.innerHTML).toBe("");
  });
});
