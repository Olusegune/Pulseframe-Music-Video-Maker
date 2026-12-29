import { t as tr } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { ListEmpty, ListGroup, ListRow, ListSheet, ShotChips } from "./ListSheet";
import { api, errorText, type WatchPlan, type WatchResult } from "./api";

const TITLE = { fix: tr("Fix first"), look: tr("Worth a look"), note: tr("For your information") } as const;

/** 83.5 -> "1:24". Pure. */
export function clock(s: number): string {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** The price in words. Pure. */
export function priceWords(usd: number): string {
  return usd < 0.01 ? tr("under 1 cent") : `about $${usd.toFixed(2)}`;
}

/** Watch my film: a small preview of one part of the film, with its sound, goes to Google Gemini, which says what it saw and heard, by time.
 *  The sheet is the confirmation: it says who gets what, for which part and at what price, and nothing is sent until the main button is pressed.
 *  What comes back is notes only. Nothing in the film changes. */
export function WatchFilmSheet({ dir, onClose, onShot }: { dir: string; onClose: () => void; onShot: (id: string) => void }) {
  const [plan, setPlan] = useState<WatchPlan | null>(null);
  const [from, setFrom] = useState("0");
  const [to, setTo] = useState("60");
  const [res, setRes] = useState<WatchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => { api.watchLast(dir).then((r) => { if (r.findings.length || r.summary) setRes(r); }).catch(() => undefined); }, [dir]);
  useEffect(() => {
    let alive = true;
    setPlan(null);
    const a = Number(from), b = Number(to);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return;
    const t = setTimeout(() => { api.watchPlan(dir, a, b).then((p) => { if (alive) { setPlan(p); setErr(""); } }).catch((e) => { if (alive) setErr(errorText(e)); }); }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [dir, from, to]);

  const send = useCallback(() => {
    if (!plan) return;
    setBusy(true); setErr("");
    api.watchRun(dir, plan.start, plan.end, plan.code).then(setRes).catch((e) => setErr(errorText(e))).finally(() => setBusy(false));
  }, [dir, plan]);

  const groups = (["fix", "look", "note"] as const).map((l) => ({ level: l, items: (res?.findings ?? []).filter((f) => f.level === l) })).filter((g) => g.items.length);
  return (
    <ListSheet label={tr("Watch my film")} title={tr("Watch my film")} className="wf-sheet" onClose={onClose}
               status={busy ? "Watching…" : res?.at ? tr("Notes from {at}{n}", { at: res.at, n: res.start != null ? tr(", {n} to {n2}", { n: clock(res.start), n2: clock(res.end ?? 0) }) : "" }) : ""}
               intro={tr("An AI watches a small preview of one part of your film, with its sound, and tells you what it saw and heard. It only writes notes. Nothing in your film changes.")}
               foot={<>
                 {res && <button className="btn" disabled={busy} onClick={() => { api.watchClear(dir).then(() => setRes(null)).catch((e) => setErr(errorText(e))); }}>{tr("Clear the notes")}</button>}
                 <button className="btn" onClick={onClose}>{tr("Close")}</button>
                 <button className="btn primary" disabled={busy || !plan} onClick={send}>{busy ? tr("Watching…") : plan ? tr("Send and watch ({n})", { n: priceWords(plan.usd) }) : tr("Send and watch")}</button></>}>
      <section className="wf-ask" aria-label={tr("What will be sent")}>
        <div className="wf-part">
          <label>{tr("From (seconds)")}<input type="number" min={0} step={1} value={from} onChange={(e) => { setPlan(null); setFrom(e.target.value); }} disabled={busy} /></label>
          <label>{tr("To (seconds)")}<input type="number" min={0} step={1} value={to} onChange={(e) => { setPlan(null); setTo(e.target.value); }} disabled={busy} /></label>
          {plan && <span className="dim">{clock(plan.start)}{" "}{tr("to")}{" "}{clock(plan.end)} · {Math.round(plan.seconds)}{" "}{tr("s of")}{" "}{Math.round(plan.total)}{" "}{tr("s (up to")}{" "}{plan.max_seconds}{" "}{tr("s at once)")}</span>}
        </div>
        {plan && <ul className="wf-facts">
          <li><b>{tr("Goes to:")}</b> {plan.recipient} ({plan.model}{tr("), with your own Google key.")}</li>
          <li><b>{tr("What is sent:")}</b> {plan.sends}</li>
          <li><b>{tr("What is kept:")}</b> {plan.keeps}</li>
          <li><b>{tr("Price:")}</b> {priceWords(plan.usd)}{tr(", charged to your Google account. This is an estimate.")}</li>
          <li><b>{tr("What changes:")}</b> {plan.changes}</li></ul>}
      </section>
      {busy && <div className="q-live"><span className="spin sm" />{" "}{tr("Making the preview and waiting for the answer. This can take a minute.")}</div>}
      {err && <div className="error-text" role="alert">{err}</div>}
      {res?.summary && <p className="wf-summary" role="note"><b>{tr("In short:")}</b> {res.summary}</p>}
      {groups.map((g) => (
        <ListGroup key={g.level} title={TITLE[g.level]} count={g.items.length} tone={g.level}>
          {g.items.map((f) => (
            <ListRow key={f.id} tone={g.level} title={`${clock(f.start)}${f.end > f.start ? `–${clock(f.end)}` : ""}  ${f.title}`} detail={`${f.kind_label}. ${f.detail}`.trim()}
                     shots={<ShotChips shots={f.shots} onShot={(s) => { onShot(s); onClose(); }} />} />))}
        </ListGroup>))}
      {res && !groups.length && <ListEmpty>{tr("Nothing came up in this part.")}</ListEmpty>}
    </ListSheet>
  );
}
