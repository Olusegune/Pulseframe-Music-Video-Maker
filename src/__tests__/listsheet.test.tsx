// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { ListEmpty, ListGroup, ListRow, ListSheet, ListTabs, ShotChips } from "../ListSheet";
import checkup from "../Checkup.tsx?raw";
import continuity from "../Continuity.tsx?raw";
import review from "../Review.tsx?raw";

afterEach(cleanup);

describe("the shared list layout", () => {
  it("reads the same way every time: title, one status sentence, the screen's buttons, Close, the list, then the foot with the main button last", async () => {
    const onClose = vi.fn();
    render(<ListSheet label="Things" title="Things" status="2 to fix" onClose={onClose} intro="What this is." actions={<button>Ask the AI</button>}
                      footNote="Checked: a, b." foot={<><button>Again</button><button className="primary">Done</button></>}>
      <p>body</p>
    </ListSheet>);
    const dlg = screen.getByRole("dialog", { name: "Things" });
    expect(within(dlg).getByRole("heading", { name: "Things" })).toBeInTheDocument();
    expect(within(dlg).getByRole("status")).toHaveTextContent("2 to fix");
    expect(within(dlg).getByText("What this is.")).toBeInTheDocument();
    expect(within(dlg).getByRole("button", { name: "Ask the AI" })).toBeInTheDocument();
    expect(within(dlg).getByText("Checked: a, b.")).toBeInTheDocument();
    const foot = dlg.querySelector(".ls-foot")!;
    const buttons = [...foot.querySelectorAll("button")].map((b) => b.textContent);
    expect(buttons).toEqual(["Again", "Done"]);                                                  // the main one last
    await userEvent.click(within(dlg).getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("groups rows with a count, tones them the same way, and shot chips go to the shot", async () => {
    const go = vi.fn();
    render(<div>
      <ListGroup title="Fix first" count={1} tone="fix"><ListRow tone="fix" title="Cut is off" detail="By a beat." shots={<ShotChips shots={["S01-02", "S01-03"]} more={2} onShot={go} />} actions={<button>Open</button>} /></ListGroup>
      <ListGroup title="For your information" count={1} tone="note"><ListRow tone="note" title="Just so you know" /></ListGroup>
    </div>);
    const fix = screen.getByRole("region", { name: "Fix first" });
    expect(within(fix).getByRole("heading", { name: /Fix first/ })).toHaveTextContent("Fix first 1");
    expect(fix.querySelector(".ls-row")).toHaveClass("ls-fix");
    expect(screen.getByRole("region", { name: "For your information" }).querySelector(".ls-row")).toHaveClass("ls-note");
    expect(within(fix).getByText("and 2 more")).toBeInTheDocument();
    await userEvent.click(within(fix).getByRole("button", { name: "S01-03" }));
    expect(go).toHaveBeenCalledWith("S01-03");
  });

  it("has tabs with a count each that say which is on, and an empty state that says what was checked", async () => {
    const pick = vi.fn();
    render(<div><ListTabs value="major" onChange={pick} label="Which" tabs={[{ id: "major", label: "Fix first", count: 3 }, { id: "minor", label: "Worth a look", count: 0 }]} /><ListEmpty>Every take looks usable.</ListEmpty></div>);
    expect(screen.getByRole("tab", { name: /Fix first/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Worth a look/ })).toHaveAttribute("aria-selected", "false");
    await userEvent.click(screen.getByRole("tab", { name: /Worth a look/ }));
    expect(pick).toHaveBeenCalledWith("minor");
    expect(screen.getByText("Every take looks usable.")).toBeInTheDocument();
  });

  it("is what Check my video, Review and Continuity are all built on", () => {
    for (const src of [checkup, continuity, review]) { expect(src).toContain('from "./ListSheet"'); expect(src).toContain("<ListSheet"); expect(src).not.toMatch(/<Sheet\b/); }
  });
});
