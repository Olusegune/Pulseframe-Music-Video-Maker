import { t } from "./i18n";
import { useEffect, useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { Sheet } from "./Sheet";
import { api, errorText } from "./api";
import { type FoundCut, addCut, kindWords, shotRanges, timeLabel, unsure } from "./importCuts";

type Info = { name: string; width: number; height: number; fps: number; frames: number; seconds: number; needs_conversion: boolean; audio: { rate: number; channels: number } | null; warnings: string[] };
type Scan = { frames: number; info: Info; cuts: FoundCut[] };
type Made = { dir: string; built: { shots: number; scenes: number; frames: number; converted: boolean }; proof: { ok: boolean; problems: string[]; covered_frames: number; frames: number } };

/**
 * Import a finished video: PULSEFRAME finds where its shots change, you correct that list, and the video becomes a project with one shot for each. The video itself is kept whole.
 * Everything here is free: nothing is generated and nothing is sent anywhere.
 */
export function VideoImport({ onClose, onOpen }: { onClose: () => void; onOpen: (dir: string) => void }) {
  const [path, setPath] = useState("");
  const [scan, setScan] = useState<Scan | null>(null);
  const [cuts, setCuts] = useState<FoundCut[]>([]);
  const [title, setTitle] = useState("");
  const [at, setAt] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [made, setMade] = useState<Made | null>(null);

  useEffect(() => {
    let off: (() => void) | undefined;
    api.onEngine((e) => { if (e.task === "videoimport" && e.message) setBusy(String(e.message)); }).then((u) => { off = u; });
    return () => off?.();
  }, []);

  const choose = async () => {
    setErr("");
    const f = await open({ multiple: false, filters: [{ name: "Video", extensions: ["mp4", "mov", "m4v", "mkv", "webm", "avi"] }] }).catch(() => null);
    if (typeof f !== "string") return;
    setPath(f); setScan(null); setMade(null); setBusy(t("Reading the video…"));
    try {
      const s = await api.importVideo<Scan>("scan", f);
      setScan(s); setCuts(s.cuts); setTitle(s.info.name.replace(/\.[^.]+$/, ""));
    } catch (x) { setErr(errorText(x)); } finally { setBusy(""); }
  };

  const ranges = useMemo(() => scan ? shotRanges(cuts, scan.frames) : [], [cuts, scan]);
  const add = () => {
    if (!scan) return;
    const r = addCut(cuts, Number(at), scan.frames);
    if (r.error) { setErr(r.error); return; }
    setErr(""); setCuts(r.cuts); setAt("");
  };
  const make = async () => {
    if (!scan) return;
    setErr(""); setBusy(t("Making the project…"));
    try { setMade(await api.importVideoMake<Made>(path, title, cuts.map((c) => c.frame), scan.info.needs_conversion)); }
    catch (x) { setErr(errorText(x)); } finally { setBusy(""); }
  };

  return (
    <Sheet onDismiss={busy ? undefined : onClose} label={t("Import a finished video")} className="videoimport" style={{ width: "min(720px, calc(100vw - 48px))" }}>
      <h2>{t("Import a finished video")}</h2>
      <p className="sub">{t("Bring in a music video that is already made and edit it here. PULSEFRAME finds the shots, keeps your video whole, and makes a project with one shot for each. It costs nothing and nothing is sent anywhere.")}</p>
      {!scan && !made && <div className="sheet-actions"><button className="btn primary" onClick={choose} disabled={!!busy}>{t("Choose a video…")}</button></div>}
      {busy && <p className="dim" role="status"><span className="spin sm" /> {busy}</p>}
      {err && <div className="error-text" role="alert">{err}</div>}
      {scan && !made && <>
        <p><b>{scan.info.name}</b> <span className="dim">{scan.info.width}×{scan.info.height} · {scan.info.fps.toFixed(2)}{" "}{t("fps ·")}{" "}{timeLabel(scan.frames)} · {scan.info.audio ? t("with sound") : t("no sound")}</span></p>
        {scan.info.warnings.map((w) => <p key={w} className="dim">{w}</p>)}
        <label className="vi-title">{t("Project name")}{" "}<input className="text-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></label>
        <h3>{ranges.length}{" "}{t("shots found")}{" "}<span className="dim">{t("(untick a cut that is not really a cut)")}</span></h3>
        <ul className="vi-cuts" aria-label={t("Shots found")}>
          <li><b>{t("Shot 1")}</b> <span className="dim">{t("starts at")}{" "}{timeLabel(0)}</span></li>
          {cuts.map((c, i) => <li key={c.frame}><label>
            <input type="checkbox" checked onChange={() => setCuts(cuts.filter((x) => x !== c))} aria-label={t("Keep the cut at {n}", { n: timeLabel(c.frame) })} />
            <b>{" "}{t("Shot")}{" "}{i + 2}</b> <span className="dim">{t("starts at")}{" "}{timeLabel(c.frame)}, {kindWords(c)}{unsure(c) ? t(" · check this one") : ""}</span></label></li>)}
        </ul>
        <div className="vi-add"><label>{t("Add a cut at (seconds)")}{" "}<input className="text-input" inputMode="decimal" value={at} onChange={(e) => setAt(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} style={{ width: 90 }} /></label>
          <button className="btn ghost" onClick={add} disabled={!at.trim() || !!busy}>{t("Add cut")}</button></div>
        <div className="sheet-actions"><button className="btn ghost" onClick={onClose} disabled={!!busy}>{t("Cancel")}</button>
          <button className="btn primary" onClick={make} disabled={!!busy || !title.trim() || !scan.info.audio}>{t("Make the project")}</button></div>
      </>}
      {made && <>
        <p><b>{t("{shots} shots in {scenes} parts.", { shots: made.built.shots, scenes: made.built.scenes })}</b> {made.proof.ok
          ? t("Checked: every one of the video's {frames} frames is in the project once, in order.", { frames: made.proof.frames })
          : t("The project was made, but one check did not pass:")}</p>
        {!made.proof.ok && <ul>{made.proof.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        <p className="dim">{t("Titles, effects and the colour grade of the original are part of its picture, so they stay in every shot. Your original file is kept whole inside the project.")}</p>
        <div className="sheet-actions"><button className="btn primary" onClick={() => onOpen(made.dir)}>{t("Open the project")}</button></div>
      </>}
    </Sheet>
  );
}
