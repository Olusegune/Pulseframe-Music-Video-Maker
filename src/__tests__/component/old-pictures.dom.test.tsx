// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import { OldPictures } from "../../OldPictures";
import { fake } from "./backend";

let moved = false;
beforeEach(() => {
  moved = false; fake.reset();
  fake.on("library", (a) => a?.action === "adopt" ? (moved = true, { changed: ["S03-01"] })
    : { items: [{ id: "v", name: "Vocalist" }, { id: "p", name: "Pipa Player" }], behind: moved ? {} : { v: ["S03-01", "S04-01"] } });
});
afterEach(cleanup);

describe("a shot on an earlier picture", () => {
  it("says which, and moves only this shot", async () => {
    const onChanged = vi.fn();
    render(<OldPictures dir="/p" shotId="S03-01" onChanged={onChanged} />);
    expect(await screen.findByRole("status")).toHaveTextContent("earlier picture of Vocalist");
    await userEvent.click(screen.getByRole("button", { name: "Use the new picture" }));
    expect(fake.called("library").find((c) => c.args?.action === "adopt")!.args).toMatchObject({ data: { item: "v", shots: ["S03-01"] } });
    expect(onChanged).toHaveBeenCalled();
    await vi.waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });
  it("says nothing for a shot that is up to date", async () => {
    render(<OldPictures dir="/p" shotId="S09-01" onChanged={() => {}} />);
    await vi.waitFor(() => expect(fake.called("library").length).toBe(1));
    expect(screen.queryByRole("status")).toBeNull();
  });
});
