import { t as tr } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText } from "./api";
import { ask } from "./ask";
import { boxFromCorners, boxStyle, usableBox, type Box } from "./HandFix";

type Tool = "mask" | "layers" | "svg";
export type Nb3Run = { id: string; tool: Tool; state: "sending" | "ready" | "failed"; files: string[]; error: string | null; used?: boolean };
type Status = { runs: Nb3Run[]; ready: boolean; prices: Record<Tool, string> };

const TOOLS: { id: Tool; name: string; what: string; ask: string; go: string }[] = [
  { id: "mask", name: tr("Change one area"), what: tr("Drag a box. Only what is inside it changes."), ask: tr("What should be there?"), go: tr("Change this area") },
  { id: "layers", name: tr("Split into layers"), what: tr("The keyframe comes back as 3 to 6 separate PNG layers, background first."), ask: tr("Which things on their own layers? (optional)"), go: tr("Split into layers") },
  { id: "svg", name: "Layered SVG", what: tr("A new picture from your words, as an SVG with editable text and named layers. It does not use the keyframe."), ask: tr("Describe the picture"), go: tr("Make the SVG") },
];

/** Nano Banana 3's own tools on a shot's keyframe (Google). Each run is paid and asks first; the keyframe is only replaced when you press Use. */
export function Nb3Tools({ dir, shot, image, onClose, onChanged }: { dir: string; shot: string; image: string; onClose: () => void; onChanged: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool>("mask");
  const [box, setBox] = useState<Box | null>(null);
  const [drag, setDrag] = useState<[number, number] | null>(null);
  const [prompt, setPrompt] = useState("");
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = () => api.nb3<Status>(dir, "status", { shot }).then(setStatus).catch((e) => setErr(errorText(e)));
  useEffect(() => { load(); }, [dir, shot]);   // eslint-disable-line react-hooks/exhaustive-deps

  const t = TOOLS.find((x) => x.id === tool)!;
  const at = (e: React.PointerEvent): [number, number] => {
    const r = stage.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  const down = (e: React.PointerEvent) => { if (tool !== "mask") return; (e.target as Element).setPointerCapture?.(e.pointerId); const p = at(e); setDrag(p); setBox(boxFromCorners(p[0], p[1], p[0], p[1])); };
  const move = (e: React.PointerEvent) => { if (drag) { const p = at(e); setBox(boxFromCorners(drag[0], drag[1], p[0], p[1])); } };
  const edge = (i: number, v: number) => { const b = (box ?? [0.3, 0.3, 0.6, 0.6]).slice() as Box; b[i] = v; setBox(boxFromCorners(...b)); };
  const missing = (tool === "mask" && !usableBox(box)) || (tool !== "layers" && !prompt.trim());

  const go = async () => {
    if (!(await ask(tr("{go} with Nano Banana 3 on {shot}?\n\nGoogle bills this: {n}. Your keyframe is not replaced.", { go: t.go, shot: shot, n: status!.prices[tool] }), { ok: tr("Send and pay") }))) return;
    setBusy(true); setErr("");
    try { await api.nb3(dir, "run", { shot, tool, prompt, box }); } catch (e) { setErr(errorText(e)); } finally { await load(); setBusy(false); }
  };
  const swap = async (action: "use" | "undo", id: string) => {
    setErr("");
    try { await api.nb3(dir, action, { id }); onChanged(); await load(); } catch (e) { setErr(errorText(e)); }
  };

  return (
    <Sheet onDismiss={() => !busy && onClose()} label={tr("Nano Banana 3 tools for {shot}", { shot: shot })} className="hf-sheet">
      <div className="rv-head"><div><h2>{tr("Nano Banana 3 tools")}</h2><p className="sub">{t.what}</p></div></div>
      <div role="radiogroup" aria-label={tr("Tool")} className="hf-row">
        {TOOLS.map((x) => <button key={x.id} role="radio" aria-checked={x.id === tool} disabled={busy} className={`btn small ${x.id === tool ? "primary" : "ghost"}`} onClick={() => setTool(x.id)}>{x.name}</button>)}
      </div>
      {tool !== "svg" && (
        <div className="hf-stage" ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
          <img src={api.mediaUrl(`${dir}/${image}`)} alt={tr("The keyframe of {shot}", { shot: shot })} draggable={false} />
          {tool === "mask" && box && <div className={`hf-box ${usableBox(box) ? "" : "faint"}`} style={boxStyle(box)} />}
        </div>
      )}
      {tool === "mask" && (
        <details className="hf-adjust"><summary>{tr("Adjust with sliders")}</summary>
          {([[tr("Left edge"), 0], [tr("Right edge"), 2], [tr("Top edge"), 1], [tr("Bottom edge"), 3]] as const).map(([label, i]) =>
            <label key={i} className="hf-slide">{label}<input type="range" min={0} max={100} aria-label={label} value={Math.round((box?.[i] ?? (i < 2 ? 0.3 : 0.6)) * 100)} onChange={(e) => edge(i, Number(e.target.value) / 100)} /></label>)}
        </details>
      )}
      <label className="fr-label" htmlFor="nb3-prompt">{t.ask}</label>
      <textarea id="nb3-prompt" className="text-input" rows={2} maxLength={1000} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      {status && !status.ready && <p className="mp-warn" role="note">{tr("Add your Google Gemini key in Settings to use these.")}</p>}
      <div className="hf-row hf-go">
        <span className="dim">{status?.prices[tool]}</span>
        <div style={{ flex: 1 }} />
        <button className="btn ghost" onClick={onClose} disabled={busy}>{tr("Close")}</button>
        <button className="btn primary" disabled={busy || missing || !status?.ready} onClick={go}>{busy ? tr("Making…") : t.go}</button>
      </div>
      {err && <p className="error-text" role="alert">{err}</p>}
      {status?.runs.slice().reverse().map((r) => (
        <div key={r.id} className="set-card">
          <div className="set-title">{TOOLS.find((x) => x.id === r.tool)?.name}</div>
          {r.state === "sending" && <p className="mp-warn">{tr("Not finished. If the app closed while it was being made, it may still have been billed.")}</p>}
          {r.state === "failed" && <p className="dim">{r.error}</p>}
          {r.state === "ready" && <>
            <div className="hf-row" style={{ flexWrap: "wrap" }}>
              {r.files.filter((f) => f.endsWith(".png")).map((f) => <img key={f} src={api.mediaUrl(`${dir}/${f}`)} alt={f.split("/").pop()} style={{ width: 140, borderRadius: 8 }} />)}
            </div>
            <p className="dim">{tr("Saved in the project folder:")}{" "}{r.files[0].slice(0, r.files[0].lastIndexOf("/"))}</p>
            {r.tool === "mask" && (r.used
              ? <button className="btn ghost small" onClick={() => swap("undo", r.id)}>{tr("Go back to the old keyframe")}</button>
              : <button className="btn small" onClick={() => swap("use", r.id)}>{tr("Use this keyframe")}</button>)}
          </>}
        </div>
      ))}
    </Sheet>
  );
}
