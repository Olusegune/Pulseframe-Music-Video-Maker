import { t } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { api, errorText, type Library } from "./api";
import { AffectedShots } from "./AffectedShots";
import { Sheet } from "./Sheet";
import * as I from "./icons";

/** Every reference whose picture changed under shots that still hold the earlier one, in one list. Free: it only reads; moving shots happens in the sheet it opens. */
export function ChangedPictures({ dir, onClose, onChanged }: { dir: string; onClose: () => void; onChanged: () => void }) {
  const [lib, setLib] = useState<Library | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string | null>>({});
  const [review, setReview] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => api.library<Library>(dir, "library").then((l) => {
    setLib(l);
    const srcs = l.items.filter((i) => l.behind?.[i.id]?.length && i.files[0]).map((i) => i.files[0]);
    if (srcs.length) api.thumbs(dir, srcs).then(setThumbs).catch(() => {});
  }).catch((e) => setErr(errorText(e))), [dir]);
  useEffect(() => { load(); }, [load]);

  if (review) return <AffectedShots dir={dir} itemId={review} onClose={() => setReview(null)}
                                    onChanged={() => { load(); onChanged(); window.dispatchEvent(new Event("pf-library-changed")); }} />;
  const behind = (lib?.items ?? []).map((it) => ({ it, shots: lib?.behind?.[it.id] ?? [] })).filter((x) => x.shots.length).sort((a, b) => b.shots.length - a.shots.length);
  const total = new Set(behind.flatMap((x) => x.shots)).size;
  return (
    <Sheet onDismiss={onClose} label={t("Changed pictures")}>
      <div className="vs-head"><h2>{t("Changed pictures")}</h2><div style={{ flex: 1 }} />
        <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close size={18} /></button></div>
      <p className="sub">{t("Shots keep the picture they were made with until you move them. This lists every reference that has a newer one. Nothing here renders or costs anything.")}</p>
      {!lib && !err && <p className="dim">{t("Looking…")}</p>}
      {lib && !behind.length && <p>{t("Every shot that holds a picture is on the current one.")}</p>}
      {behind.length > 0 && <p role="status">{total} {total === 1 ? t("shot holds") : t("shots hold")}{" "}{t("an earlier picture.")}</p>}
      <ul className="changed-list">
        {behind.map(({ it, shots }) => (
          <li key={it.id}>
            {thumbs[it.files[0]] ? <img src={api.mediaUrl(`${dir}/${thumbs[it.files[0]]}`)} alt="" width={56} height={56} /> : <span className="changed-blank" />}
            <div><b>{it.name}</b> <span className="dim">{it.kind}</span>
              <div className="dim num">{shots.length} {shots.length === 1 ? t("shot") : t("shots")}: {shots.slice(0, 6).join(", ")}{shots.length > 6 ? t(" and {n} more", { n: shots.length - 6 }) : ""}</div></div>
            <button className="btn ghost small" aria-label={t("Choose which shots to move for {name}", { name: it.name })} onClick={() => setReview(it.id)}>{t("Choose which to move")}</button>
          </li>
        ))}
      </ul>
      {err && <div className="error-text" role="alert">{err}</div>}
    </Sheet>
  );
}
