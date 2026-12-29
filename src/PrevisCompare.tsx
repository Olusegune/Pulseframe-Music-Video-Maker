import { t } from "./i18n";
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
  const play = () => both().forEach((v) => { v.currentTime = 0; v.play()?.catch(() => setErr(t("A video can't be played here."))); });
  const pause = () => both().forEach((v) => v.pause());
  return (
    <Sheet label={t("Compare the rough animation with a take")} className="pv-compare" onDismiss={onClose}>
      <h2>{t("Shot {shotId}: rough animation and take", { shotId: shotId })}</h2>
      {!pair && !err && <p className="dim" role="status">{t("Loading…")}</p>}
      {err && <p className="error-text" role="alert">{err}</p>}
      {pair && <>
        {!pair.takes.length && <p className="dim">{t("This shot has no finished take yet.")}</p>}
        {!!pair.takes.length && <label>{t("Take")}{" "}<select value={pick} onChange={(e) => setPick(e.target.value)}>
          {pair.takes.map((x, i) => <option key={x.id} value={x.id}>{pair.takes.length - i}: {x.model}</option>)}</select></label>}
        <div className="pv-pair">
          <figure><video ref={rough} src={api.mediaUrl(`${dir}/${pair.rough}`)} muted playsInline preload="auto" aria-label={t("Rough animation")} /><figcaption>{t("Rough animation, version {version}", { version: pair.version })}</figcaption></figure>
          {chosen && <figure><video key={chosen.id} ref={take} src={api.mediaUrl(`${dir}/${chosen.video}`)} muted playsInline preload="auto" aria-label={t("Take")} />
            <figcaption>{chosen.sent ? t("Made with {n} (version {version})", { n: chosen.sent.route === "video" ? t("the rough video") : chosen.sent.route === "words" ? t("its camera move in words") : t("its chosen frames"), version: chosen.sent.version }) : t("Made without the rough animation")}</figcaption></figure>}
        </div>
        <div className="wiz-row"><button className="btn primary" onClick={play}>{t("Play both from the start")}</button><button className="btn ghost" onClick={pause}>{t("Pause")}</button></div>
        <p className="dim">{t("Automatic comparison: not run. Whether the take follows the rough animation is for you to judge.")}</p>
      </>}
      <div className="wiz-row"><button className="btn ghost" onClick={onClose}>{t("Close")}</button></div>
    </Sheet>
  );
}
