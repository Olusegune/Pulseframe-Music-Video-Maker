import { useEffect, useRef, useState } from "react";
import { api, errorText, type PrevisCompare as Pair } from "./api";
import { Sheet } from "./Sheet";

/** The rough animation beside a finished take, on one clock and both muted. Nothing judges them: it says no check was run. Free. */
export function PrevisCompare({ dir, shotId, onClose }: { dir: string; shotId: string; onClose: () => void }) {
  const [pair, setPair] = useState<Pair | null>(null);
  const [pick, setPick] = useState("");
  const [err, setErr] = useState("");
  const rough = useRef<HTMLVideoElement>(null);
  const take = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let live = true;
    api.previs<Pair>(dir, "compare", { shot: shotId }).then((p) => { if (live) { setPair(p); setPick(p.takes[0]?.id ?? ""); } }).catch((e) => { if (live) setErr(errorText(e)); });
    return () => { live = false; };
  }, [dir, shotId]);
  const chosen = pair?.takes.find((x) => x.id === pick);
  const both = () => [rough.current, take.current].filter((v): v is HTMLVideoElement => !!v);
  const play = () => both().forEach((v) => { v.currentTime = 0; v.play()?.catch(() => setErr("A video can't be played here.")); });
  const pause = () => both().forEach((v) => v.pause());
  return (
    <Sheet label="Compare the rough animation with a take" className="pv-compare" onDismiss={onClose}>
      <h2>Shot {shotId}: rough animation and take</h2>
      {!pair && !err && <p className="dim" role="status">Loading…</p>}
      {err && <p className="error-text" role="alert">{err}</p>}
      {pair && <>
        {!pair.takes.length && <p className="dim">This shot has no finished take yet.</p>}
        {!!pair.takes.length && <label>Take{" "}<select value={pick} onChange={(e) => setPick(e.target.value)}>
          {pair.takes.map((x, i) => <option key={x.id} value={x.id}>{pair.takes.length - i}: {x.model}</option>)}</select></label>}
        <div className="pv-pair">
          <figure><video ref={rough} src={api.mediaUrl(`${dir}/${pair.rough}`)} muted playsInline preload="auto" aria-label="Rough animation" /><figcaption>Rough animation, version {pair.version}</figcaption></figure>
          {chosen && <figure><video key={chosen.id} ref={take} src={api.mediaUrl(`${dir}/${chosen.video}`)} muted playsInline preload="auto" aria-label="Take" />
            <figcaption>{chosen.sent ? `Made with ${chosen.sent.route === "video" ? "the rough video" : chosen.sent.route === "words" ? "its camera move in words" : "its chosen frames"} (version ${chosen.sent.version})` : "Made without the rough animation"}</figcaption></figure>}
        </div>
        <div className="wiz-row"><button className="btn primary" onClick={play}>Play both from the start</button><button className="btn ghost" onClick={pause}>Pause</button></div>
        <p className="dim">Automatic comparison: not run. Whether the take follows the rough animation is for you to judge.</p>
      </>}
      <div className="wiz-row"><button className="btn ghost" onClick={onClose}>Close</button></div>
    </Sheet>
  );
}
