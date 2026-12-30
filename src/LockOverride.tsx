import { t } from "./i18n";
import { useState } from "react";
import { api, errorText } from "./api";

/** When the picture look lock refuses a model the filmmaker picked, the choice to go ahead is offered right there. Nothing is made or charged by these buttons: they change the lock, and the
 *  price sheet still comes next. */
export function LockOverride({ dir, error, provider, model, onAllowed }: { dir: string; error: string; provider: string; model: string; onAllowed: () => void }) {
  const [problem, setProblem] = useState("");
  const hit = /picture-model lock is on[\s\S]*would draw (shot|asset) (\S+) differently/.exec(error);
  if (!hit) return null;
  const [, level, id] = hit;
  const set = async (data: Record<string, unknown>) => {
    setProblem("");
    try { await api.routing(dir, "set", data); onAllowed(); } catch (e) { setProblem(errorText(e)); }
  };
  return (
    <div className="lock-override">
      <button className="btn small" onClick={() => set({ image_override: { level, id, provider, model } })}>{t("Use this model for {level} {id}", { level: level, id: id })}</button>
      <button className="btn small ghost" onClick={() => set({ image_policy: "adaptive" })}>{t("Let me use any model in this project")}</button>
      {problem && <div className="error-text">{problem}</div>}
    </div>
  );
}
