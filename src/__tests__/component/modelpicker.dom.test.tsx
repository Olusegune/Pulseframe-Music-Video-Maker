// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ModelPicker } from "../../ModelPicker";

afterEach(cleanup);

const catalog = [
  { provider: "kie", model: "bytedance/seedance-2", title: "Seedance · Seedance 2", category: "", rec: 1, video: true },
  { provider: "kie", model: "kling/v3", title: "Kling · Kling 3.0", category: "", rec: null },
];

describe("the model row", () => {
  it("shows one row until opened, then searches, chooses and closes", async () => {
    const onChange = vi.fn();
    render(<ModelPicker catalog={catalog} value="kling/v3" onChange={onChange} label="Model" />);
    expect(screen.queryByRole("searchbox")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Model: Kling 3.0" }));
    await userEvent.type(screen.getByRole("searchbox"), "seed");
    expect(screen.queryByTitle("kling/v3", { exact: true })?.className ?? "").not.toContain("mp-option");
    await userEvent.click(screen.getByRole("button", { name: /Seedance 2/ }));
    expect(onChange).toHaveBeenCalledWith("bytedance/seedance-2");
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("can show only models that take a video, takes a typed id, and closes on Escape", async () => {
    const onChange = vi.fn(), onBlur = vi.fn();
    render(<ModelPicker catalog={catalog} value="" onChange={onChange} onBlur={onBlur} label="Model" />);
    const row = screen.getByRole("button", { name: "Model: none chosen" });
    await userEvent.click(row);
    await userEvent.click(screen.getByRole("checkbox", { name: "Takes video" }));
    expect(screen.queryByRole("button", { name: /Kling 3.0/ })).toBeNull();
    await userEvent.type(screen.getByRole("textbox", { name: "Model id (Model)" }), "a/b{Enter}");
    expect(onChange).toHaveBeenCalledWith("a/b");
    expect(onBlur).toHaveBeenCalledWith("a/b");
    await userEvent.click(row);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("searchbox")).toBeNull();
  });
});
