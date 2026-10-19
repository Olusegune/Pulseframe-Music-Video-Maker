import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Fold } from "../Fold";

describe("an inspector fold", () => {
  it("is closed unless it is told to start open, and says what is inside", () => {
    const closed = renderToStaticMarkup(<Fold id="t1" title="Frame & quality" hint="2.39:1 · Standard"><p>inside</p></Fold>);
    expect(closed).toContain('<details class="insp-fold">');
    expect(closed).toContain("Frame &amp; quality");
    expect(closed).toContain("2.39:1 · Standard");
    expect(closed).toContain("<p>inside</p>");        // the content is in the page, so a search or a screen reader still finds it
    const open = renderToStaticMarkup(<Fold id="t2" title="x" defaultOpen>y</Fold>);
    expect(open).toContain('<details class="insp-fold" open="">');
  });
  it("has no hint element when there is no hint", () => {
    expect(renderToStaticMarkup(<Fold id="t3" title="x">y</Fold>)).not.toContain("fold-h");
  });
});
