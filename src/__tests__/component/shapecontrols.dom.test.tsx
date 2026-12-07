// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { ShapeControls, naturalAt, sections, valueText } from "../../ShapeControls";
import * as P from "../../proportions/proportions";

afterEach(cleanup);
function Host() {
  const [p, setP] = useState(P.createProfile("c1"));
  return <ShapeControls p={p} change={setP} focus={() => undefined} />;
}

describe("Shape controls", () => {
  it("lists every control once, in Body and Face, with the rarely used ones under More in their own section", () => {
    const ids = sections().flatMap((s) => [...s.main, ...s.more]).map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual(P.controlSpecs.filter((c) => c.group !== "shape").map((c) => c.id).sort());
    expect(sections().map((s) => s.title)).toEqual(["Body", "Face"]);
    expect(sections()[1].main.map((c) => c.id)).toEqual(["eyeSize"]);
  });

  it("gives every row the same parts in the same places, with or without a picture", () => {
    const { container } = render(<Host />);
    const rows = [...container.querySelectorAll(".sc-row")];
    expect(rows.length).toBeGreaterThan(8);
    for (const r of rows) { expect(r.querySelector(".sc-icon")).not.toBeNull(); expect(r.querySelector(".sc-name")).not.toBeNull(); }        // the picture slot is always there
    expect(container.querySelectorAll(".sc-row .sc-icon img").length).toBeGreaterThan(4);
  });

  it("labels each slider by its name and shows its value in plain words", () => {
    render(<Host />);
    expect(screen.getByLabelText("Total height")).toHaveValue("7.5");
    expect(screen.getByText("7.5 heads tall")).toBeInTheDocument();
    expect(screen.getByText("Neutral")).toBeInTheDocument();
  });

  it("marks a moved control and puts it back to Natural, and a control at Natural has no reset", () => {
    render(<Host />);
    const back = screen.getByRole("button", { name: "Put Leg length back to Natural" });
    expect(back).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Leg length"), { target: { value: "4.5" } });
    expect(screen.getByText("4.5 heads")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Put Leg length back to Natural" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Put Leg length back to Natural" }));
    expect(screen.getByLabelText("Leg length")).toHaveValue("3.2");
  });

  it("keeps the starting point and stylization working", async () => {
    render(<Host />);
    await userEvent.selectOptions(screen.getByLabelText("Starting point"), "compact");
    expect(screen.getByLabelText("Starting point")).toHaveValue("compact");
    fireEvent.change(screen.getByLabelText("Stylization"), { target: { value: "40" } });
    expect(screen.getByText("40%")).toBeInTheDocument();
  });

  it("opens the extra controls of a section only on request", async () => {
    render(<Host />);
    const body = screen.getByRole("region", { name: "Body" });
    await userEvent.click(within(body).getByText(/More body controls/));
    expect(within(body).getByLabelText("Hip width")).toBeInTheDocument();
  });

  it("says numbers in plain words: singular, percent, rounded to angular", () => {
    const spec = (id: string) => P.specFor(id as P.ControlId);
    expect(valueText(spec("eyeSpacing"), 1)).toBe("1 eye width");
    expect(valueText(spec("eyeSpacing"), 1.5)).toBe("1.5 eye widths");
    expect(valueText(spec("legBalance"), 50)).toBe("50%");
    expect(valueText(spec("shapeLanguage"), -40)).toBe("Rounded 40");
    expect(valueText(spec("shapeLanguage"), 100)).toBe("Angular 100");
    expect(valueText(spec("jawChin"), 0.75)).toBe("0.75");
    expect(naturalAt(spec("legBalance"))).toBe(50);
  });
});
