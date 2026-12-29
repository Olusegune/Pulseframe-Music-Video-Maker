import { t } from "./i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type Library, type RefItem, type RefKind } from "./api";
import { ask } from "./ask";

/** What a reference can be changed to from its card. Saved with the `upsert` action: the id, and so every place it is assigned, stays. */
export type AssetPatch = { id: string; kind: RefKind; name: string; notes: string; files: string[] };

const base = (p: string) => p.split(/[\\/]/).pop() ?? p;

/**
 * The edit form that opens inside the card you clicked Edit on (never somewhere off-screen): name, notes, kind (when allowed) and its pictures.
 * Saving is one call; nothing is saved until Save, and a failure is said here, where you are looking.
 */
export function AssetEditor({ dir, item, kinds, kindLabel, extensions, onSave, onCancel }: {
  dir: string; item: RefItem; kinds?: RefKind[]; kindLabel?: Record<RefKind, string>; extensions: string[];
  onSave: (patch: AssetPatch) => Promise<void>; onCancel: () => void;
}) {
  const [name, setName] = useState(item.name);
  const [notes, setNotes] = useState(item.notes ?? "");
  const [kind, setKind] = useState<RefKind>(item.kind);
  const [files, setFiles] = useState<string[]>(item.files);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { root.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }); }, []);

  const addPicture = async () => {
    setErr("");
    try {
      const f = await open({ multiple: false, filters: [{ name: "Pictures", extensions }] });
      if (typeof f !== "string") return;
      const rel = (await api.importReference(dir, f)).ref.replace(/^project:/, "");
      setFiles((x) => (x.includes(rel) ? x : [...x, rel]));
    } catch (e) { setErr(errorText(e)); }
  };
  const save = async () => {
    setBusy(true); setErr("");
    try { await onSave({ id: item.id, kind, name: name.trim(), notes: notes.trim(), files }); }
    catch (e) { setErr(errorText(e)); setBusy(false); }
  };
  return (
    <div className="asset-edit" ref={root} role="group" aria-label={t("Edit {name}", { name: item.name })}>
      <label className="field"><span>{t("Name")}</span>
        <input className="text-input" aria-label={t("Name")} value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() && save()}
               placeholder={kind === "character" ? t("Exactly as named in the script") : t("Name")} /></label>
      {kinds && kindLabel && <label className="field"><span>{t("Kind")}</span>
        <select className="text-input" aria-label={t("Kind")} value={kind} onChange={(e) => setKind(e.target.value as RefKind)}>
          {kinds.map((k) => <option key={k} value={k}>{kindLabel[k]}</option>)}</select></label>}
      <label className="field"><span>{t("Notes")}</span>
        <input className="text-input" aria-label={t("Notes")} placeholder={t("What to match (optional; sent with the picture)")} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <div className="asset-files">
        {files.map((f) => <span key={f} className="chip num">{base(f)}
          {files.length > 1 && <button className="link" aria-label={t("Take {n} out of this reference", { n: base(f) })} onClick={() => setFiles(files.filter((x) => x !== f))}>✕</button>}</span>)}
        <button className="btn ghost small" onClick={addPicture}>{files.length ? t("Add another picture…") : t("Add a picture…")}</button>
      </div>
      {files.length > 1 && <p className="dim">{t("Taking a picture out only unlinks it here; the file stays in the project folder.")}</p>}
      {err && <div className="error-text" role="alert">{err}</div>}
      <div className="sheet-actions"><button className="btn ghost" onClick={onCancel}>{t("Cancel")}</button>
        <button className="btn primary" onClick={save} disabled={busy || !name.trim()}>{busy ? t("Saving…") : t("Save changes")}</button></div>
    </div>
  );
}

/**
 * Replace a reference's picture and remove a reference (with a way back), shared by every screen that lists them.
 * `apply` gets the library the engine returns, or `null` when the screen should just load it again.
 */
