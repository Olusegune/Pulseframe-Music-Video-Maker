// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { Fold } from "../../Fold";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("an inspector fold", () => {
  it("opens and closes, and remembers which it was the next time", () => {
    const { container, unmount } = render(<Fold id="demo" title="Frame & quality" hint="2.39:1"><p>settings</p></Fold>);
    const details = () => container.querySelector("details") as HTMLDetailsElement;
    expect(details().open).toBe(false);
    details().open = true;
    fireEvent(details(), new Event("toggle"));
    expect(localStorage.getItem("pf-fold-demo")).toBe("1");
    unmount();
    const again = render(<Fold id="demo" title="Frame & quality"><p>settings</p></Fold>);
    expect((again.container.querySelector("details") as HTMLDetailsElement).open).toBe(true);
  });

  it("keeps the content in the page while folded, so a search finds it", () => {
    render(<Fold id="x" title="More"><p>hidden but there</p></Fold>);
    expect(screen.getByText("hidden but there")).toBeInTheDocument();
  });

  it("works when the browser will not store anything", () => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error("blocked"); };
    try {
      const { container } = render(<Fold id="blocked" title="t"><p>c</p></Fold>);
      const d = container.querySelector("details") as HTMLDetailsElement;
      d.open = true;
      expect(() => fireEvent(d, new Event("toggle"))).not.toThrow();
    } finally { Storage.prototype.setItem = real; }
  });
});
