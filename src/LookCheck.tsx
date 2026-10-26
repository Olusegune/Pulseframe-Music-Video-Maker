import { useCallback, useEffect, useState } from "react";
import { api, errorText, type KeyframeCheck, type LookFinding } from "./api";
import * as I from "./icons";
import { ask } from "./ask";

/** The free look check over the keyframes, shown in the keyframe review: a bad look is cheapest to catch while only pictures exist.
 *  Fixes that cost nothing run here; making stills again is handed to the parent, which shows the price and asks like any other batch. */
export function LookCheck({ dir, shots, signature, busy, quiet, onReroll, onColourMatch }: {
  dir: string; shots: string[]; signature: string; busy?: boolean;
  quiet?: boolean;                                                         // beside a price: say nothing unless something is wrong
  onReroll?: (shots: string[], note: string) => void; onColourMatch?: () => void;
}) {
  const [r, setR] = useState<KeyframeCheck | null>(null);
  const [err, setErr] = useState("");
  const [working, setWorking] = useState(false);
  const [faces, setFaces] = useState<{ findings: LookFinding[]; people: number } | null>(null);
  const run = useCallback(() => {
    setWorking(true);
    return api.keyframeCheck(dir, "check", { shots }).then((x) => { setR(x); setErr(""); }).catch((e) => setErr(errorText(e))).finally(() => setWorking(false));
  }, [dir, shots]);
  useEffect(() => {   // again whenever the pictures in play change (new stills, a different choice), once they have settled
    if (!signature) { setR(null); return; }
    const t = setTimeout(() => { void run(); }, 400);
    return () => clearTimeout(t);
  }, [signature]);   // eslint-disable-line react-hooks/exhaustive-deps

  const fix = async (f: LookFinding) => {
    if (f.fix === "colour_match") { onColourMatch?.(); return; }
    setErr(""); setWorking(true);
    try { setR(await api.keyframeCheck(dir, "fix", { fix: f.fix })); } catch (e) { setErr(errorText(e)); } finally { setWorking(false); }
  };
  /** Opt-in and not free: it sends small copies of each person's keyframes to the AI brain's vision model, so it says so and asks first. */
  const compareFaces = async () => {
    setErr(""); setWorking(true);
    try {
      const p = await api.keyframeFaces(dir, "faces_plan", { shots });
      if (p.empty) { setErr(p.empty); return; }
      if (!p.can) { setErr(p.reason); return; }
      const who = Object.entries(p.people).map(([n, c]) => `${n} (${c})`).join(", ");
      if (!(await ask(`Compare faces across shots?

This sends ${p.pictures} small pictures of ${who} to your AI brain's vision model, which tells you who looks like a different person or is dressed differently. It is a model's opinion, not proof.

Cost: a few cents. Nothing is rendered.`))) return;
      const r = await api.keyframeFaces(dir, "faces", { shots });
      setFaces({ findings: r.findings, people: Object.keys(r.people).length });
    } catch (e) { setErr(errorText(e)); } finally { setWorking(false); }
  };
  const label = (f: LookFinding) => f.fix === "neutralise" ? "Neutralise when exporting" : f.fix === "denoise" ? "Smooth when exporting" : "Open Colour match";

  if (!signature) return null;
  if (quiet && !err && !(r?.findings.length)) return null;
  return (
    <section className="lc" aria-label="Look check">
      <div className="lc-head">
        <b>Look check</b><span className="dim"> {quiet ? "of the keyframes this video starts from (free)" : "free, on this computer"}</span>
        {working && <span className="spin sm" role="status" aria-label="Checking the look" />}
        <div style={{ flex: 1 }} />
        <button className="link" disabled={working} onClick={() => void run()}>Check again</button>
      </div>
      {r && r.checked === 0 && <p className="dim">No keyframes to look at yet.</p>}
      {r && r.checked > 0 && r.findings.length === 0 && (
        <p className="lc-ok"><I.Check size={12} /> No problems found in {r.checked} keyframe{r.checked === 1 ? "" : "s"}. Faces are not compared here: use Compare faces below for a model's opinion.</p>)}
      {[...(r?.findings ?? []), ...(faces?.findings ?? [])].map((f) => (
        <div key={f.id} className={`lc-item ${f.applied ? "done" : f.level}`}>
          <div className="lc-title"><b>{f.title}</b>
            {f.applied && <span className="chip ready"><I.Check size={10} /> will be fixed when you export</span>}
            <span className="dim num"> {f.shots.length === r!.checked && r!.checked > 1 ? "all shots" : f.shots.slice(0, 5).join(", ") + (f.shots.length > 5 ? ` +${f.shots.length - 5}` : "")}</span></div>
          <p>{f.advice}</p>
          <div className="lc-actions">
            {f.fix && !f.applied && <button className="btn small" disabled={working} onClick={() => void fix(f)}>{label(f)}</button>}
            {f.reroll.length > 0 && onReroll && <button className="btn small ghost" disabled={!!busy || working} title="Shows the price first; nothing is replaced, the new stills join the others"
              onClick={() => onReroll(f.reroll, f.reroll_note)}>Make {f.reroll.length === 1 ? "this still" : `these ${f.reroll.length} stills`} again…</button>}
          </div>
        </div>))}
      {faces && faces.findings.length === 0 && <p className="lc-ok"><I.Check size={12} /> The faces of {faces.people} {faces.people === 1 ? "person look" : "people look"} consistent.</p>}
      {!quiet && r && r.checked > 1 && !faces && <div className="lc-actions"><button className="btn small ghost" disabled={working} title="Opt-in. Sends small copies of each person's keyframes to your AI brain's vision model: a few cents."
        onClick={() => void compareFaces()}>Compare faces… (a few cents)</button></div>}
      {err && <div className="error-text" role="alert">{err}</div>}
    </section>
  );
}
