import { t } from "./i18n";
import { useEffect, useState } from "react";
import { api, errorText } from "./api";
import * as I from "./icons";

type Seen = { shot_s: number; seen_s: number; take_s: number; mostly_hidden: boolean; lip_synced: boolean };

/** Says when cutaways or titles hide most of a shot, and can show its whole take anyway (free: a cutaway of the same file). */
export function ShotSeen({ dir, shotId, take, onChanged }: { dir: string; shotId: string; take: string | null; onChanged: () => void }) {
  const [seen, setSeen] = useState<Seen | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    setSeen(null); setSaid(""); setErr("");
    Promise.resolve(api.timeline<Seen>(dir, "seen", { shot: shotId })).then((s) => { if (live) setSeen(s ?? null); }).catch(() => {});
    return () => { live = false; };
  }, [dir, shotId, take]);
  if (said) return <div className="note ok" role="status"><I.Check size={14} /> {said}</div>;
  if (!seen?.mostly_hidden || !seen.take_s) return null;
  const show = async () => {
    setBusy(true); setErr("");
    try {
      const r = await api.timeline<{ at_s: number; seconds: number }>(dir, "show_whole", { shot: shotId });
      setSaid(t("The whole take now plays for {n} s, over what follows. It is a cutaway on the timeline: remove it to go back.", { n: r.seconds.toFixed(1) }));
      window.dispatchEvent(new Event("pf-cutaways"));
      onChanged();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <div className="note warn" role="note"><I.Info size={14} /><div>
      <b>{t("Only {n} s of this {n2} s shot is seen.", { n: seen.seen_s.toFixed(1), n2: seen.shot_s.toFixed(1) })}</b>{" "}{t("Cutaways or titles cover the rest, so its movement can be missed.")}
      {seen.lip_synced ? <span>{" "}{t("Someone sings in it, so move or shorten the cutaway instead.")}</span>
        : <> <button className="btn small" onClick={show} disabled={busy}>{t("Show the whole take")}</button></>}
      {err && <p className="error-text">{err}</p>}
    </div></div>
  );
}
