import { t } from "./i18n";
import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api } from "./api";

const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);

/** Saving the project as one .pulse file: with only what the film uses (much smaller, for moving to another computer), or with everything. */
export function PulseSheet({ dir, onClose, onSave }: { dir: string; onClose: () => void; onSave: (slim: boolean) => void }) {
  const [slim, setSlim] = useState(true);
  const [m, setM] = useState<Awaited<ReturnType<typeof api.packSize>> | null>(null);
  useEffect(() => { Promise.resolve(api.packSize(dir)).then((r) => setM(r?.full !== undefined ? r : null)).catch(() => {}); }, [dir]);
  const choice = (value: boolean, title: string, bytes: number | undefined, text: string) => (
    <label className={`pulse-choice ${slim === value ? "on" : ""}`}>
      <input type="radio" name="pulse-size" checked={slim === value} onChange={() => setSlim(value)} />
      <span><b>{title}</b> <span className="num">{bytes === undefined ? t("measuring…") : t("about {n}", { n: size(bytes) })}</span>
        <span className="dim">{text}</span></span>
    </label>);
  return (
    <Sheet onDismiss={onClose} label={t("Save as one file")} style={{ width: "min(540px, calc(100vw - 32px))" }}>
      <h2>{t("Save as one .pulse file")}</h2>
      <p className="sub">{t("For moving to another computer or keeping a copy. The project on this computer keeps everything either way.")}</p>
      {choice(true, t("Only what the film uses"), m?.slim,
        t("The takes in your film, every picture and sound, and your settings.{n} and finished films, which you can export again.", { n: m ? t(" Leaves out {spare_takes} spare take{n}", { spare_takes: m.spare_takes, n: m.spare_takes === 1 ? "" : "s" }) : t(" Leaves out spare takes") }))}
      {choice(false, "Everything", m?.full, t("Every take you ever made and every film you exported."))}
      <p className="dim" style={{ marginTop: 10 }}>{t("API keys are never in the file: add them again on the other computer.")}</p>
      <div className="sheet-actions">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => onSave(slim)}>{t("Choose where to save…")}</button>
      </div>
    </Sheet>
  );
}
