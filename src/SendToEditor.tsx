import { t as tr } from "./i18n";
import { useState } from "react";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { Sheet } from "./Sheet";
import { api, errorText, type EditorPackage } from "./api";

type Target = "premiere" | "resolve" | "aftereffects";
export const EDITORS: { id: Target; name: string; how: string }[] = [
  { id: "premiere", name: "Adobe Premiere Pro", how: tr("One import file: a bin with the finished film and every shot as a timeline.") },
  { id: "resolve", name: "DaVinci Resolve", how: tr("One import file: a media pool with the finished film and every shot as a timeline.") },
  { id: "aftereffects", name: "Adobe After Effects", how: tr("A folder with a script that builds the composition: shots, sound tracks and markers.") },
];

/**
 * Send the film to another editor, from the File menu, at any time. It uses the newest film exported from this project; when there is none yet it says so and offers to make one first.
 * Free and local: the editors themselves are never started and nothing is sent anywhere.
 */
export function SendToEditor({ dir, onClose, onExport }: { dir: string; onClose: () => void; onExport?: () => void }) {
  const [sending, setSending] = useState<Target | "">("");
  const [stems, setStems] = useState(false);
  const [pkg, setPkg] = useState<EditorPackage | null>(null);
  const [err, setErr] = useState("");
  const noFilm = /Export the film first/i.test(err);
  const send = async (t: Target) => {
    setErr(""); setPkg(null); setSending(t);
    try { const r = await api.editorExport(dir, t, undefined, stems); setPkg(r); await revealItemInDir(r.path).catch(() => {}); }
    catch (e) { setErr(errorText(e)); } finally { setSending(""); }
  };
  return (
    <Sheet onDismiss={sending ? undefined : onClose} label={tr("Send to an editor")} className="sendeditor" style={{ width: "min(640px, calc(100vw - 48px))" }}>
      <h2>{tr("Send to an editor")}</h2>
      <p className="sub">{tr("Keep editing in another program. This writes files into the project's exports folder; it never starts the editor, and nothing is sent anywhere. Your media is used where it is: keep it in place, or relink.")}</p>
      <label className="sp-check"><input type="checkbox" checked={stems} onChange={(e) => setStems(e.target.checked)} />{" "}{tr("Separate audio tracks (music, vocals, each speaker)")}</label>
      <ul className="se-list" aria-label={tr("Editors")}>
        {EDITORS.map((e) => <li key={e.id}><div><b>{e.name}</b><span className="dim"> {e.how}</span></div>
          <button className="btn primary" disabled={!!sending} onClick={() => send(e.id)}>{sending === e.id ? tr("Preparing…") : tr("Send to {n}", { n: e.name.replace("Adobe ", "") })}</button></li>)}
      </ul>
      {err && <div className="error-text" role="alert">{err}</div>}
      {noFilm && onExport && <div className="sheet-actions"><button className="btn" onClick={onExport}>{tr("Export the film…")}</button></div>}
      {pkg && <div className="editor-done" role="status">
        <div className="status-ok">{pkg.target === "aftereffects" ? tr("Script and lists for") : tr("Import file for")} {pkg.app} {pkg.target === "aftereffects" ? tr("are") : tr("is")}{" "}{tr("ready.")}</div>
        <div className="dim">{pkg.steps}</div>
        <div className="dim">{pkg.shot_clips}{" "}{tr("shot")}{pkg.shot_clips === 1 ? "" : "s"}{pkg.cutaway_clips ? tr(" and {cutaway_clips} cutaway{n}", { cutaway_clips: pkg.cutaway_clips, n: pkg.cutaway_clips === 1 ? "" : "s" }) : ""}{" "}{tr("from")}{" "}{pkg.film}.
          {pkg.missing.length > 0 ? tr(" {n} shot{n2} no take yet and {n3} left out.", { n: pkg.missing.length, n2: pkg.missing.length === 1 ? " has" : "s have", n3: pkg.missing.length === 1 ? "is" : "are" }) : ""}</div>
        <button className="link" onClick={() => revealItemInDir(pkg.path)}>{pkg.target === "aftereffects" ? tr("Show the script") : tr("Show the import file")}</button>
      </div>}
      <div className="sheet-actions"><button className="btn ghost" onClick={onClose} disabled={!!sending}>{tr("Close")}</button></div>
    </Sheet>
  );
}
