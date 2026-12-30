import { t } from "./i18n";
import { useEffect, useState } from "react";
import { api, errorText, type Affected } from "./api";
import { Sheet } from "./Sheet";
import * as I from "./icons";

/** The shots still made from an earlier picture of one reference. Keeping them is the default; nothing here renders or costs anything. */
export function AffectedShots({ dir, itemId, onClose, onChanged }: { dir: string; itemId: string; onClose: () => void; onChanged: () => void }) {
  const [data, setData] = useState<Affected | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [thumbs, setThumbs] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    api.library<Affected>(dir, "affected", { id: itemId }).then((a) => {
      setData(a);
      const srcs = [...new Set([a.current, ...a.shots.map((s) => s.picture)].filter((f): f is string => !!f))];
      if (srcs.length) api.thumbs(dir, srcs).then(setThumbs).catch(() => {});
    }).catch((e) => setErr(errorText(e)));
  }, [dir, itemId]);

  const move = async (action: "adopt" | "follow_latest") => {
    setBusy(true); setErr("");
    try { await api.library(dir, action, { id: itemId, shots: [...chosen] }); onChanged(); onClose(); }
    catch (e) { setErr(errorText(e)); setBusy(false); }
  };
  const flip = (id: string) => setChosen((c) => { const n = new Set(c); if (!n.delete(id)) n.add(id); return n; });
  const pic = (f: string | null, alt: string) => f && thumbs[f]
    ? <img src={api.mediaUrl(`${dir}/${thumbs[f]}`)} alt={alt} width={72} height={72} style={{ objectFit: "cover", borderRadius: 6 }} />
    : <span className="dim">{f ? "…" : t("missing")}</span>;

  return (
    <Sheet onDismiss={busy ? undefined : onClose} label={t("Shots using an earlier picture")}>
      <div className="vs-head"><h2>{data ? t("Shots using an earlier picture of {name}", { name: data.name }) : t("Shots using an earlier picture")}</h2><div style={{ flex: 1 }} />
        <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close size={18} /></button></div>
      <p className="sub">{t("These shots keep their picture unless you change it. Changing it keeps their keyframes, takes and approvals, and renders nothing.")}</p>
      {data && <>
        <div className="lib-scope">{t("Now:")}{" "}{pic(data.current, t("Current picture of {name}", { name: data.name }))}</div>
        {data.shots.length === 0 && <p className="dim">{t("Every shot is on the current picture.")}</p>}
        {data.shots.filter((s) => !s.locked).length > 1 && <button className="link" disabled={busy}
          onClick={() => { const open = data.shots.filter((s) => !s.locked).map((s) => s.id); setChosen(new Set(chosen.size === open.length ? [] : open)); }}>
          {chosen.size === data.shots.filter((s) => !s.locked).length ? t("Select none") : t("Select all")}</button>}
        {data.shots.map((s) => (
          <label key={s.id} className="lib-scope">
            <input type="checkbox" checked={chosen.has(s.id)} disabled={s.locked || busy} onChange={() => flip(s.id)} />
            <b className="num">{s.id}</b> {pic(s.picture, t("Picture shot {id} uses", { id: s.id }))}
            <span className="dim">{[s.approved && t("take approved"), s.locked && "locked: unlock it to change", s.assumed && "assumed: made before pictures were recorded"].filter(Boolean).join(" · ")}</span>
          </label>
        ))}
      </>}
      {err && <div className="error-text" role="alert">{err}</div>}
      <div className="sheet-actions">
        <button className="btn ghost" onClick={onClose} disabled={busy}>{t("Keep as they are")}</button>
        <button className="btn ghost" onClick={() => move("follow_latest")} disabled={busy || !chosen.size} title={t("These shots stop holding any picture and use whatever is current")}>{t("Always follow the latest")}</button>
        <button className="btn primary" onClick={() => move("adopt")} disabled={busy || !chosen.size}>{t("Use the new picture")}</button>
      </div>
    </Sheet>
  );
}
