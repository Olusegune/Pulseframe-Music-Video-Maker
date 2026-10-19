import { useState } from "react";
import { api, errorText, type FitRow } from "./api";
import { choiceFor, completeness, describeUse, gentleShots, MODE_LABEL, needsAttention, type FitMode } from "./takeWindowMath";

const FIRST = 6;

/** Which part of each take a shot shows. A take is usually longer than its shot; this is where you choose what the film keeps, and see what it leaves out. */
export function TakeWindowPanel({ dir, rows, onChanged }: { dir: string; rows: FitRow[]; onChanged: () => void }) {
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const attention = needsAttention(rows);
  const videos = rows.filter((r) => r.take?.kind === "video" || r.take?.kind === "lipsync");
  const list = all ? videos : attention;
  const shown = all || list.length <= FIRST ? list : list.slice(0, FIRST);
  const gentle = gentleShots(rows);
  const c = completeness(rows);

  const run = async (action: "set" | "clear", shots: string[], fit?: Record<string, unknown>) => {
    if (!shots.length) return;
    setBusy(true); setError("");
    try { await api.fit(dir, action, { shots, fit }); onChanged(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const pick = (r: FitRow, mode: FitMode, start = r.fit?.in_s ?? 0) => run("set", [r.shot], choiceFor(mode, start) as unknown as Record<string, unknown>);

  return (
    <div className="tw" aria-label="Take window">
      {c.videos > 0 && <div className="tw-head">
        <b>{c.whole} of {c.videos} shots show all of their take.</b> {c.partial > 0
          ? <>The other {c.partial} show one part of a longer clip. For most of them the rest is only spare footage; what matters is the shots where the action builds late. {c.decided} of {c.partial} {c.decided === 1 ? "has" : "have"} a choice of yours. Pick <b>Fit by speed</b> to show a whole clip (a little faster), <b>To the end</b> to keep what the clip builds to, or leave a shot as it is if its best part comes first.</>
          : "Nothing is left out."}
      </div>}
      <div className="tw-bulk">
        <button className="btn small" disabled={busy || !attention.length} onClick={() => run("set", attention.map((r) => r.shot), { mode: "tail" })}
                title="Every shot with leftover footage ends on its take's last picture instead of starting on its first">Use the end of each take</button>
        <button className="btn small" disabled={busy || !gentle.length} onClick={() => run("set", gentle, { mode: "speed" })}
                title="Only shots that need to play at most 1.25× faster to show all of their take">Fit gentle ones by speed ({gentle.length})</button>
        <button className="btn small" disabled={busy || !videos.some((r) => r.fit)} onClick={() => run("clear", videos.filter((r) => r.fit).map((r) => r.shot))}>Back to the start of every take</button>
      </div>
      {shown.map((r) => (
        <div key={r.shot} className="tw-row">
          <span className="tw-id num">{r.shot}</span>
          <span className="tw-bar" role="img" aria-label={describeUse(r)}>
            {r.take && r.plan && r.take.seconds > 0 && (
              <i style={{ left: `${(r.plan.in_s / r.take.seconds) * 100}%`, width: `${Math.min(100, (r.plan.used_s / r.take.seconds) * 100)}%` }} />)}
          </span>
          <span className="tw-text dim">{describeUse(r)}</span>
          <select className="text-input" aria-label={`How ${r.shot} uses its take`} disabled={busy || r.locked} value={r.fit?.mode ?? "head"}
                  onChange={(e) => pick(r, e.target.value as FitMode)}>
            {(Object.keys(MODE_LABEL) as FitMode[]).map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
          </select>
          {r.fit?.mode === "window" && r.take && (
            <input className="text-input tw-in" type="number" min={0} max={Math.max(0, r.take.seconds - r.slot_s)} step={0.1} defaultValue={r.fit.in_s ?? 0} disabled={busy}
                   aria-label={`Start second for ${r.shot}`} onBlur={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v) && v !== r.fit?.in_s) pick(r, "window", v); }} />)}
        </div>
      ))}
      {!all && list.length > FIRST && <button className="link" onClick={() => setAll(true)}>Show all {videos.length} shots</button>}
      {all && <button className="link" onClick={() => setAll(false)}>Show only shots with leftover footage</button>}
      {!list.length && <div className="dim">Every shot shows all of its take.</div>}
      {error && <div className="error-text">{error}</div>}
    </div>
  );
}
