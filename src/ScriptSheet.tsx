import { t as tr } from "./i18n";
import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { open } from "@tauri-apps/plugin-dialog";
import { api, errorText, type LoadedProject, type ScriptPreview } from "./api";
import * as I from "./icons";
import { ask } from "./ask";

/** What the preview says in one line. Pure. */
export function previewSummary(p: Pick<ScriptPreview, "scenes" | "shots" | "numbered_shots" | "planned">): string {
  const sc = p.scenes.length;
  const numbered = p.numbered_shots ?? 0;
  const found = tr("Found {sc} {n} and {shots} {n2}{n3}.", { sc, n: sc === 1 ? tr("scene") : tr("scenes"), shots: p.shots, n2: p.shots === 1 ? tr("shot") : tr("shots"), n3: numbered ? tr(" ({n} numbered)", { n: numbered }) : "" });
  if (!p.planned) return found;
  return `${found} On the song: ${p.planned.shots} ${p.planned.shots === 1 ? "shot" : "shots"}${p.planned.merged > 0 ? tr(", {merged} very short {n} joined to a neighbour so each can be seen (nothing is dropped)", { merged: p.planned.merged, n: p.planned.merged === 1 ? tr("one") : tr("ones") }) : ""}.`;
}

/** Opens the script sheet from anywhere in the Studio (Creative Directions, Materials). */
export const openScriptSheet = () => window.dispatchEvent(new Event("pf-open-script"));

/**
 * Add or replace the project's script from the Studio. The screenplay's scenes and shots are placed on the song.
 * A current plan is archived (its takes stay in the project, but no longer attach to the new shots).
 */
