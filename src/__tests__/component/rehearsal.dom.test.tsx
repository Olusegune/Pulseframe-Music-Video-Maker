// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());

import { RehearsalPanel } from "../../Rehearsal";

afterEach(cleanup);

it("shows what a shot is directed to do, who decided it and what is missing", async () => {
  const card = { shot: "S01-01", scene: 1, start: 0, end: 4, image: null, people: ["Ada"], caption: "Ada waits.", directed: true, mode: "Acting", beats: [],
    direction: { fields: [{ key: "outer", label: "Shown", value: "composed", from: "your choice" }], missing: ["camera"], references: [] } };
  fake.on("performance_director", () => ({ start: 0, end: 4, duration: 4, song: null, cards: [card], lyrics: [], markers: [], sections: [], missing_pictures: [], cost_usd: 0, honest: "Timing only." }));
  render(<RehearsalPanel dir="/p" songPath={null} />);
  await userEvent.click(await screen.findByText("What this shot is directed to do"));
  expect(screen.getByText("composed")).toBeInTheDocument();
  expect(screen.getByText("(your choice)")).toBeInTheDocument();
  expect(screen.getByText("Nobody has given: camera.")).toBeInTheDocument();
});
