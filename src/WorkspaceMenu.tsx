import { t } from "./i18n";
import { useRef, useState } from "react";
import * as I from "./icons";
import { useDismiss } from "./useDismiss";
import { MAX_SAVED, WORKSPACES, WORKSPACE_IDS, deleteLayout, readSaved, saveLayout, type Layout, type Saved, type WorkspaceId } from "./workspaces";

/** The workspace menu: four named arrangements of the panels, the person's own saved ones, and Save this layout. Choosing one only opens and closes panels. */
export function WorkspaceMenu({ active, current, onApply }: { active: WorkspaceId | null; current: Layout; onApply: (l: Layout) => void }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<Saved[]>(() => readSaved());
  const [name, setName] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  const label = active ? WORKSPACES[active].label : "Custom";
  const save = () => { if (!name.trim()) return; setSaved(saveLayout(name, current)); setName(""); };
  return (
    <div className="ws-wrap" ref={ref}>
      <button className="icon-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" aria-label={t("Workspace: {label}", { label: label })} title={t("Workspace: {label}. Choose how the panels are arranged.", { label: label })}><I.Sliders size={18} /></button>
      {open && <div className="menu glass ws-menu" role="menu" aria-label={t("Workspaces")}>
        {WORKSPACE_IDS.map((id) => <button key={id} role="menuitemradio" aria-checked={active === id} onClick={() => { onApply(WORKSPACES[id].layout); setOpen(false); }}>
          <b>{WORKSPACES[id].label}</b><span>{WORKSPACES[id].note}</span></button>)}
        {saved.length > 0 && <div className="menu-h" role="presentation">{t("Yours")}</div>}
        {saved.map((s) => <div key={s.id} className="ws-saved">
          <button role="menuitem" onClick={() => { onApply(s.layout); setOpen(false); }}><b>{s.name}</b></button>
          <button className="icon-btn" aria-label={t("Delete the saved layout {name}", { name: s.name })} onClick={() => setSaved(deleteLayout(s.id))}><I.Close size={13} /></button></div>)}
        <div className="menu-h" role="presentation">{t("Save this layout")}</div>
        <div className="ws-save">
          <input className="text-input" aria-label={t("Name for this layout")} placeholder={saved.length >= MAX_SAVED ? t("Delete one to save another") : t("Name, e.g. Colour pass")} value={name} maxLength={40} disabled={saved.length >= MAX_SAVED}
                 onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); e.stopPropagation(); }} />
          <button className="btn small" onClick={save} disabled={!name.trim() || saved.length >= MAX_SAVED}>{t("Save")}</button></div>
        <p className="dim ws-note">{t("A layout only opens and closes panels. Your project is the same in every one.")}</p>
      </div>}
    </div>
  );
}
