import { t as tr, pluralS } from "./i18n";
import { useState } from "react";
import { api, errorText, type UpscaleTool } from "./api";
import { Fold } from "./Fold";
import { openUpscale } from "./UpscaleSheet";

type Finding = { shot: string; kind: "take" | "keyframe"; job: string | null; size: [number, number]; problems: string[]; why: string; factor: number;
  tool: { id: string; label: string; provider: string } | null; usd: number | null; basis: string | null; needs_key: boolean };
export type Advice = { target: [number, number]; measured: number; findings: Finding[]; total_usd: number; unpriced: number; originals: { kept: number; missing: string[] }; compared: boolean; note: string };

const SIZES = ["1280x720", "1920x1080", "3840x2160"];

/** What it says about one shot, in words. Pure. */
export function findingLine(f: Finding): string {
  const what = f.problems.join(" and ");
  const how = f.tool ? `${f.tool.label}${f.problems.includes("small") ? ` at ${f.factor}×` : ""}` : tr("an upscaler whose key you have not added");
  return `${f.shot} (${f.size[0]}×${f.size[1]} ${f.kind === "take" ? "take" : "keyframe"}) is ${what}: ${how}${f.usd !== null ? tr(", about ${n}", { n: f.usd.toFixed(2) }) : tr(", the price is shown when you start")}.`;
}

/**
 * Enhancement advice for the whole film: which shots are smaller than the export size, or much softer or grainier than the rest, and which tool would fix each, with its published price. It
 * measures on a click, advises only, and hands each shot to the existing upscale sheet, which shows the price and waits for a click. The original is kept and can be put back.
 */
export function EnhanceAdvice({ dir }: { dir: string }) {
  const [size, setSize] = useState("1920x1080");
  const [a, setA] = useState<Advice | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const look = async () => {
    setErr(""); setBusy(true);
    try {
      const tools = (await api.upscale<{ tools: UpscaleTool[] }>(dir, "tools", {})).tools ?? [];
      setA(await api.enhanceAdvice<Advice>(dir, { size, ready: tools.filter((t) => t.ready).map((t) => t.id) }));
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Fold id="enhance-advice" title={tr("Enhancement advice")} hint={a ? (a.findings.length ? tr("{n} to look at", { n: a.findings.length }) : tr("nothing needs it")) : "optional"}>
      <div className="enh">
        <p className="dim">{tr("Looks at each shot's take (or keyframe) and says which would gain from a larger, sharper or cleaner copy, compared with the export size and with the rest of the film. It sends nothing and costs nothing; every upscale is added beside the original and can be undone.")}</p>
        <div className="enh-row">
          <label>{tr("Export size")}{" "}<select className="text-input" aria-label={tr("Export size")} value={size} onChange={(e) => setSize(e.target.value)}>{SIZES.map((s) => <option key={s} value={s}>{s.replace("x", "×")}</option>)}</select></label>
          <button className="btn sm" disabled={busy} onClick={look}>{busy ? tr("Looking…") : tr("Look at the shots")}</button>
        </div>
        {err && <div className="error-text" role="alert">{err}</div>}
        {a && <>
          <p className="dim">{a.measured}{" "}{tr("shot")}{a.measured === 1 ? "" : pluralS}{" "}{tr("measured.")}{" "}{a.note}</p>
          <ul className="enh-list">
            {a.findings.map((f) => (
              <li key={f.shot}><span>{findingLine(f)}</span>
                <button className="link" onClick={() => openUpscale({ kind: f.kind, shot: f.shot, ...(f.job ? { job: f.job } : {}) })}>{tr("Choose how…")}</button></li>))}
          </ul>
          {a.findings.length > 0 && <p className="dim">{a.total_usd > 0 ? tr("Published prices add up to about ${n}{n2}.", { n: a.total_usd.toFixed(2), n2: a.unpriced ? tr(", with {unpriced} more priced when you start", { unpriced: a.unpriced }) : "" }) : tr("No published price for these: each is priced when you start.")}</p>}
          <p className="dim">{a.originals.kept}{" "}{tr("earlier upscale")}{a.originals.kept === 1 ? "" : pluralS}{" "}{tr("can be undone")}{a.originals.missing.length ? tr("; the original of {n} is no longer there", { n: a.originals.missing.join(", ") }) : ""}.</p>
        </>}
      </div>
    </Fold>
  );
}
