// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor, within } from "@testing-library/react";

const dir = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id.replace(/-/g, " "), region: "Africa", origin: `Origin of ${id}`, tags: ["joyful"], genres: ["afrobeats"], bpm: [90, 120] as [number, number], energy: "mid",
  summary: `Summary of ${id}`, camera: `Camera for ${id}`, light: `Light for ${id}`, palette: ["amber", "teal"], editing: `Editing for ${id}`, movement: `Movement for ${id}`, design: `Design for ${id}`,
  look: "live-action", acting: "natural", avoid: "", respect: "", ...over });
const many = Array.from({ length: 11 }, (_, i) => dir(`africa-${String(i + 1).padStart(2, "0")}`));
const library = [...many, dir("paris-noir", { region: "Europe", tags: ["dark", "romantic"], genres: ["jazz"], energy: "low", look: "painterly", respect: "Show a real, modern city." }),
  dir("seoul-pop", { region: "Asia", tags: ["energetic"], genres: ["k-pop"], energy: "high" })];
let custom: ReturnType<typeof dir>[] = [];
let extra: ReturnType<typeof dir>[] = [];
const directionLibrary = vi.fn(async (action: string, _dir: string | null, data: Record<string, unknown> = {}) => {
  if (action === "list") return { directions: [...library, ...extra, ...custom], current: "seoul-pop" };
  if (action === "match") return { matches: [{ id: "paris-noir", score: 9, why: ["mood"] }, { id: "africa-01", score: 4, why: [] }], song: { bpm: 92, energy: "mid", moods: ["Dreamlike"] } };
  if (action === "apply") return { name: String(data.id), changed: ["look"] };
  if (action === "save") { custom = [...custom, dir(`my-${String(data.name).toLowerCase().replace(/[^a-z]+/g, "-")}`, { name: String(data.name), region: "My directions", custom: true })]; return { saved: "x" }; }
  if (action === "delete") { custom = []; return {}; }
  return {};
});
vi.mock("../../api", () => ({ api: { directionLibrary, mock: false }, errorText: (e: unknown) => (e instanceof Error ? e.message : String(e)) }));
const { DirectionLibrarySheet, filterDirections, pageOf, countText } = await import("../../DirectionLibrary");
afterEach(() => { cleanup(); directionLibrary.mockClear(); custom = []; extra = []; });
const view = async (onApplied = vi.fn()) => { render(<DirectionLibrarySheet dir="/p" onClose={() => {}} onApplied={onApplied} />); await screen.findByText("paris noir"); return onApplied; };
const names = () => [...document.querySelectorAll(".dlx-card b")].map((b) => b.textContent);

describe("Direction Library helpers", () => {
  it("filters by mood, genre, visual style and energy, all at once", () => {
    const l = [dir("a"), dir("b", { tags: ["dark"], genres: ["jazz"], look: "anime", energy: "high" })] as never[];
    expect(filterDirections(l, { mood: "", genre: "", style: "", energy: "" })).toHaveLength(2);
    expect(filterDirections(l, { mood: "dark", genre: "", style: "", energy: "" }).map((d: { id: string }) => d.id)).toEqual(["b"]);
    expect(filterDirections(l, { mood: "", genre: "afrobeats", style: "", energy: "" }).map((d: { id: string }) => d.id)).toEqual(["a"]);
    expect(filterDirections(l, { mood: "dark", genre: "jazz", style: "anime", energy: "high" })).toHaveLength(1);
    expect(filterDirections(l, { mood: "dark", genre: "afrobeats", style: "", energy: "" })).toHaveLength(0);
  });
  it("pages a list and keeps the page inside the range", () => {
    const l = Array.from({ length: 20 }, (_, i) => i);
    expect(pageOf(l, 1)).toEqual({ items: [0, 1, 2, 3, 4, 5, 6, 7], page: 1, pages: 3 });
    expect(pageOf(l, 3).items).toEqual([16, 17, 18, 19]);
    expect(pageOf(l, 9).page).toBe(3);
    expect(pageOf([], 1)).toEqual({ items: [], page: 1, pages: 1 });
    expect(countText(1)).toBe("1 direction found");
    expect(countText(24)).toBe("24 directions found");
  });
});

