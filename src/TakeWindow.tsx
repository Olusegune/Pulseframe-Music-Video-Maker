import { t } from "./i18n";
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
    <div className="tw" aria-label={t("Take window")}>
      {c.videos > 0 && <div className="tw-head">
        <b>{t("{whole} of {videos} shots show all of their take.", { whole: c.whole, videos: c.videos })}</b> {c.partial > 0
          ? <>{t("The other")}{" "}{c.partial}{" "}{t("show one part of a longer clip. For most of them the rest is only spare footage; what matters is the shots where the action builds late.")}{" "}{c.decided}{" "}{t("of")}{" "}{c.partial} {c.decided === 1 ? t("has") : t("have")}{" "}{t("a choice of yours. Pick")}{" "}<b>{t("Fit by speed")}</b>{" "}{t("to show a whole clip (a little faster),")}{" "}<b>{t("To the end")}</b>{" "}{t("to keep what the clip builds to, or leave a shot as it is if its best part comes first.")}</>
          : t("Nothing is left out.")}
      </div>}
      <div className="tw-bulk">
        <button className="btn small" disabled={busy || !attention.length} onClick={() => run("set", attention.map((r) => r.shot), { mode: "tail" })}
                title={t("Every shot with leftover footage ends on its take's last picture instead of starting on its first")}>{t("Use the end of each take")}</button>
        <button className="btn small" disabled={busy || !gentle.length} onClick={() => run("set", gentle, { mode: "speed" })}
                title={t("Only shots that need to play at most 1.25× faster to show all of their take")}>{t("Fit gentle ones by speed ({n})", { n: gentle.length })}</button>
        <button className="btn small" disabled={busy || !videos.some((r) => r.fit)} onClick={() => run("clear", videos.filter((r) => r.fit).map((r) => r.shot))}>{t("Back to the start of every take")}</button>
      </div>
      {shown.map((r) => (
        <div key={r.shot} className="tw-row">
          <span className="tw-id num">{r.shot}</span>
          <span className="tw-bar" role="img" aria-label={describeUse(r)}>
            {r.take && r.plan && r.take.seconds > 0 && (
              <i style={{ left: `${(r.plan.in_s / r.take.seconds) * 100}%`, width: `${Math.min(100, (r.plan.used_s / r.take.seconds) * 100)}%` }} />)}
          </span>
          <span className="tw-text dim">{describeUse(r)}</span>
          <select className="text-input" aria-label={t("How {shot} uses its take", { shot: r.shot })} disabled={busy || r.locked} value={r.fit?.mode ?? "head"}
                  onChange={(e) => pick(r, e.target.value as FitMode)}>
            {(Object.keys(MODE_LABEL) as FitMode[]).map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
          </select>
          {r.fit?.mode === "window" && r.take && (
            <input className="text-input tw-in" type="number" min={0} max={Math.max(0, r.take.seconds - r.slot_s)} step={0.1} defaultValue={r.fit.in_s ?? 0} disabled={busy}
                   aria-label={t("Start second for {shot}", { shot: r.shot })} onBlur={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v) && v !== r.fit?.in_s) pick(r, "window", v); }} />)}
        </div>
      ))}
      {!all && list.length > FIRST && <button className="link" onClick={() => setAll(true)}>{t("Show all {n} shots", { n: videos.length })}</button>}
      {all && <button className="link" onClick={() => setAll(false)}>{t("Show only shots with leftover footage")}</button>}
      {!list.length && <div className="dim">{t("Every shot shows all of its take.")}</div>}
      {error && <div className="error-text">{error}</div>}
    </div>
  );
}
