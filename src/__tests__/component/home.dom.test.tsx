// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

const dialogOpen = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: dialogOpen }));
vi.mock("../../LivingWave", () => ({ LivingWave: () => <div data-testid="wave" /> }));
vi.mock("../../Updates", () => ({ UpdatePill: () => null }));
vi.mock("../../ProducerImport", () => ({ ProducerImport: () => <div>import sheet</div> }));
vi.mock("../../SongMaker", () => ({ SongMaker: () => <div>song maker</div> }));

import { Home } from "../../Home";

const DAY = 86400, now = () => Math.floor(Date.now() / 1000);
const project = (title: string, ago: number, state = "directed", dir = `C:\\p\\${title}`) => ({ title, dir, modified: now() - ago, state, song: "a.wav" });

const props = () => ({ onSong: vi.fn(), onNew: vi.fn(), onProduce: vi.fn(), onOpen: vi.fn(), onShow: vi.fn(), onChooseProject: vi.fn(), onSettings: vi.fn(), onHelp: vi.fn(), onSample: vi.fn() });

beforeEach(() => { fake.reset(); dialogOpen.mockReset(); fake.on("hidden_count", () => 0); });
afterEach(cleanup);

describe("Home on a first visit", () => {
  it("offers two clear ways in and the free sample, and no project list", async () => {
    fake.on("list_projects", () => []);
    const p = props();
    const user = userEvent.setup();
    render(<Home {...p} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/DIRECT MUSIC\s*INTO MOTION/);
    expect(screen.queryByText("Continue where you left off")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Create from song/ }));
    expect(p.onProduce).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /New project/ }));
    expect(p.onNew).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Try the free sample project/ }));
    expect(p.onSample).toHaveBeenCalled();
  });

  it("clicking the drop area opens the file picker and passes the chosen song on", async () => {
    fake.on("list_projects", () => []);
    dialogOpen.mockResolvedValue("C:\\Music\\song.mp3");
    const p = props();
    const user = userEvent.setup();
    render(<Home {...p} />);
    await user.click(screen.getByRole("button", { name: /Drop a song here/ }));
    await waitFor(() => expect(p.onSong).toHaveBeenCalledWith("C:\\Music\\song.mp3"));
  });

  it("does nothing when the picker is closed without a choice", async () => {
    fake.on("list_projects", () => []);
    dialogOpen.mockResolvedValue(null);
    const p = props();
    const user = userEvent.setup();
    render(<Home {...p} />);
    await user.click(screen.getByRole("button", { name: /Drop a song here/ }));
    await waitFor(() => expect(dialogOpen).toHaveBeenCalled());
    expect(p.onSong).not.toHaveBeenCalled();
  });
});

describe("Home with projects", () => {
  it("leads with the latest project, whatever order the list comes in, and carries on from it", async () => {
    fake.on("list_projects", () => [project("Older one", 10 * DAY), project("Newest one", 0), project("Middle one", 2 * DAY, "analyzed")]);
    const p = props();
    const user = userEvent.setup();
    render(<Home {...p} />);
    const cont = await screen.findByRole("region", { name: "Continue where you left off" });
    expect(within(cont).getByRole("heading", { name: "Newest one" })).toBeInTheDocument();
    expect(within(cont).getByText("Today")).toBeInTheDocument();
    expect(within(cont).getByText(/Next: keyframes, video, then export/)).toBeInTheDocument();
    await user.click(within(cont).getByRole("button", { name: "Continue" }));
    expect(p.onOpen).toHaveBeenCalledWith("C:\\p\\Newest one");
    // the others are cards under "Earlier projects", newest first
    const cards = screen.getAllByRole("button", { name: /Older one|Middle one/ }).filter((b) => b.classList.contains("project-card"));
    expect(cards.map((c) => c.querySelector(".t")?.textContent)).toEqual(["Middle one", "Older one"]);
    expect(screen.getByText("Earlier projects")).toBeInTheDocument();
  });

  it("says plainly when a project's song was never fully listened to", async () => {
    fake.on("list_projects", () => [project("A", 100), project("B", DAY, "analyzing")]);
    render(<Home {...props()} />);
    expect(await screen.findByText("Song not mapped yet")).toBeInTheDocument();
    expect(screen.queryByText("Listening…")).not.toBeInTheDocument();
  });

  it("removes a project from Recent without touching the project, after asking the engine", async () => {
    fake.on("list_projects", () => [project("A", 100), project("B", DAY)]);
    fake.on("recents", () => ({ hidden: 1 }));
    const user = userEvent.setup();
    render(<Home {...props()} />);
    await user.click(await screen.findByRole("button", { name: "Remove B from Recent" }));
    await waitFor(() => expect(fake.called("recents")).toHaveLength(1));
    expect(fake.called("recents")[0].args).toEqual({ action: "remove", dir: "C:\\p\\B" });
  });

  it("survives the engine answering nothing for the list", async () => {
    fake.on("list_projects", () => { throw new Error("engine not ready"); });
    render(<Home {...props()} />);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });
});

describe("Home pictures", () => {
  it("shows a project's own picture, shrunk, and the waveform when it has none", async () => {
    fake.on("list_projects", () => [{ ...project("With art", 0), art: "generations/a.png" }, project("Plain", DAY)]);
    fake.on("library", () => ({ "generations/a.png": "thumbnails/a.jpg" }));
    const { container } = render(<Home {...props()} />);
    await waitFor(() => expect(container.querySelector(".home-continue img")).toBeInTheDocument());
    expect(fake.called("library")[0].args).toEqual({ dir: "C:\\p\\With art", action: "thumbs", data: { srcs: ["generations/a.png"] } });
    expect(container.querySelector(".project-card img")).not.toBeInTheDocument();
    expect(container.querySelector(".project-card .mini-wave")).toBeInTheDocument();
  });

  it("tells two projects with the same name apart by their folders", async () => {
    fake.on("list_projects", () => [project("Exit Plan", 0, "directed", "C:\\p\\Exit Plan"), project("Exit Plan", DAY, "directed", "C:\\q\\Exit Plan (2)")]);
    render(<Home {...props()} />);
    expect(await screen.findByText("Folder: Exit Plan (2)")).toBeInTheDocument();
    expect(screen.getByText("Folder: Exit Plan")).toBeInTheDocument();
  });
});
