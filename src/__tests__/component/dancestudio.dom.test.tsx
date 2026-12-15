// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import { DANCE_ART } from "../../danceArt";

const IDS = [...DANCE_ART];
const traditions = IDS.map((id, i) => ({ id, name: `Tradition ${id}`, region: "r", bpm: [80, 120], feel: `Feel of ${id}`, note: `Note on ${id}`, moves: 3 + (i % 3) }));
const mv = (id: string, tradition: string, over: Record<string, unknown> = {}) => ({ id, name: id.replace(/-/g, " "), tradition, bpm: [95, 118], energy: 7, counts: "8", start_pose: "Start pose text", motion: `Motion of ${id}`, end_pose: "End pose text", note: "", tags: [], confidence: "known", restricted: false, mode: "both", ...over });
const library = [mv("shaku-shaku", "afrobeats", { energy: 7, mode: "both" }), mv("gwara-gwara", "amapiano-sa", { energy: 2, mode: "solo" }), mv("future-move", "latin"), mv("bata-step", "nigerian-traditional", { restricted: true }), mv("my-spin", "afrobeats", { custom: true, confidence: "yours" })];
let refs: Record<string, { file: string; note: string; added: number }[]> = {};
let failPlan = 0;
const moves = vi.fn(async (_dir: string, action: string, data: Record<string, unknown> = {}) => {
  if (action === "search") {
    const q = String(data.query ?? "").toLowerCase();
    return { moves: library.filter((m) => (!data.tradition || m.tradition === data.tradition) && (data.restricted || !m.restricted) && (!q || m.name.includes(q))), traditions, refs };
  }
  if (action === "plan") { if (failPlan-- > 0) throw new Error("The engine stopped."); return { plan: {}, signature: { id: "shaku-shaku", name: "shaku shaku" }, shots: 5, end_poses: 2, moves_used: 3, seconds_per_8_count: 4 }; }
  if (action === "sheet") return { file: "dance_sheet.md", shots: 5, moves: 7 };
  if (action === "add_ref") { refs = { ...refs, [String(data.id)]: [{ file: "moves_refs/shaku-shaku-1.mp4", note: "", added: 1 }] }; return {}; }
  if (action === "remove_ref") { refs = {}; return {}; }
  return {};
});
const pickFile = vi.fn(async () => "C:/clips/teacher.mp4");
vi.mock("../../api", () => ({ api: { moves, mediaUrl: (p: string) => `media:${p}`, mock: false }, errorText: (e: unknown) => (e instanceof Error ? e.message : String(e)) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: pickFile }));
const { DanceStudio } = await import("../../DanceStudio");

beforeEach(() => { refs = {}; failPlan = 0; });
afterEach(() => { cleanup(); moves.mockClear(); });
const planCalls = () => moves.mock.calls.filter((c) => c[1] === "plan");
const view = async (onDesigned = vi.fn()) => { render(<DanceStudio dir="/p" onClose={() => {}} onDesigned={onDesigned} />); await screen.findByText("shaku shaku"); return onDesigned; };

