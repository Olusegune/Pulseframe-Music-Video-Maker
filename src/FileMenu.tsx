import { t } from "./i18n";
import { useEffect, useRef, useState } from "react";

/** The File menu inside the window: the same actions as the system menu bar, so saving is always within reach even where that bar is not shown. */
export const FILE_ITEMS: [string, string, string][] = [
  ["new", t("New music video…"), "Ctrl+N"],
  ["open", t("Open project…"), "Ctrl+O"],
  ["save", "Save", "Ctrl+S"],
  ["save_as", t("Save as a copy…"), "Ctrl+Shift+S"],
  ["save_pulse", t("Save as one file (.pulse)…"), ""],
  ["backups", t("Restore from backup…"), ""],
  ["send_editor", t("Send to Premiere, Resolve or After Effects…"), ""],
  ["reveal", t("Show the project folder"), ""],
  ["settings", "Settings…", "Ctrl+,"],
  ["close", t("Close project"), "Ctrl+W"],
];

export const fileCommand = (id: string) => window.dispatchEvent(new CustomEvent("pf-file", { detail: id }));

const items = () => FILE_ITEMS.map(([id, label, keys]) => <button key={id} role="menuitem" onClick={() => fileCommand(id)}><b>{label}</b>{keys && <span><kbd>{keys}</kbd></span>}</button>);

/** The same items inside the Actions menu, for windows too narrow for a button of their own (styles.css shows one or the other). */
export function FileSection() {
  return <div className="file-section" role="presentation"><div className="menu-h" role="presentation">{t("File")}</div>{items()}</div>;
}

/** `folds`: an Actions menu is there to hold the items when the bar has no room. */
export function FileMenu({ folds = false }: { folds?: boolean }) {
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
    <div className={`menu-wrap file-wrap${folds ? " folds" : ""}`} ref={wrap}>
      <button className="btn ghost" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" aria-label={t("File")} title={t("File: save, open and copy your project")}>{t("File")}</button>
      {open && <div className="menu glass tb-actions" role="menu" aria-label={t("File")} onClick={() => setOpen(false)}>
        {items()}
        <p className="dim" role="presentation">{t("Your work is saved to the project folder as you go. Save adds a restore point.")}</p>
      </div>}
    </div>
  );
}
