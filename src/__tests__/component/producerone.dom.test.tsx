// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProducerImport } from "../../ProducerImport";
import { api } from "../../api";

const inspect = { source: "production-one", mode: "draft", title: "Night Ride", counts: { characters: 1 }, files: 1, missing: [], song_file: null,
  readiness: null, qa_report: null, skipped: [{ name: "Ben", why: "it is not approved in ProducerOne" }] };
const done = { added: ["Ada"], updated: [], unchanged: [], skipped: inspect.skipped };

afterEach(cleanup);
beforeEach(() => { vi.spyOn(api, "producer").mockImplementation(async (action) => (action === "inspect" ? inspect : done) as never); });

describe("updating an open project from ProducerOne", () => {
  it("shows what is left out, asks for no song, and applies to this project only when told", async () => {
    const imported = vi.fn();
    render(<ProducerImport into="C:/film" initial="C:/pkg.zip" onOpen={() => {}} onClose={() => {}} onImported={imported} />);
    expect(await screen.findByText("Ben: it is not approved in ProducerOne")).toBeTruthy();
    expect(screen.queryByText("Song")).toBeNull();
    expect(api.producer).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Add to this project" }));
    expect(await screen.findByText("1 added, 0 updated, 0 unchanged.")).toBeTruthy();
    expect(api.producer).toHaveBeenLastCalledWith("apply", "C:/pkg.zip", "C:/film");
    expect(imported).toHaveBeenCalled();
  });
});
