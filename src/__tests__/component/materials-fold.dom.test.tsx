// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../../api";
import { MaterialsPanel } from "../../Materials";

afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

it("the reference pictures fold away and stay folded", async () => {
  vi.spyOn(api, "library").mockResolvedValue({ items: [{ id: "c1", kind: "character", name: "Amara", files: ["a.png"] }] } as never);
  vi.spyOn(api, "thumbs").mockResolvedValue({});
  const panel = () => <MaterialsPanel project={{ dir: "p", project: {} } as never} hasPlan={false} onChanged={() => {}} />;
  render(panel());
  const fold = () => screen.getByText("Reference pictures").closest("details")!;
  await waitFor(() => expect(fold().open).toBe(true));
  fold().open = false; fireEvent(fold(), new Event("toggle"));
  cleanup(); render(panel());
  await waitFor(() => expect(fold().open).toBe(false));
});
