// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ModelAdvice } from "../../ModelAdvice";
import { api } from "../../api";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("the model recommended for a shot", () => {
  it("asks only about providers with a key, and Use it only picks", async () => {
    const run = vi.spyOn(api, "advisor").mockResolvedValue({ model: { label: "Seedance 2", provider: "kie", model: "bytedance/seedance-2" }, plan: "Balanced", why: "this is a sung shot" });
    const use = vi.fn();
    render(<ModelAdvice dir="C:/film" shot="S01-01" keys={{ kie: true, fal: false } as never} provider="fal" model="x" onUse={use} />);
    fireEvent.click(await screen.findByRole("button", { name: "Use it" }));
    expect(use).toHaveBeenCalledWith("kie", "bytedance/seedance-2");
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith("C:/film", "recommend", { shot: "S01-01", providers: ["kie"] });
  });
});
