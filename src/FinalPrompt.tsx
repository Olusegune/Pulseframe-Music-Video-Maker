import { t as tr } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { api, errorText } from "./api";
import { counter } from "./PromptPanel";
import * as I from "./icons";

export type FinalPromptRead = { kind: "image" | "video"; auto: string; edited: string; sent: string; negative: string; chars: number; limit: number; blocks: { text: string; kept: boolean; edited?: boolean }[]; model: string; references: string[] };

/** The line under the prompt that says who wrote it. Pure. */
export function whoWrote(r: Pick<FinalPromptRead, "edited">): string {
  return r.edited ? tr("This is your own prompt. It is sent exactly as written.") : tr("Written by PULSEFRAME from the shot, the Production Bible, the library and the camera and lighting choices.");
}

/**
 * The whole prompt, nothing hidden: for a keyframe image or for a video, exactly the words the model is given (and the negative prompt, and anything dropped to fit its limit).
 * In Director Mode the words can be rewritten: your version is kept with the shot, used by every later render, and one press goes back to PULSEFRAME's own.
 */
export function FinalPrompt({ dir, shot, kind, provider, model, director, refresh = 0 }: { dir: string; shot: string; kind: "image" | "video"; provider: string; model: string; director: boolean; refresh?: number }) {
  const [r, setR] = useState<FinalPromptRead | null>(null);
  const [text, setText] = useState<string | null>(null);        // non-null while editing
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { api.compose<FinalPromptRead>(dir, "final_get", { shot, kind, provider, model }).then((x) => { setR({ ...x, blocks: x.blocks ?? [], references: x.references ?? [], negative: x.negative ?? "", sent: x.sent ?? "", auto: x.auto ?? "", edited: x.edited ?? "", chars: x.chars ?? 0, limit: x.limit ?? 0 }); setErr(""); }).catch((e) => setErr(errorText(e))); }, [dir, shot, kind, provider, model]);
  useEffect(() => { setText(null); load(); }, [load, refresh]);
  const save = (t: string) => { setBusy(true); api.compose(dir, "final_set", { shot, kind, text: t }).then(() => { setText(null); load(); }).catch((e) => setErr(errorText(e))).finally(() => setBusy(false)); };
  const what = kind === "image" ? tr("keyframe image") : "video";
  return (
    <details className="set-card kf-prompt fp">
      <summary><I.Doc size={14} />{" "}{tr("The exact")}{" "}{what}{" "}{tr("prompt")}{r?.edited ? tr(" (yours)") : ""}</summary>
      {err && <p className="error-text" role="alert">{err}</p>}
      {r && text === null && <>
        <pre className="kf-pre">{r.sent}</pre>
        <p className="dim kf-fix-hint">{counter(r.chars, r.limit)} · {whoWrote(r)}</p>
        {r.negative && <p className="dim kf-fix-hint"><b>{tr("Told to avoid:")}</b> {r.negative}</p>}
        {!r.edited && r.blocks.some((b) => !b.kept) && <p className="dim kf-fix-hint">{tr("Left out to fit the model's limit:")}{" "}{r.blocks.filter((b) => !b.kept).map((b) => b.text.slice(0, 50)).join(" · ")}</p>}
        {r.references.length > 0 && <p className="dim kf-fix-hint">{tr("Pictures it is shown:")}{" "}{r.references.join(", ")}.</p>}
        {director
          ? <div className="wiz-row"><button className="btn small" onClick={() => setText(r.sent)}><I.Wand size={13} />{" "}{tr("Edit this prompt")}</button>
              {r.edited && <button className="btn ghost small" disabled={busy} onClick={() => save("")}>{tr("Go back to PULSEFRAME's")}</button>}</div>
          : <p className="dim kf-fix-hint">{tr("Switch to Director Mode to rewrite it.")}</p>}
      </>}
      {r && text !== null && <>
        <label className="fr-label" htmlFor={`fp-${kind}`}>{tr("Your {what} prompt", { what: what })}</label>
        <textarea id={`fp-${kind}`} className="text-input pp-text" rows={10} value={text} onChange={(e) => setText(e.target.value)} aria-label={tr("Your {what} prompt", { what: what })} />
        <p className="dim kf-fix-hint" aria-live="polite">{counter(new TextEncoder().encode(text.trim()).length, r.limit)}{tr(". The look, the no-text rule and the avoid list are still added by the model settings, not by this text. Pictures are chosen separately.")}</p>
        <div className="wiz-row"><button className="btn primary small" disabled={busy || !text.trim()} onClick={() => save(text)}>{tr("Keep my prompt")}</button>
          <button className="btn ghost small" onClick={() => setText(r.auto)}>{tr("Start again from PULSEFRAME's")}</button>
          <button className="btn ghost small" onClick={() => setText(null)}>{tr("Cancel")}</button></div>
      </>}
    </details>
  );
}