describe("Dance Studio", () => {
  it("shows every tradition the library returns with its own picture, and counts from the library", async () => {
    await view();
    const rail = screen.getByRole("group", { name: /Traditions to use/ });
    for (const t of traditions) {
      const card = within(rail).getByRole("button", { name: `${t.name}, ${t.moves} moves` });
      expect(card.querySelector("img")?.getAttribute("src")).toMatch(new RegExp(`dance-studio/traditions/${t.id}\\.webp$`));
    }
    expect(screen.getByText(/4 of 63 moves shown · 16 traditions/)).toBeTruthy();   // 63 = sum of the library's own counts; the ceremonial one is hidden
  });
  it("falls back to a plain tile for a tradition with no picture, and when a picture fails to load", async () => {
    traditions.push({ id: "brand-new", name: "Brand new", region: "r", bpm: [80, 120], feel: "f", note: "n", moves: 1 });
    await view();
    const card = screen.getByRole("button", { name: "Brand new, 1 moves" });
    expect(card.querySelector("img")).toBeNull();
    expect(card.textContent).toContain("B");
    traditions.pop();
    const img = screen.getByRole("button", { name: /Tradition afrobeats, / }).querySelector("img") as HTMLImageElement;
    fireEvent.error(img);
    expect(img.style.display).toBe("none");
  });
  it("lets several traditions be picked for the design, with Auto as the empty choice", async () => {
    await view();
    const auto = screen.getByRole("button", { name: /Auto/ });
    expect(auto.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /Tradition afrobeats, / }));
    fireEvent.click(screen.getByRole("button", { name: /Tradition latin, / }));
    expect(auto.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText(/will use 2 traditions/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Design the dance for my song" }));
    await waitFor(() => expect(planCalls()).toHaveLength(1));
    expect(planCalls()[0]![2]).toEqual({ traditions: ["afrobeats", "latin"], seed: 1, signature: "", pose_to_pose: true, scope: "story" });
    fireEvent.click(auto);
    expect(screen.getByText(/Nothing chosen/)).toBeTruthy();
  });
  it("keeps the browsing filter apart from the planning picks", async () => {
    await view();
    fireEvent.click(screen.getByRole("button", { name: "Show only Tradition amapiano-sa moves" }));
    await waitFor(() => expect(moves).toHaveBeenCalledWith("/p", "search", expect.objectContaining({ tradition: "amapiano-sa" })));
    await waitFor(() => expect(screen.queryByText("shaku shaku")).toBeNull());
    expect(screen.getByText("gwara gwara")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Auto/ }).getAttribute("aria-pressed")).toBe("true");   // nothing was picked for the design
    fireEvent.click(screen.getByRole("button", { name: "show all traditions" }));
    expect(await screen.findByText("shaku shaku")).toBeTruthy();
  });
  it("searches, and an older slow answer never replaces a newer one", async () => {
    await view();
    let release: () => void = () => {};
    const slow = new Promise<void>((r) => { release = r; });
    moves.mockImplementationOnce(async () => { await slow; return { moves: [library[0]], traditions, refs }; });   // the first search is slow
    const box = screen.getByRole("searchbox", { name: "Search moves" });
    fireEvent.change(box, { target: { value: "shaku" } });
    await new Promise((r) => setTimeout(r, 260));
    fireEvent.change(box, { target: { value: "gwara" } });
    await new Promise((r) => setTimeout(r, 260));
    await waitFor(() => expect(screen.getByText("gwara gwara")).toBeTruthy());
    await act(async () => { release(); await slow; });
    expect(screen.queryByText("shaku shaku")).toBeNull();
    expect(screen.getByText("gwara gwara")).toBeTruthy();
  });
  it("hides ceremonial moves until asked, marks them reference only, and gives them no signature button", async () => {
    await view();
    expect(screen.queryByText("bata step")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: /Show ceremonial moves/ }));
    const card = (await screen.findByText("bata step")).closest("article") as HTMLElement;
    expect(within(card).getByRole("note").textContent).toMatch(/Reference only/);
    expect(within(card).queryByRole("button", { name: /signature/i })).toBeNull();
    fireEvent.click(within(card).getByRole("button", { name: /bata step/ }));
    expect(await screen.findByText(/never chosen for a design/)).toBeTruthy();
  });
  it("opens a move's inspector from the keyboard path and shows start, motion, end, cultural context and the honest picture label", async () => {
    await view();
    const card = screen.getByText("shaku shaku").closest("article") as HTMLElement;
    const main = within(card).getByRole("button", { name: /shaku shaku/ });
    main.focus(); fireEvent.click(main);
    const panel = screen.getByRole("complementary", { name: "Move details" });
    expect(within(panel).getByText("Start pose text")).toBeTruthy();
    expect(within(panel).getByText("Motion of shaku-shaku")).toBeTruthy();
    expect(within(panel).getByText("End pose text")).toBeTruthy();
    expect(within(panel).getByText(/Feel of afrobeats/)).toBeTruthy();
    expect(within(panel).getByText(/Illustrative: a draft, not verified movement/)).toBeTruthy();
    expect(main.getAttribute("aria-pressed")).toBe("true");
  });
  it("labels the picture of a move that has its own art, and falls back to an honestly labelled tradition picture for one that has none", async () => {
    await view();
    const own = screen.getByText("gwara gwara").closest("article") as HTMLElement;
    expect(within(own).getByText("Illustrative")).toBeTruthy();
    expect(own.querySelector("img")?.getAttribute("src")).toMatch(/dance-studio\/moves\/gwara-gwara\.webp$/);
    const none = screen.getByText("future move").closest("article") as HTMLElement;
    expect(within(none).getByText("Tradition art")).toBeTruthy();
    expect(none.querySelector("img")?.getAttribute("src")).toMatch(/dance-studio\/traditions\/latin\.webp$/);
    fireEvent.click(within(none).getByRole("button", { name: /future move/ }));
    expect(screen.getByText("Illustration of the tradition, not of this move")).toBeTruthy();
  });
  it("offers a motion study only for a move that has one, plays it only when asked, and stops it when the selection changes", async () => {
    await view();
    const pick = (n: string) => fireEvent.click(within(screen.getByText(n).closest("article") as HTMLElement).getByRole("button", { name: new RegExp(n) }));
    pick("gwara gwara");
    expect(screen.queryByRole("button", { name: /motion study/ })).toBeNull();     // no preview, no play button
    pick("shaku shaku");
    const panel = screen.getByRole("complementary", { name: "Move details" });
    expect(panel.querySelector('img[src$=".gif"]')).toBeNull();                      // nothing animates until asked
    fireEvent.click(screen.getByRole("button", { name: "Play a motion study" }));
    expect(panel.querySelector('img[src$="shaku-shaku.gif"]')).toBeTruthy();
    expect(screen.getByText(/not a verified routine and not timed to your song/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Stop the motion study" }));
    expect(panel.querySelector('img[src$=".gif"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Play a motion study" }));
    pick("gwara gwara");
    expect(panel.querySelector('img[src$=".gif"]')).toBeNull();                      // selecting another move stopped it
    pick("shaku shaku");
    expect(panel.querySelector('img[src$=".gif"]')).toBeNull();
  });
  it("keeps the motion study off when the system asks for reduced motion", async () => {
    const had = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }) as unknown as MediaQueryList);
    await view();
    fireEvent.click(within(screen.getByText("shaku shaku").closest("article") as HTMLElement).getByRole("button", { name: /shaku shaku/ }));
    expect(screen.queryByRole("button", { name: "Play a motion study" })).toBeNull();
    expect(screen.getByText(/asks for reduced motion/)).toBeTruthy();
    window.matchMedia = had;
  });
  it("never shows a built-in picture on a move you added or corrected", async () => {
    await view();
    const card = screen.getByText("my spin").closest("article") as HTMLElement;
    expect(card.querySelector("img")).toBeNull();
    expect(within(card).queryByText("Tradition art")).toBeNull();
    fireEvent.click(within(card).getByRole("button", { name: /my spin/ }));
    const panel = screen.getByRole("complementary", { name: "Move details" });
    expect(panel.querySelector("img")).toBeNull();
    expect(within(panel).getByRole("button", { name: "Remove my version" })).toBeTruthy();
  });
  it("sets a signature, can clear it, passes it and the scope and pose settings to the design, and retries after a failure", async () => {
    await view();
    const card = screen.getByText("gwara gwara").closest("article") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: "Make signature" }));
    expect(screen.getByText(/Signature:/).textContent).toContain("gwara gwara");
    fireEvent.click(screen.getByRole("radio", { name: "Every shot" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /pose to pose/ }));
    failPlan = 1;
    const go = screen.getByRole("button", { name: "Design the dance for my song" });
    fireEvent.click(go);
    expect((await screen.findByRole("alert")).textContent).toContain("The engine stopped.");
    expect(go.hasAttribute("disabled")).toBe(false);   // not stuck busy
    fireEvent.click(go);
    expect(await screen.findByText(/Designed 5 shots with 3 different moves/)).toBeTruthy();
    expect(planCalls()[1]![2]).toEqual({ traditions: [], seed: 1, signature: "gwara-gwara", pose_to_pose: false, scope: "all" });
    fireEvent.click(screen.getByRole("button", { name: "Try different moves" }));
    await waitFor(() => expect(planCalls()).toHaveLength(3));
    expect((planCalls()[2]![2] as { seed: number }).seed).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: "choose automatically" }));
    expect(screen.queryByText(/Signature:/)).toBeNull();
  });
  it("tells the project a design was made, writes the 8-count sheet, and adds a move", async () => {
    const onDesigned = await view();
    fireEvent.click(screen.getByRole("button", { name: "Design the dance for my song" }));
    await waitFor(() => expect(onDesigned).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Write the 8-count sheet" }));
    expect(await screen.findByText(/Saved dance_sheet.md in the project folder: 7 moves in 5 shots/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Add a move" })[0]!);
    fireEvent.change(screen.getByLabelText("Move name"), { target: { value: "Twist" } });
    fireEvent.change(screen.getByLabelText("What the body does"), { target: { value: "Twists" } });
    fireEvent.click(screen.getByRole("button", { name: "Save move" }));
    await waitFor(() => expect(moves).toHaveBeenCalledWith("/p", "add", expect.objectContaining({ name: "Twist", motion: "Twists" })));
  });
  it("attaches a reference clip, plays it only when asked, and removes it", async () => {
    await view();
    fireEvent.click(within(screen.getByText("shaku shaku").closest("article") as HTMLElement).getByRole("button", { name: /shaku shaku/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Attach a reference clip" }));
    await waitFor(() => expect(moves).toHaveBeenCalledWith("/p", "add_ref", { id: "shaku-shaku", file: "C:/clips/teacher.mp4", note: "" }));
    const video = (await screen.findByLabelText(/Reference clip shaku-shaku-1.mp4/)) as HTMLVideoElement;
    expect(video.getAttribute("src")).toBe("media:/p/moves_refs/shaku-shaku-1.mp4");
    expect(video.getAttribute("preload")).toBe("none");
    expect(video.hasAttribute("autoplay")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Remove moves_refs/ }));
    await waitFor(() => expect(screen.queryByLabelText(/Reference clip shaku/)).toBeNull());
  });
  it("narrows the list by energy and by who it suits, shows how many are left, and leaves the design's picks alone", async () => {
    await view();
    fireEvent.change(screen.getByRole("combobox", { name: "Energy" }), { target: { value: "gentle" } });
    expect(screen.getByText("gwara gwara")).toBeTruthy();
    expect(screen.queryByText("shaku shaku")).toBeNull();
    expect(screen.getByText(/1 of 63 moves shown/)).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Use" }), { target: { value: "group" } });
    expect(await screen.findByText(/No moves match/)).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Energy" }), { target: { value: "" } });
    expect(screen.getByText("shaku shaku")).toBeTruthy();   // a solo-or-group move suits a group
    expect(screen.queryByText("gwara gwara")).toBeNull();   // a solo-only move does not
    expect(screen.getByRole("button", { name: /Auto/ }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Design the dance for my song" }));
    await waitFor(() => expect(planCalls()).toHaveLength(1));
    expect(planCalls()[0]![2]).toEqual({ traditions: [], seed: 1, signature: "", pose_to_pose: true, scope: "story" });   // filters only change the list, never the design
  });
  it("switches between the grid and the list without losing the selection", async () => {
    await view();
    fireEvent.click(within(screen.getByText("shaku shaku").closest("article") as HTMLElement).getByRole("button", { name: /shaku shaku/ }));
    fireEvent.click(screen.getByRole("radio", { name: "List" }));
    expect(document.querySelector(".ds-list.list")).toBeTruthy();
    expect(within(screen.getByRole("complementary", { name: "Move details" })).getByText("Start pose text")).toBeTruthy();
  });
});
