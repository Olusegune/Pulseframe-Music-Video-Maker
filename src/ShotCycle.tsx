import { t } from "./i18n";
import { useEffect, useState } from "react";
import { api, errorText, type FeelOptions } from "./api";

/** One shot's walk or dance loop. It is set to the song's beat when the take is queued. Free; only words in this shot's video prompt. */
export function ShotCycle({ dir, shot }: { dir: string; shot: string }) {
  const [opts, setOpts] = useState<FeelOptions | null>(null);
  const [cycles, setCycles] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  useEffect(() => { Promise.all([api.feelOptions(dir), api.feelGet(dir)]).then(([o, s]) => { setOpts(o); setCycles(s.cycles); }).catch(() => setOpts(null)); }, [dir]);
  if (!opts?.cycles) return null;
  const change = (v: string) => { setErr(""); api.feelCycle(dir, shot, v).then((r) => setCycles(r.cycles)).catch((e) => setErr(errorText(e))); };
  const now = cycles[shot] ?? "";
  const by = (kind: "walk" | "dance") => opts.cycles.filter((c) => c.kind === kind);
  return (
    <div className="sr-cycle">
      <label className="field"><span>{t("Walk or dance loop")}</span>
        <select className="text-input" value={now} onChange={(e) => change(e.target.value)} aria-label={t("Walk or dance loop")}>
          <option value="">{t("None")}</option>
          <optgroup label={t("Walks")}>{by("walk").map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</optgroup>
          <optgroup label={t("Dance loops")}>{by("dance").map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</optgroup>
        </select></label>
      <p className="dim sr-help">{t("Optional: asks this shot's video for a repeating walk or dance step, one step on every beat of the song. Words only; nothing is rendered or charged.")}</p>
      {err && <div className="error-text" role="alert">{err}</div>}
    </div>
  );
}
