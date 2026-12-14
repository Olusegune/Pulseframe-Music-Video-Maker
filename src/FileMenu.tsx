import { useEffect, useRef, useState } from "react";

/** The File menu inside the window: the same actions as the system menu bar, so saving is always within reach even where that bar is not shown. */
export const FILE_ITEMS: [string, string, string][] = [
  ["new", "New music video…", "Ctrl+N"],
  ["open", "Open project…", "Ctrl+O"],
  ["save", "Save", "Ctrl+S"],
  ["save_as", "Save as a copy…", "Ctrl+Shift+S"],
  ["save_pulse", "Save as one file (.pulse)…", ""],
  ["backups", "Restore from backup…", ""],
  ["reveal", "Show the project folder", ""],
  ["settings", "Settings…", "Ctrl+,"],
  ["close", "Close project", "Ctrl+W"],
];

export const fileCommand = (id: string) => window.dispatchEvent(new CustomEvent("pf-file", { detail: id }));

export function FileMenu() {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !wrap.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", away);
    window.addEventListener("keydown", away);
    return () => { window.removeEventListener("mousedown", away); window.removeEventListener("keydown", away); };
  }, [open]);
  return (
    <div className="menu-wrap" ref={wrap}>
      <button className="btn ghost" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" aria-label="File" title="File: save, open and copy your project">File</button>
      {open && <div className="menu glass tb-actions" role="menu" aria-label="File" onClick={() => setOpen(false)}>
        {FILE_ITEMS.map(([id, label, keys]) => <button key={id} role="menuitem" onClick={() => fileCommand(id)}><b>{label}</b>{keys && <span><kbd>{keys}</kbd></span>}</button>)}
        <p className="dim" role="presentation">Your work is saved to the project folder as you go. Save adds a restore point.</p>
      </div>}
    </div>
  );
}
