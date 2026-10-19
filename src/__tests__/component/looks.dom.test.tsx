// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());

import { LookPicker } from "../../Looks";

const STYLES = [{ id: "claymation", name: "Claymation", group: "Stop motion & handmade", description: "Sculpted clay.", prompt: "Claymation: clay.", avoid: "smooth CGI" },
                { id: "auto", name: "Auto: match my references", group: "Recommended", description: "Follow the references.", prompt: "", avoid: "" }];
const status = (over = {}) => ({
  look: { id: "claymation", name: "Claymation", family: "stylised" }, strength: "standard",
  items: [{ id: "c_sol", name: "Solomon", kind: "character", picture: "a.png", state: "yours" }], counts: { match: 0, other: 0, unrecorded: 0, yours: 1 },
  flagged_shots: ["S01-01"], redraw: ["c_sol"], lead: "c_sol", advice: "1 of your reference pictures was not made in the Claymation look.", ...over });

beforeEach(() => { fake.reset(); fake.on("list_styles", () => STYLES); fake.on("lookcheck", () => status()); });
afterEach(cleanup);

const open = (props = {}) => {
  const onSave = vi.fn(), onRedraw = vi.fn();
  render(<LookPicker value={{ style: "claymation", bible: { materials: "clay" } }} director={false} dir="C:\\p\\Song" onCancel={() => {}} onSave={onSave} onRedraw={onRedraw} {...props} />);
  return { onSave, onRedraw };
};

describe("the look sheet: strength and the pictures check", () => {
  it("says what is wrong with the pictures and offers to try the look on the lead, then to redraw", async () => {
    const { onRedraw } = open();
    expect(await screen.findByText(/not made in the Claymation look/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Try Claymation on Solomon/ }));
    expect(onRedraw).toHaveBeenCalledWith(["c_sol"], true);
    await userEvent.click(screen.getByRole("button", { name: /Redraw 1 picture in Claymation/ }));
    expect(onRedraw).toHaveBeenLastCalledWith(["c_sol"], false);
  });

  it("shows nothing about pictures for a look that asks for realism, and when no picture exists", async () => {
    fake.on("lookcheck", () => status({ look: { id: "live-action", name: "Live action", family: "real" } }));
    open();
    await waitFor(() => expect(fake.called("lookcheck").length).toBe(1));
    expect(screen.queryByRole("region", { name: /Your pictures and this look/ })).toBeNull();
  });

  it("saves the strength and keeps what the sheet does not show (the style bible)", async () => {
    const { onSave } = open();
    await userEvent.click(screen.getByRole("radio", { name: "Strict" }));
    expect(screen.getByText(/wins over everything, including the reference pictures/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Use Claymation/ }));
    const saved = onSave.mock.calls[0][0];
    expect(saved.strength).toBe("strict");
    expect(saved.bible).toEqual({ materials: "clay" });
    expect(saved.style).toBe("claymation");
  });

  it("does not offer the pictures check for a look that is not the saved one yet", async () => {
    open({ value: { style: "auto" } });
    await userEvent.click(await screen.findByRole("radio", { name: /Claymation/ }));
    expect(screen.queryByRole("region", { name: /Your pictures and this look/ })).toBeNull();
  });

  it("starts on the saved strength", () => {
    open({ value: { style: "claymation", strength: "subtle" } });
    expect(screen.getByRole("radio", { name: "Subtle" })).toHaveAttribute("aria-checked", "true");
  });
});
