import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errorText, fmtTime, type LightShot, type LightingPlan } from "./api";
import * as I from "./icons";
import { applySentence, lightColour, sceneLine, targets } from "./lightingView";

/** The strip of light across the film: one block per shot, as wide as the shot is long, coloured by the planned light. */
export function LightStrip({ shots, onPick }: { shots: LightShot[]; onPick?: (id: string) => void }) {
  const total = Math.max(0.1, shots.reduce((a, s) => a + Math.max(0.1, s.end - s.start), 0));
  return (
    <div className="lt-strip" role="img" aria-label={`The planned light across ${shots.length} shots`}>
      {shots.map((s) => (
        <button key={s.shot} className={`lt-seg ${s.user_set ? "own" : ""}`} onClick={() => onPick?.(s.shot)}
                style={{ flexGrow: Math.max(0.1, s.end - s.start) / total * 1000, background: lightColour(s) }}
                title={`${s.shot} · ${s.label} · ${s.design.label}, about ${s.design.kelvin} K`} aria-label={`${s.shot}: ${s.label}, ${s.design.label}`} />))}
    </div>
  );
}

/** Light the story: the mood the app read in every shot and the light it plans for it, scene by scene. Apply all, or only the shots you tick. */
export function LightingSheet({ dir, onClose, onChanged, onSelect }: { dir: string; onClose: () => void; onChanged?: () => void; onSelect?: (id: string) => void }) {
  const [plan, setPlan] = useState<LightingPlan | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [err, setErr] = useState("");
  const [canUndo, setCanUndo] = useState(false);
  const load = useCallback(() => api.lighting<LightingPlan>(dir, "plan").then(setPlan).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { load(); }, [load]);

  const pick = useMemo(() => (plan ? targets(plan, ticked, overwrite) : null), [plan, ticked, overwrite]);
  const toggle = (id: string) => setTicked((t) => { const n = new Set(t); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const run = async (what: "apply" | "undo") => {
    setBusy(true); setErr(""); setDone("");
    try {
      if (what === "apply") {
        const r = await api.lighting<{ changed: string[]; skipped: string[] }>(dir, "apply", { shots: ticked.size ? [...ticked] : undefined, overwrite });
        setDone(`Planned light written to ${r.changed.length} shot${r.changed.length === 1 ? "" : "s"}${r.skipped.length ? `; ${r.skipped.length} you chose yourself were left alone` : ""}. Render a shot again to see its new light.`);
        setCanUndo(r.changed.length > 0); setTicked(new Set());
      } else {
        const r = await api.lighting<{ restored: string[]; more: boolean }>(dir, "undo");
        setDone(`Put back ${r.restored.length} shot${r.restored.length === 1 ? "" : "s"} as they were.`); setCanUndo(r.more);
      }
      await load(); onChanged?.();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };

  const byScene = useMemo(() => {
    const m = new Map<number, LightShot[]>();
    for (const s of plan?.shots ?? []) m.set(s.scene, [...(m.get(s.scene) ?? []), s]);
    return [...m.entries()];
  }, [plan]);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet glass lighting-sheet" role="dialog" aria-label="Light the story" onClick={(e) => e.stopPropagation()}>
        <div className="rv-head">
          <div>
            <h2>Light the story</h2>
            <p className="sub">The app reads the mood of every shot, from the feeling, the words, the action, the performance and how loud the song is, and plans the light to match.
              A scene keeps one light unless the mood really turns.</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><I.Close /></button>
        </div>
        {!plan && !err && <div className="dim" style={{ padding: 16 }}><span className="spin sm" /> Reading the mood of each shot…</div>}
        {plan && !plan.count && <div className="review-empty">There is no shot plan yet. Press Direct My Video first.</div>}
        {plan && plan.count > 0 && pick && <>
          <LightStrip shots={plan.shots} onPick={(id) => document.getElementById(`lt-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" })} />
          <div className="lt-legend dim">Left to right is the film. Each block is coloured by the light and the mood; darker blocks are higher contrast. Click one to jump to its shot.</div>
          <div className="lt-list">
            {byScene.map(([scene, rows]) => {
              const info = plan.scenes.find((x) => x.scene === scene);
              return (
                <section key={scene} className="lt-scene">
                  <h3 className="perf-h">Scene {scene} <span className="dim" style={{ textTransform: "none", letterSpacing: 0 }}>{info?.heading}{info ? ` · ${sceneLine(info)}` : ""}</span></h3>
                  {rows.map((s) => (
                    <label key={s.shot} id={`lt-${s.shot}`} className={`lt-row ${ticked.has(s.shot) ? "on" : ""}`}>
                      <input type="checkbox" checked={ticked.has(s.shot)} onChange={() => toggle(s.shot)} aria-label={`Select shot ${s.shot}`} />
                      <span className="lt-swatch" style={{ background: lightColour(s) }} aria-hidden="true" />
                      <span className="lt-main">
                        <span className="lt-top"><b className="num">{s.shot}</b> <span className="dim num">{fmtTime(s.start)}</span> <span className="chip">{s.label}</span>
                          <span className="lt-light">{s.design.label} · {s.design.kelvin} K</span>
                          {s.user_set && <span className="chip warn" title="You chose this light yourself">your choice</span>}
                          {s.held && <span className="chip" title="Held at the scene's mood so the light doesn't flicker">held steady</span>}</span>
                        <span className="lt-why dim">{s.why}</span>
                        <span className="lt-words">{s.design.wording}</span>
                      </span>
                      <button className="btn ghost small" onClick={(e) => { e.preventDefault(); onSelect?.(s.shot); onClose(); }}>Show</button>
                    </label>))}
                </section>);
            })}
          </div>
          <div className="lt-foot">
            <p className="lt-apply" role="status">{applySentence(pick, ticked.size, overwrite)}</p>
            {plan.user_set > 0 && <label className="lt-over"><input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} /> Also replace the {plan.user_set} light{plan.user_set === 1 ? "" : "s"} I chose myself</label>}
            <div className="lt-buttons">
              {canUndo && <button className="btn ghost" disabled={busy} onClick={() => run("undo")}>Undo</button>}
              {ticked.size > 0 && <button className="btn ghost" onClick={() => setTicked(new Set())}>Clear selection</button>}
              <button className="btn primary" disabled={busy || !pick.targets.length} onClick={() => run("apply")}>
                {ticked.size ? `Use for ${pick.targets.length} selected` : `Use the plan for all ${pick.targets.length}`}</button>
            </div>
          </div>
        </>}
        {done && <div className="note ok" role="status"><I.Check size={14} /> {done}</div>}
        {err && <div className="error-text" role="alert">{err}</div>}
      </div>
    </div>
  );
}
