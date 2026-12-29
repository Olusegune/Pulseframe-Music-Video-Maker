import { t } from "./i18n";
import { useEffect, useState } from "react";
import { api, type KeyStatus } from "./api";

type Advice = { model: { label: string; provider: string; model: string } | null; plan?: string; why?: string; warning?: string };

/** Which video model suits this shot, and why. Choosing it only changes the picker: the price is still shown and confirmed before anything is sent. */
export function ModelAdvice({ dir, shot, keys, provider, model, onUse }: {
  dir: string; shot: string; keys: KeyStatus; provider: string; model: string; onUse: (provider: string, model: string) => void;
}) {
  const [a, setA] = useState<Advice | null>(null);
  const have = (["kie", "fal", "google"] as const).filter((p) => keys[p]).join(",");
  useEffect(() => {
    let live = true;
    setA(null);
    if (have) Promise.resolve(api.advisor(dir, "recommend", { shot, providers: have.split(",") })).then((r) => { if (live) setA(r as Advice); }).catch(() => {});
    return () => { live = false; };
  }, [dir, shot, have]);
  if (!a?.model) return null;
  const m = a.model;
  const inUse = m.provider === provider && m.model === model;
  return (
    <div className="hint-row" role="note">
      <span>{t("Recommended for this shot (")}{a.plan}): <b>{m.label}</b>{" "}{t("on")}{" "}{m.provider}{t(", because")}{" "}{a.why}.</span>
      {inUse ? <span className="dim">{" "}{t("It is the one chosen.")}</span> : <button className="btn small ghost" onClick={() => onUse(m.provider, m.model)}>{t("Use it")}</button>}
      {a.warning && <span className="warn-text"> {a.warning}</span>}
    </div>
  );
}
