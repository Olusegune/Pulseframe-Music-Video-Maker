// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fake } from "./backend";

vi.mock("@tauri-apps/api/core", async () => (await import("./backend")).fakeCore());
import { FramesDuo } from "../../Frames";

afterEach(() => { cleanup(); fake.reset(); });

describe("frames: an answer without the shot", () => {
  it("says so instead of crashing or loading for ever", async () => {
    fake.on("frames", () => ({}));
    render(<FramesDuo dir="p" shot="S01-02" />);
    expect(await screen.findByText(/frames of shot S01-02 could not be read/)).toBeTruthy();
  });
});
