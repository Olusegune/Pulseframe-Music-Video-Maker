// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { Sheet } from "../../Sheet";

// jsdom does no layout, so nothing "has a size"; the dialog's focus trap only counts controls that are visible.
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => 100 });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => 20 });
});
afterEach(cleanup);

function Opener({ onDismiss }: { onDismiss?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      {open && <Sheet label="Export" onDismiss={onDismiss ? () => { onDismiss(); setOpen(false); } : undefined}>
        <button>First</button><input aria-label="Name" /><button>Last</button>
      </Sheet>}
    </>
  );
}

describe("a dialog (Sheet)", () => {
  it("is a labelled modal dialog, and focus moves into it", async () => {
    const user = userEvent.setup();
    render(<Opener onDismiss={() => {}} />);
    await user.click(screen.getByText("Open"));
    const dlg = screen.getByRole("dialog", { name: "Export" });
    expect(dlg).toHaveAttribute("aria-modal", "true");
    expect(dlg).toHaveFocus();
  });

  it("Escape dismisses it, and focus goes back to what opened it", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    render(<Opener onDismiss={done} />);
    const opener = screen.getByText("Open");
    await user.click(opener);
    await user.keyboard("{Escape}");
    expect(done).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("Escape does nothing while the dialog must not be left (no onDismiss)", async () => {
    const user = userEvent.setup();
    render(<Opener />);
    await user.click(screen.getByText("Open"));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("a click on the backdrop dismisses it, a click inside does not", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    const { container } = render(<Opener onDismiss={done} />);
    await user.click(screen.getByText("Open"));
    await user.click(screen.getByText("First"));
    expect(done).not.toHaveBeenCalled();
    await user.click(container.querySelector(".overlay") as HTMLElement);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("Tab stays inside: from the last control it wraps to the first, and Shift+Tab from the first wraps to the last", async () => {
    const user = userEvent.setup();
    render(<Opener onDismiss={() => {}} />);
    await user.click(screen.getByText("Open"));
    screen.getByText("Last").focus();
    await user.tab();
    expect(screen.getByText("First")).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByText("Last")).toHaveFocus();
  });

  it("with two dialogs open, Escape closes only the one on top", async () => {
    const user = userEvent.setup();
    const outer = vi.fn(), inner = vi.fn();
    render(
      <Sheet label="Outer" onDismiss={outer}>
        <Sheet label="Inner" onDismiss={inner}><button>x</button></Sheet>
      </Sheet>);
    await user.keyboard("{Escape}");
    expect(inner).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });
});