export function useAssetOps(dir: string, extensions: string[], apply: (lib: Library | null) => void) {
  const [err, setErr] = useState("");
  const [removed, setRemoved] = useState<{ ids: string[]; name: string } | null>(null);
  const done = useCallback((lib: Library | null) => { apply(lib); window.dispatchEvent(new Event("pf-library-changed")); }, [apply]);

  /** Choose another picture; the name, notes, id and every scene or shot it is used in stay. The old file stays in the project folder. */
  const replacePicture = async (it: RefItem) => {
    setErr("");
    try {
      const f = await open({ multiple: false, filters: [{ name: "Pictures", extensions }] });
      if (typeof f !== "string") return;
      if (!await ask(t("Replace the picture of “{name}”?\n\nIts name, notes and every scene or shot it is used in stay the same. The old picture stays in the project folder. Shots already made keep their look until you make them again.{n}", { name: it.name, n: it.kind === "character" ? t("\n\nIf the clothes change: written descriptions, style pictures and other pictures of this character still show the old ones. Change or remove those too, or the next pictures can mix both.") : "" }), { ok: t("Replace"), danger: false })) return;
      const rel = (await api.importReference(dir, f)).ref.replace(/^project:/, "");
      done(await api.library<Library>(dir, "replace", { id: it.id, file: rel, index: 0 }));
      setRemoved(null);
    } catch (e) { setErr(errorText(e)); }
  };
  const remove = async (it: RefItem, pinned: string[] = [], used: string[] = []) => {
    setErr("");
    const others = used.filter((s) => !pinned.includes(s));
    const held = pinned.length ? t("These shots were approved with it and keep using its picture: {n}. {n2}", { n: pinned.join(", "), n2: others.length ? t("These stop using it: {n}.", { n: others.join(", ") }) : t("Other shots stop using it.") })
      : others.length ? t("These shots stop using it: {n}.", { n: others.join(", ") }) : t("Shots stop using it.");
    if (!await ask(t("Remove “{name}” from the library?\n\n{held} The picture stays in the project folder, and you can undo this right after.", { name: it.name, held: held }), { ok: t("Remove"), danger: true })) return;
    try { done(await api.library<Library>(dir, "delete", { id: it.id })); setRemoved({ ids: [it.id], name: it.name }); }
    catch (e) { setErr(errorText(e)); }
  };
  /** `gone` is a second entry for `keep`: its pictures and where it is used move over, and it is removed (Undo brings it back). */
  const merge = async (keep: RefItem, gone: RefItem) => {
    setErr("");
    if (!await ask(t("Merge “{name}” into “{name2}”?\n\n“{name3}” gets its pictures and the scenes and shots it is used in. “{name4}” is removed from the library. Undo brings it back; the pictures it passed on stay on “{name5}”.", { name: gone.name, name2: keep.name, name3: keep.name, name4: gone.name, name5: keep.name }), { ok: t("Merge"), danger: true })) return;
    try { done(await api.library<Library>(dir, "merge", { keep: keep.id, id: gone.id })); setRemoved({ ids: [gone.id], name: gone.name }); }
    catch (e) { setErr(errorText(e)); }
  };
  /** Several at once, after one question. Each is removed the same way as one, so Undo brings them all back. */
  const removeMany = async (list: RefItem[], used: string[] = []) => {
    if (!list.length) return false;
    setErr("");
    const shots = used.length ? `${used.length} ${used.length === 1 ? t("shot uses") : t("shots use")} them: ${used.join(", ")}. Shots approved with one keep its picture.` : t("No shot uses them.");
    if (!await ask(t("Remove {n} {n2} from the library?\n\n{n3}\n\n{shots} The pictures stay in the project folder, and you can undo this right after.", { n: list.length, n2: list.length === 1 ? t("asset") : t("assets"), n3: list.map((i) => i.name).join(", "), shots: shots }), { ok: t("Remove"), danger: true })) return false;
    const ids: string[] = [];
    try { for (const i of list) { done(await api.library<Library>(dir, "delete", { id: i.id })); ids.push(i.id); } }
    catch (e) { setErr(errorText(e)); }
    if (ids.length) setRemoved({ ids, name: ids.length === 1 ? list[0].name : `${ids.length} assets` });
    return true;
  };
  const undo = async () => {
    if (!removed) return;
    setErr("");
    try { for (const id of [...removed.ids].reverse()) done(await api.library<Library>(dir, "restore", { id })); setRemoved(null); }
    catch (e) { setErr(errorText(e)); setRemoved(null); }
  };
  return { err, setErr, removed, dismiss: () => setRemoved(null), replacePicture, remove, removeMany, merge, undo };
}

/** "Removed X. Undo": stays until you do something else. */
export function RemovedNote({ name, onUndo, onDismiss }: { name: string; onUndo: () => void; onDismiss: () => void }) {
  return (
    <div className="ly-note" role="status"><span>{t("Removed “{name}”.", { name: name })}</span>
      <button className="link" onClick={onUndo}>{t("Undo")}</button>
      <button className="link" onClick={onDismiss} aria-label={t("Dismiss")}>✕</button></div>
  );
}
