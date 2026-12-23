// @vitest-environment jsdom
import { beforeEach, expect, test } from "vitest";
import { readPick, writePick } from "../UpscaleSheet";

beforeEach(() => localStorage.clear());

test("the upscale choice is remembered for videos and pictures apart", () => {
  writePick("video", { tool: "topaz", factor: 2, models: { topaz: "gaia-cg" } });
  expect(readPick("video")).toEqual({ tool: "topaz", factor: 2, models: { topaz: "gaia-cg" } });
  expect(readPick("image")).toEqual({});
});

test("a damaged saved choice is ignored", () => {
  localStorage.setItem("pf-upscale-video", "{not json");
  expect(readPick("video")).toEqual({});
});
