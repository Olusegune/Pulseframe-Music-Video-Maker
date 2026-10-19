import { useCallback, useEffect, useState } from "react";
import { api, errorText, type CheckItem, type Checkup, type PrepareResult } from "./api";
import * as I from "./icons";

export const LEVEL_TITLE: Record<CheckItem["level"], string> = { fix: "Fix first", look: "Worth a look", note: "For your information" };

/** The list in the order it is read: what to fix, what to look at, what is only a note. Pure. */
export function groupItems(items: CheckItem[]): { level: CheckItem["level"]; title: string; items: CheckItem[] }[] {
  return (["fix", "look", "note"] as const).map((level) => ({ level, title: LEVEL_TITLE[level], items: items.filter((i) => i.level === level) })).filter((g) => g.items.length);
}

/** The one sentence at the top. Pure. */
export function checkSummary(r: Pick<Checkup, "summary" | "clean">): string {
  if (r.clean) return "Nothing to fix. Every free check came back clean.";
  const { fix, look, note } = r.summary;
  return [fix ? `${fix} to fix` : "", look ? `${look} worth a look` : "", note ? `${note} for your information` : ""].filter(Boolean).join(" · ");
}

/** Check my video: every free check in one go (the Export check, pacing, the Director's review, the Supervisor), as one list with the shots each is about and the place to deal with it.
 *  It reads the project and nothing else: nothing is sent anywhere, nothing is charged, nothing is changed. */
export function CheckupSheet({ dir, onClose, onOpen, onShot, prepareFirst = false }: { dir: string; onClose: () => void; onOpen: (where: NonNullable<CheckItem["open"]>) => void; onShot: (id: string) => void; prepareFirst?: boolean }) {
  const [prepared, setPrepared] = useState<PrepareResult | null>(null);
  const [res, setRes] = useState<Checkup | null>(null);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState("");
  const run = useCallback(() => { setBusy(true); setErr(""); api.checkup(dir).then(setRes).catch((e) => setErr(errorText(e))).finally(() => setBusy(false)); }, [dir]);
  const prepare = useCallback(() => {
    setBusy(true); setErr(""); setPrepared(null);
    api.guide<PrepareResult>(dir, "prepare").then(setPrepared).catch((e) => setErr(errorText(e))).finally(() => run());
  }, [dir, run]);
  useEffect(() => { if (prepareFirst) prepare(); else run(); }, [run, prepare, prepareFirst]);
  const failed = (res?.ran ?? []).filter((r) => !r.ok);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass ck-sheet" role="dialog" aria-label="Check my video" onClick={(e) => e.stopPropagation()}>
        <div className="rv-head">
          <div><h2>Check my video</h2><p className="sub" role="status">{busy ? "Looking at everything…" : res ? checkSummary(res) : ""}</p></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
        </div>
        <p className="dim ck-free">Every free check in one go. Nothing is sent anywhere, nothing is charged and nothing is changed.</p>
        {prepared && <div className="ck-prepared" role="status"><b>Prepared, free:</b>
          {prepared.steps.map((s) => <div key={s.step} className="dim"><I.Check size={12} /> {s.step}: {s.note}</div>)}</div>}
        {busy && <div className="q-live"><span className="spin sm" /> Checking the takes, the pacing, the cuts and the Supervisor…</div>}
        {err && <div className="error-text" role="alert">{err}</div>}
        {res && groupItems(res.items).map((g) => (
          <section key={g.level} className={`ck-group ck-${g.level}`} aria-label={g.title}>
            <h3 className="perf-h">{g.title} <span className="dim">{g.items.length}</span></h3>
            {g.items.map((i) => (
              <div key={i.id} className="ck-item">
                <div className="ck-main"><b>{i.title}</b><p className="dim">{i.detail}</p>
                  {i.shots.length > 0 && <div className="ck-shots" aria-label="Shots">{i.shots.map((s) => <button key={s} className="chip" onClick={() => { onShot(s); onClose(); }}>{s}</button>)}{i.more > 0 && <span className="dim">and {i.more} more</span>}</div>}</div>
                {i.open && i.label && <button className={`btn small ${g.level === "fix" ? "primary" : ""}`} onClick={() => { onClose(); onOpen(i.open!); }}>{i.label}</button>}
              </div>))}
          </section>))}
        {res?.clean && <div className="status-ok ck-clean"><I.Check size={16} /> Ready to export.</div>}
        {failed.length > 0 && <p className="dim" role="note">{failed.map((f) => f.name).join(", ")} could not be checked ({failed.map((f) => f.error).join("; ")}). The rest ran.</p>}
        <div className="rv-foot">
          <span className="dim">{res ? `Checked: ${res.ran.filter((r) => r.ok).map((r) => r.name).join(", ")}.` : ""}</span>
          <div style={{ flex: 1 }} />
          <button className="btn" disabled={busy} onClick={prepare} title="Listens to the voices, designs the dance if there is none and runs every free check. Nothing is sent or charged.">Prepare my video (free)</button>
          <button className="btn" disabled={busy} onClick={run}>{busy ? "Checking…" : "Check again"}</button>
          <button className="btn primary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
