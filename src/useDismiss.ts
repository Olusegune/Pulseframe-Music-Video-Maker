import { useEffect, type RefObject } from "react";

/** A menu that opens under a button: Escape and a click anywhere else close it (the mouse leaving it does not, which made menus vanish under a slow hand). */
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc, true);          // captured, so a dialog under the menu does not also close
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc, true); };
  }, [ref, open, close]);
}