describe("Direction Library", () => {
  it("opens on the directions that fit the song, with the song, a count from the library, and a palette for a direction with no picture", async () => {
    await view();
    expect(screen.getByText(/This song: 92 BPM/)).toBeTruthy();
    expect(names()).toEqual(["paris noir", "africa 01"]);
    expect(screen.getByText("2 directions found")).toBeTruthy();
    expect(document.querySelector(".dlx-pic")?.getAttribute("data-art")).toBe("palette");
    expect(screen.getByText("Fits your song")).toBeTruthy();
  });
  it("shows every direction eight to a page, and turns the pages", async () => {
    await view();
    fireEvent.click(screen.getByRole("tab", { name: "All" }));
    expect(screen.getByText("13 directions found")).toBeTruthy();
    expect(names()).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    expect(names()).toEqual(["africa 09", "africa 10", "africa 11", "paris noir", "seoul pop"]);
    expect(screen.getByRole("button", { name: "Page 2" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: "Next page" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("tab", { name: "Europe" }));
    expect(names()).toEqual(["paris noir"]);                       // a new region starts at page 1
    expect(screen.queryByRole("navigation", { name: "Pages" })).toBeNull();
  });
  it("filters by mood, genre, visual style and energy, and goes back to the first page", async () => {
    await view();
    fireEvent.click(screen.getByRole("tab", { name: "All" }));
    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Energy" }), { target: { value: "high" } });
    expect(names()).toEqual(["seoul pop"]);
    fireEvent.change(screen.getByRole("combobox", { name: "Energy" }), { target: { value: "" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Visual style" }), { target: { value: "painterly" } });
    expect(names()).toEqual(["paris noir"]);
    fireEvent.change(screen.getByRole("combobox", { name: "Visual style" }), { target: { value: "" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Mood" }), { target: { value: "romantic" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Genre" }), { target: { value: "k-pop" } });
    expect(screen.getByText("No directions match.")).toBeTruthy();
    expect(screen.getByText("0 directions found")).toBeTruthy();
  });
  it("searches, and the match button returns to the directions that fit the song", async () => {
    await view();
    fireEvent.click(screen.getByRole("tab", { name: "All" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search directions" }), { target: { value: "origin of seoul" } });
    expect(names()).toEqual(["seoul pop"]);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search directions" }), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /Match directions to my song/ }));
    expect(screen.getByRole("tab", { name: "Best for this song" }).getAttribute("aria-selected")).toBe("true");
    expect(names()).toEqual(["paris noir", "africa 01"]);
  });
  it("shows the director's brief, palette, notes and respect note of the chosen direction, in the grid and in the list", async () => {
    await view();
    fireEvent.click(screen.getByRole("button", { name: /paris noir/ }));
    const panel = screen.getByRole("complementary", { name: "Direction details" });
    const brief = within(panel).getByRole("region", { name: "Director's brief" });
    for (const t of ["Camera for paris-noir", "Light for paris-noir", "Editing for paris-noir", "Movement for paris-noir", "Design for paris-noir"]) expect(within(brief).getByText(t)).toBeTruthy();
    expect(within(panel).getAllByRole("listitem")).toHaveLength(2);
    expect(within(panel).getByText(/Show a real, modern city/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "List" }));
    expect(document.querySelector(".dlx-grid")?.className).toContain("list");
    expect(screen.getByRole("button", { name: /paris noir/ }).getAttribute("aria-pressed")).toBe("true");
  });
  it("applies the chosen parts, and says what changed", async () => {
    const onApplied = await view();
    fireEvent.click(screen.getByRole("button", { name: /paris noir/ }));
    fireEvent.click(screen.getByText(/What to apply/));
    fireEvent.click(screen.getByRole("checkbox", { name: /^Look$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Apply this direction" }));
    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(1));
    expect(directionLibrary).toHaveBeenCalledWith("apply", "/p", { id: "paris-noir", parts: ["brief", "bible", "acting"], overwrite: false });
    expect(await screen.findByText(/applied: look/)).toBeTruthy();
  });
  it("keeps a copy of a built-in direction in My directions, and your own can be deleted", async () => {
    await view();
    fireEvent.click(screen.getByRole("button", { name: /paris noir/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save to my library" }));
    expect(await screen.findByText(/A copy of paris noir is in My directions/)).toBeTruthy();
    const call = directionLibrary.mock.calls.find((c) => c[0] === "save")!;
    expect(call[2]).toMatchObject({ name: "paris noir (mine)", summary: "Summary of paris-noir", palette: ["amber", "teal"], energy: "low", look: "painterly" });
    fireEvent.click(await screen.findByRole("tab", { name: "My directions" }));
    fireEvent.click(await screen.findByRole("button", { name: /paris noir \(mine\)/ }));
    expect(screen.queryByRole("button", { name: "Save to my library" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(directionLibrary).toHaveBeenCalledWith("delete", null, { id: "my-paris-noir-mine-" }));
  });
  it("saves your own direction from the form", async () => {
    await view();
    fireEvent.click(screen.getByRole("button", { name: /Save my own/ }));
    expect(screen.getByText("Save my own direction")).toBeTruthy();
  });
  it("shows a picture for a built-in direction that has one, in its card and large in the panel, and a palette for one held back, your own or one without art", async () => {
    extra = [dir("lagos-nights", { name: "Lagos Nights" }), dir("aboriginal-country", { name: "Country and Sky", palette: ["ochre", "indigo"] }), dir("brand-new-direction", { name: "Brand new" })];
    await view();
    fireEvent.click(screen.getByRole("tab", { name: "All" }));
    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    const lagos = screen.getByRole("button", { name: /Lagos Nights/ });
    expect(lagos.querySelector(".dlx-pic")?.getAttribute("data-art")).toBe("picture");
    expect(lagos.querySelector("img")?.getAttribute("src")).toMatch(/direction-library\/presets\/lagos-nights\.webp$/);
    expect(lagos.querySelector("img")?.getAttribute("loading")).toBe("lazy");
    for (const n of [/Country and Sky/, /Brand new/]) expect(screen.getByRole("button", { name: n }).querySelector(".dlx-pic")?.getAttribute("data-art")).toBe("palette");
    fireEvent.click(lagos);
    const panel = screen.getByRole("complementary", { name: "Direction details" });
    expect(panel.querySelector(".dlx-hero img")?.getAttribute("src")).toMatch(/lagos-nights\.webp$/);
    expect(within(panel).getByText(/Illustrative concept, not a depiction or a reference/)).toBeTruthy();
    fireEvent.error(panel.querySelector(".dlx-hero img") as HTMLElement);       // a missing file falls back to the palette
    expect(panel.querySelector(".dlx-hero")?.getAttribute("data-art")).toBe("palette");
    fireEvent.click(screen.getByRole("button", { name: /Country and Sky/ }));
    expect(panel.querySelector(".dlx-hero")?.getAttribute("data-art")).toBe("palette");
    expect(directionLibrary.mock.calls.some((c) => c[0] === "apply")).toBe(false);   // choosing a card never applies it
  });
});
