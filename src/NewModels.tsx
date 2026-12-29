import { t } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type Discovery, type FoundModel } from "./api";
import * as I from "./icons";

/** A price in words. Pure. */
export function priceText(m: Pick<FoundModel, "price_usd">): string {
  return m.price_usd == null ? t("price shown before you render") : t("about ${n} per 5-second shot", { n: m.price_usd.toFixed(2) });
}

/** The line at the top. Pure. */
export function discoverySummary(d: Pick<Discovery, "new" | "cheap" | "cloud"> & { newer?: number }): string {
  if (!d.cloud.length) return t("No Wan, LTX or similar models were found in the providers' lists yet.");
  const bits = [d.new ? `${d.new} new since the last look` : "", d.newer ? `${d.newer} newer than the version PULSEFRAME uses` : "", d.cheap ? `${d.cheap} at or under the cheap line` : ""].filter(Boolean);
  return `${d.cloud.length} budget, open-weight and flagship video models found${bits.length ? ": " + bits.join(", ") : ""}.`;
}

/** New and cheap models: the providers' own lists searched for the families that are cheap to run (Wan, LTX, Hunyuan, Hailuo, Vidu, PixVerse and others), the new ones first, with real prices.
 *  One click makes a model this project's video model. The free route (video models already installed in your own ComfyUI) is listed too. Looking costs nothing. */
export function NewModelsSheet({ dir, onClose, onChanged }: { dir: string; onClose: () => void; onChanged?: () => void }) {
  const [d, setD] = useState<Discovery | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const look = useCallback((refresh: boolean) => {
    setBusy(refresh ? "refresh" : "look"); setErr("");
    api.discover(refresh).then(setD).catch((e) => setErr(errorText(e))).finally(() => setBusy(""));
  }, []);
  useEffect(() => look(false), [look]);
  const use = (m: FoundModel) => {
    setErr(""); setNote("");
    api.routing(dir, "set", { pin: { kind: "video", provider: m.provider, model: m.model } })
      .then(() => { setNote(t("{title} is now this project's video model. Change it any time in Plan & budget.", { title: m.title })); onChanged?.(); })
      .catch((e) => setErr(errorText(e)));
  };
  return (
    <Sheet onDismiss={onClose} label={t("New and cheap models")} className="nm-sheet">
        <div className="rv-head">
          <div><h2>{t("New and cheap models")}</h2><p className="sub" role="status">{busy ? t("Looking…") : d ? discoverySummary(d) : ""}</p></div>
          <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close /></button>
        </div>
        <p className="dim">{t("Cheap, free and open models come first. PULSEFRAME reads Kie.ai's and fal.ai's own model lists and finds Wan, LTX and similar families as they appear, and newer versions of Kling and Magi. Choosing one only makes it this project's video model: nothing is made, and the price is shown before any render. Looking costs nothing and sends nothing to be made.")}</p>
        {err && <div className="error-text" role="alert">{err}</div>}
        {note && <div className="status-ok" role="status"><I.Check size={16} /> {note}</div>}

        <h3 className="perf-h">{t("Free on this computer")}</h3>
        {d?.local.installed.length ? (
          <div className="nm-list">{d.local.installed.map((m) => (
            <div key={m.file} className="nm-row"><div><b>{m.family}</b><div className="dim">{m.file}</div></div>
              <span className={`brain-cost ${m.ready ? "cost-free" : "cost-low-cost"}`}>{m.ready ? t("Ready in PULSEFRAME") : t("Installed; needs a workflow")}</span></div>))}</div>) : null}
        {d && <p className="dim">{d.local.advice}</p>}

        <h3 className="perf-h">{t("In the cloud, cheapest and newest first")}</h3>
        <div className="nm-list">
          {(d?.cloud ?? []).map((m) => (
            <div key={`${m.provider}:${m.model}`} className="nm-row">
              <div><b>{m.title}</b>
                <div className="dim">{m.provider === "kie" ? t("Kie.ai") : t("fal.ai")} · {m.label} · {priceText(m)}</div>
                <div className="nm-tags">{m.new && <span className="brain-cost cost-low-cost">{t("New")}</span>}{m.newer && <span className="brain-cost cost-low-cost">{t("Newer version")}</span>}{m.flagship && <span className="brain-cost cost-paid">{t("Flagship: check the price")}</span>}{m.cheap && <span className="brain-cost cost-free">{t("Cheap")}</span>}{!m.known && <span className="brain-cost cost-paid">{t("Not yet proven here")}</span>}</div></div>
              <button className="btn small" onClick={() => use(m)}>{t("Use for this project")}</button>
            </div>))}
          {d && d.cloud.length === 0 && <p className="dim">{t("Nothing found. Press Look for new models, or add a Kie.ai or fal.ai key in Settings.")}</p>}
        </div>
        {d?.notes.map((n) => <p key={n} className="dim" role="note">{n}</p>)}
        <p className="dim">{t("A model marked “Not yet proven here” has not been through a real render in PULSEFRAME: try one shot first. Prices are what the service lists or what a render of that model cost here; some are only known after a render.")}</p>
        <div className="rv-foot">
          <span className="dim">{d ? t("Checked {n}.", { n: new Date(d.checked * 1000).toLocaleTimeString() }) : ""}</span>
          <div style={{ flex: 1 }} />
          <button className="btn" disabled={!!busy} onClick={() => look(true)}>{busy === "refresh" ? t("Looking…") : t("Look for new models")}</button>
          <button className="btn primary" onClick={onClose}>{t("Close")}</button>
        </div>
      </Sheet>
  );
}
