// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { ErrorBoundary } from "../../ErrorBoundary";

afterEach(cleanup);

function Boom(): never { throw new TypeError("Cannot read properties of null (reading 'x')"); }

describe("the crash screen", () => {
  it("replaces a crashed screen with a calm message that says the project is safe, never a blank window", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong on this screen");
    expect(alert).toHaveTextContent("Your project is safe");
    expect(screen.getByRole("button", { name: "Reload PULSEFRAME" })).toBeInTheDocument();
    log.mockRestore();
  });

  it("keeps the technical text behind Details and offers to copy it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const write = vi.fn(async () => {});
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: write } });      // after setup(): user-event installs a clipboard of its own
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByText(/TypeError: Cannot read properties of null/).closest("details")).not.toHaveAttribute("open");
    await user.click(screen.getByRole("button", { name: "Copy error details" }));
    expect(write).toHaveBeenCalledWith(expect.stringContaining("TypeError: Cannot read properties of null"));
    log.mockRestore();
  });

  it("renders its children when nothing is wrong", () => {
    render(<ErrorBoundary><p>fine</p></ErrorBoundary>);
    expect(screen.getByText("fine")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
