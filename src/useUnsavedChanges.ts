import { t } from "./i18n";
import { useCallback, useRef } from "react";
import { ask } from "./ask";

/** Use the same gate for Close, Escape, backdrop and navigation. A save in flight
 * must finish before leaving; cancelling the question keeps the current draft. */
export function useUnsavedChanges(dirty: boolean, busy: boolean, what: string) {
  const state = useRef({ dirty, busy, what });
  state.current = { dirty, busy, what };
  const asking = useRef(false);
  return useCallback(async () => {
    if (state.current.busy || asking.current) return false;
    if (!state.current.dirty) return true;
    asking.current = true;
    try {
      return await ask(t("Discard unsaved {what}?\n\nYour changes have not been saved. Cancel to keep editing, or discard them to leave.", { what: state.current.what }), { ok: t("Discard"), danger: true });
    } finally {
      asking.current = false;
    }
  }, []);
}
