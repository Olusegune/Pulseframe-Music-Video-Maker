import { useCallback, useEffect, useState } from "react";
import { api, errorText, type CameraGroup, type CameraVocab, type ShotCamera } from "./api";
import { PanelHead } from "./Dock";
import * as I from "./icons";

const ORDER: CameraGroup[] = ["size", "angle", "movement", "lens", "lighting", "focus", "energy"];
const ICON: Record<CameraGroup, React.ReactNode> = {
  size: <I.FrameSize size={13} />, angle: <I.Angle size={13} />, movement: <I.Move size={13} />, lens: <I.Lens size={13} />,
  lighting: <I.Light size={13} />, focus: <I.Focus size={13} />, energy: <I.Bolt size={13} />,
};
let vocabPromise: Promise<CameraVocab> | null = null;       // the same list for every shot: asked for once
const loadVocab = (dir: string) => (vocabPromise ??= api.camera<CameraVocab>(dir, "vocab").catch((e) => { vocabPromise = null; throw e; }));

/**
 * Camera and lighting for one shot, as named choices: shot size, angle, movement, lens, lighting, focus (including rack focus) and
 * energy. Each starts on "the Director's choice" (showing which term the Director's wording already names); picking a term writes
 * that wording into this shot's prompt in place of the Director's. Nothing is rendered or billed by choosing.
 */
export function ShotCamera({ dir, shotId, sceneShotIds, onChanged }: { dir: string; shotId: string; sceneShotIds: string[]; onChanged?: () => void }) {
  const [vocab, setVocab] = useState<CameraVocab | null>(null);
  const [cam, setCam] = useState<ShotCamera | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const load = useCallback(async () => { setCam(await api.camera<ShotCamera>(dir, "get", { shot: shotId })); }, [dir, shotId]);
  useEffect(() => {
    setCam(null); setNote(""); setErr("");
    loadVocab(dir).then(setVocab).catch((e) => setErr(errorText(e)));
    load().catch((e) => setErr(errorText(e)));
  }, [dir, load]);

  const choose = async (group: CameraGroup, id: string, shots: string[] = [shotId]) => {
    setErr(""); setNote("");
    try {
      const r = await api.camera<{ shot: ShotCamera }>(dir, "set", { shots, picks: { [group]: id } });
      if (shots.includes(shotId)) setCam(r.shot);
      if (shots.length > 1) setNote(`Applied to ${shots.length} shots of this scene.`);
      onChanged?.();
    } catch (e) { setErr(errorText(e)); }
  };
  const reset = async () => {
    setErr(""); setNote("");
    try { await api.camera(dir, "reset", { shots: [shotId] }); await load(); onChanged?.(); } catch (e) { setErr(errorText(e)); }
  };
  if (!vocab || !cam) return err ? <section className="panel"><PanelHead icon={<I.Camera size={18} />} title="Camera & lighting" /><p className="error-text" role="alert">{err}</p></section> : null;

  const picked = Object.keys(cam.picked).length;
  const termLabel = (g: CameraGroup, id: string | null | undefined) => vocab[g].terms.find((t) => t.id === id)?.label;
  return (
    <details className="panel cam-panel" open={picked > 0}>
      <summary><PanelHead icon={<I.Camera size={18} />} title="Camera & lighting" tag={picked ? `${picked} changed` : "Free"} tone={picked ? "warn" : "free"} right={<I.Chevron size={16} />} /></summary>
      <p className="dim">Pick named choices for this shot. They replace the Director's wording for that one thing in the prompt; the Director's plan is not changed.
        Render the shot again to see them.</p>
      <div className="cam-grid">
        {ORDER.map((g) => {
          const det = cam.detected[g];
          const own = cam.picked[g] ?? "";
          const shown = g === "energy" ? cam.director.energy : termLabel(g, det);
          return (
            <label key={g}><span className="cam-lbl">{ICON[g]} {vocab[g].label}</span>
              <select value={own} aria-label={vocab[g].label} onChange={(e) => choose(g, e.target.value)}>
                <option value="">{shown ? `Director: ${shown}` : "Director's choice"}</option>
                {vocab[g].terms.map((t) => <option key={t.id} value={t.id}>{t.label}{t.video_only ? " (video)" : ""}</option>)}
              </select>
            </label>);
        })}
      </div>
      {cam.changed_since_take && <p className="fr-note warn">The camera changed after this shot's last take: render it again to see the change.</p>}
      {(cam.effective.framing || cam.effective.movement) && <p className="dim cam-now">Sent as: {[cam.effective.framing, cam.effective.lens, cam.effective.movement].filter(Boolean).join(" · ")}</p>}
      <div className="cam-actions">
        {picked > 0 && <button className="link" onClick={reset}>Back to the Director's choices</button>}
        {picked > 0 && sceneShotIds.length > 1 && <button className="link" title="Give every shot of this scene the same choices as this one"
          onClick={async () => { for (const g of ORDER) { const v = cam.picked[g]; if (v) await choose(g, v, sceneShotIds); } }}>Apply these to every shot in this scene</button>}
      </div>
      {note && <p className="dim">{note}</p>}
      {err && <p className="error-text" role="alert">{err}</p>}
    </details>
  );
}
