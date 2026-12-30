import { t, pluralS } from "./i18n";
import { useState } from "react";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { api, errorText } from "./api";
import * as I from "./icons";

type Check = { file: string; ok: boolean; clips?: number; media?: number; problems: string[] };
type Otio = { files: string[]; folder: string; shot_clips: number; cutaway_clips: number; missing: string[]; notes: string[]; check: Check[] };
type Estimate = { files: number; bytes: number; free_bytes: number; room: boolean; missing: string[] };
type Portable = { folder: string; files: number; bytes: number; timelines: string[]; missing: string[]; notes: string[]; check: Check };

const mb = (n: number) => (n >= 1 << 30 ? `${(n / (1 << 30)).toFixed(1)} GB` : `${Math.max(1, Math.round(n / (1 << 20)))} MB`);

export function checkLine(c: Check): string {
  return c.ok ? `${c.file}: read back, ${c.clips ?? 0} clip${c.clips === 1 ? "" : "s"}, nothing missing` : `${c.file}: ${c.problems.length} problem${c.problems.length === 1 ? "" : "s"}`;
}

/**
 * The open-format side of "Edit it further": OpenTimelineIO files, and a folder that can be moved to another computer. Each file is read back after it is written and the result is shown. A
 * portable package copies media, so it says how much first and waits for a click; it never overwrites a folder.
 */
export function EditorBridge({ dir, film, stems }: { dir: string; film: string | undefined; stems: boolean }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [otio, setOtio] = useState<Otio | null>(null);
  const [est, setEst] = useState<Estimate | null>(null);
  const [pkg, setPkg] = useState<Portable | null>(null);
  const data = { film, stems };
  const run = async <T,>(what: string, f: () => Promise<T>, done: (r: T) => void) => { setErr(""); setBusy(what); try { done(await f()); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); } };
  const checks = [...(otio?.check ?? []), ...(pkg ? [pkg.check] : [])];
  return (
    <div className="editor-send" aria-label={t("Open formats")}>
      <span className="dim">{t("Open formats:")}</span>
      <button className="btn sm" disabled={!film || !!busy} title={t("OpenTimelineIO, an open format DaVinci Resolve imports: one file for the film and one for its shots, read back after writing")}
        onClick={() => run("otio", () => api.editorBridge<Otio>(dir, "otio", data), (r) => { setOtio(r); setPkg(null); setEst(null); })}>{busy === "otio" ? t("Writing…") : t("Timeline files (OTIO)")}</button>
      <button className="btn sm" disabled={!film || !!busy} title={t("A folder you can move to another computer: the media copied in, timelines that find it, and a list that proves the copy is whole")}
        onClick={() => run("estimate", () => api.editorBridge<Estimate>(dir, "estimate", data), (r) => { setEst(r); setPkg(null); setOtio(null); })}>{busy === "estimate" ? t("Measuring…") : t("Portable package…")}</button>
      {err && <div className="error-text" role="alert">{err}</div>}
      {est && !pkg && <div className="editor-done" role="group" aria-label={t("Portable package")}>
        <div className="dim">{t("This copies")}{" "}{est.files}{" "}{t("media file")}{est.files === 1 ? "" : pluralS}, {mb(est.bytes)}{t(", into a new folder in this project's exports. Nothing is overwritten.")}{!est.room ? t(" The drive does not have room for it.") : ""}</div>
        <button className="btn sm" disabled={!est.room || !!busy} onClick={() => run("portable", () => api.editorBridge<Portable>(dir, "portable", data), (r) => { setPkg(r); setEst(null); })}>{busy === "portable" ? t("Copying…") : t("Copy {n} and make it", { n: mb(est.bytes) })}</button>
        <button className="link" onClick={() => setEst(null)}>{t("Cancel")}</button>
      </div>}
      {(otio || pkg) && <div className="editor-done">
        <div className={checks.every((c) => c.ok) ? "status-ok" : "error-text"} role="status"><I.Check size={16} /> {pkg ? t("Portable package is ready") : t("Timeline files are ready")}</div>
        {checks.map((c) => <div key={c.file} className="dim">{checkLine(c)}</div>)}
        {checks.flatMap((c) => c.problems.map((p) => <div key={`${c.file}${p}`} className="ad-warn">{p}</div>))}
        {(otio?.missing ?? pkg?.missing ?? []).length > 0 && <div className="dim">{(otio?.missing ?? pkg?.missing ?? []).length}{" "}{t("shot(s) have no take yet and are left out of the shots timeline.")}</div>}
        {pkg && <div className="dim">{pkg.files}{" "}{t("media files,")}{" "}{mb(pkg.bytes)}{t(". Move or copy the whole folder; keep media/ beside the .otio files.")}</div>}
        <button className="link" onClick={() => revealItemInDir(pkg ? pkg.folder : otio!.files[0])}>{t("Show in folder")}</button>
      </div>}
    </div>
  );
}