export function ScriptSheet({ project, onClose, onDone }: { project: LoadedProject; onClose: () => void; onDone: () => void }) {
  const [tab, setTab] = useState<"paste" | "upload">("paste");
  const [text, setText] = useState("");
  const [file, setFile] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [noScenes, setNoScenes] = useState(false);
  const [pv, setPv] = useState<ScriptPreview | null>(null);
  const [pvBusy, setPvBusy] = useState(false);
  const [pvOpen, setPvOpen] = useState(false);
  const plan = project.directed ?? project.production;
  const shots = plan?.scenes.reduce((n, s) => n + s.shots.length, 0) ?? 0;
  const takes = (project.jobs ?? []).filter((j) => j.state === "ready" && j.kind !== "image").length;
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [busy, onClose]);

  const choose = async () => {
    const f = await open({ filters: [{ name: "Script", extensions: ["pdf", "txt", "md", "fountain"] }] });
    if (typeof f === "string") { setFile(f); setError(""); setNoScenes(false); }
  };
  useEffect(() => {      // what will be read, shown before anything is changed: scenes, shots, and how they sit on the song
    const has = tab === "paste" ? text.trim().length > 20 : !!file;
    if (!has) { setPv(null); return; }
    let live = true;
    setPvBusy(true);
    const t = setTimeout(() => {
      api.previewScript(project.dir, tab === "paste" ? { text } : { path: file! })
        .then((r) => { if (live) setPv(r); }).catch(() => { if (live) setPv(null); }).finally(() => { if (live) setPvBusy(false); });
    }, tab === "paste" ? 450 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [tab, text, file, project.dir]);
  const ready = (tab === "paste" ? text.trim().length > 20 : !!file) && !pvBusy && pv?.ok !== false;
  const adopt = async () => {
    if (!project.song_map) { setError(tr("PULSEFRAME needs to listen to the song first.")); return; }
    if (plan && !await ask(tr("Replace the current plan ({shots} shots{n}) with this script?\n\n", { shots, n: takes ? tr(", {takes} rendered takes", { takes }) : "" }) +
      tr("The current plan, its takes and keyframes are archived in the project folder, not deleted."))) return;
    setBusy(true); setError(""); setNoScenes(false);
    try {
      await api.adoptScript(project.dir, tab === "paste" ? { text } : { path: file! });
      onDone();
    } catch (e) {
      const msg = errorText(e);
      setError(msg); setNoScenes(/No scenes/.test(msg) && tab === "paste");
    } finally { setBusy(false); }
  };
  const useAsBrief = async () => {
    const ob = project.project.onboarding ?? { stage: "done" as const, done: [], skipped: [] };
    try { await api.setOnboarding(project.dir, { ...ob, concept: "propose", concept_notes: text.trim().slice(0, 2000) }); onDone(); }
    catch (e) { setError(errorText(e)); }
  };

  return (
    <Sheet onDismiss={() => !busy && onClose()} label={tr("Add a script")} className="script-sheet">
        <div className="vs-head"><h2>{project.project.script ? tr("Replace the script") : tr("Add a script")}</h2><div style={{ flex: 1 }} />
          <button className="icon-btn" onClick={onClose} aria-label={tr("Close")} disabled={busy}><I.Close size={18} /></button></div>
        <p className="sub">{tr("Scenes and shots you've written are followed exactly and placed on the song's beats.")}
          {project.project.script && <>{" "}{tr("Current script:")}{" "}<b>{project.project.script}</b>.</>}</p>
        <div className="wiz-tabs" role="tablist" style={{ gridTemplateColumns: "1fr 1fr", marginBottom: 12 }}>
          <button role="tab" aria-selected={tab === "paste"} className={tab === "paste" ? "on" : ""} onClick={() => setTab("paste")}><I.Doc size={17} />{" "}{tr("Paste Script")}</button>
          <button role="tab" aria-selected={tab === "upload"} className={tab === "upload" ? "on" : ""} onClick={() => setTab("upload")}><I.Upload size={17} />{" "}{tr("Upload File")}</button>
        </div>
        {tab === "paste" ? (
          <div className="wiz-editor-wrap">
            <textarea className="wiz-editor mono" autoFocus value={text} onChange={(e) => { setText(e.target.value); setNoScenes(false); }} aria-label={tr("Script")}
                      placeholder={tr("INT. THE BLUE HOUR JAZZ CLUB - NIGHT\nSHOT 1: Wide on the stage. A singer steps to the microphone.\nCAMERA: slow push in   PERFORMANCE: calm   LYRIC: \"I no wan break\"\nSHOT 2: Close on the pianist's hands.")} />
            <div className="wiz-editor-foot"><span>{tr("Scene headings (INT., EXT., INT./EXT. or SCENE 1) and numbered shots (SHOT 1:, SHOT 01 —)")}</span><span className="num">{tr("{n} characters", { n: text.length.toLocaleString() })}</span></div>
          </div>
        ) : (
          <div className="wiz-card">
            {file ? <div className="wiz-row"><I.Doc size={20} /><b style={{ wordBreak: "break-all" }}>{file.split(/[\\/]/).pop()}</b></div>
              : <p className="dim" style={{ marginTop: 0 }}>{tr("A PDF, TXT, Markdown or Fountain screenplay. The original file is not changed.")}</p>}
            <button className="btn" style={{ marginTop: 10 }} onClick={choose}><I.Upload size={15} /> {file ? tr("Choose another file") : tr("Choose script file")}</button>
          </div>
        )}
        {project.song_map && !(project.song_map.lyrics ?? []).length && <p className="dim" style={{ fontSize: 12.5, marginTop: 10 }}>
          <I.Alert size={12} />{" "}{tr("This project has no lyrics yet. Scenes are timed most precisely when PULSEFRAME can match each scene's dialogue to the line where it's sung; without lyrics they are spread across the song.")}</p>}
        {plan && <p className="dim" style={{ fontSize: 12.5, marginTop: 10 }}><I.Alert size={12} />{" "}{tr("This project already has a plan (")}{shots}{" "}{tr("shots")}{takes ? tr(", {takes} rendered takes", { takes: takes }) : ""}{tr("). It will be archived, not deleted; the new shots start fresh.")}</p>}
        {pvBusy && <p className="dim" role="status" style={{ marginTop: 10 }}>{tr("Reading the script…")}</p>}
        {pv?.ok && !pvBusy && (
          <div className="sp-preview" role="status">
            <b>{previewSummary(pv)}</b>
            <button className="link" onClick={() => setPvOpen((v) => !v)} aria-expanded={pvOpen}>{pvOpen ? tr("Hide the list") : tr("Show the scenes")}</button>
            {pvOpen && <ol className="sp-scenes">{pv.scenes.map((s) => (
              <li key={s.number}><b>{s.heading}</b> <span className="dim">{s.shots} {s.shots === 1 ? tr("shot") : tr("shots")}{s.hint ? tr(" · {n}:{n2} to {n3}:{n4}", { n: Math.floor(s.hint[0] / 60), n2: String(Math.floor(s.hint[0] % 60)).padStart(2, "0"), n3: Math.floor(s.hint[1] / 60), n4: String(Math.floor(s.hint[1] % 60)).padStart(2, "0") }) : ""}</span>
                <div className="dim">{s.first}</div></li>))}</ol>}
            {pv.characters && pv.characters.length > 0 && <div className="dim">{tr("Cast found:")}{" "}{pv.characters.join(", ")}</div>}
          </div>)}
        {pv && !pv.ok && !pvBusy && (
          <div className="error-text sp-reason" role="alert">
            <b>{tr("Nothing could be read as scenes and shots.")}</b> {pv.reason}
            <div className="dim">{tr("PULSEFRAME reads scene headings (INT., EXT., INT./EXT. or SCENE 1), numbered shots (SHOT 1:, SHOT 01 —), camera notes (CAMERA — WIDE SHOT) and action paragraphs. For example:")}</div>
            <pre className="sp-example">{pv.example}</pre>
          </div>)}
        {error && !(pv && !pv.ok) && <div className="error-text" role="alert" style={{ marginTop: 10 }}>{error}</div>}
        {(noScenes || (pv && !pv.ok && tab === "paste")) && <div className="wiz-card wiz-row" style={{ marginTop: 10 }}>
          <span style={{ flex: 1 }}>{tr("Use this text as the brief for PULSEFRAME's creative directions instead?")}</span>
          <button className="btn" onClick={useAsBrief}>{tr("Use as brief")}</button></div>}
        <div className="sheet-actions" style={{ marginTop: 14 }}>
          <button className="btn ghost" onClick={onClose} disabled={busy}>{tr("Cancel")}</button>
          <button className="btn primary" onClick={adopt} disabled={!ready || busy}>{busy ? tr("Placing scenes on the song…") : tr("Use this script")}</button>
        </div>
      </Sheet>
  );
}
