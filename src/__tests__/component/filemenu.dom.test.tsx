// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(cleanup);
import { FileMenu } from "../../FileMenu";

describe("FileMenu", () => {
  it("offers saving inside the window and sends the chosen command", () => {
    const heard = vi.fn();
    const on = (e: Event) => heard((e as CustomEvent<string>).detail);
    window.addEventListener("pf-file", on);
    render(<FileMenu />);
    fireEvent.click(screen.getByRole("button", { name: /File/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Save as a copy/ }));
    expect(heard).toHaveBeenCalledWith("save_as");
    expect(screen.queryByRole("menu")).toBeNull();
    window.removeEventListener("pf-file", on);
  });
});
