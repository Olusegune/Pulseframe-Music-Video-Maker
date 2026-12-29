import { t } from "./i18n";
import { useEffect, useState } from "react";
import { api, errorText, type Library } from "./api";

/** An approved shot stays on the picture versions it was approved with. When an asset's picture has since changed, the shot says so here, with the way to move it on.
 *  Switching makes nothing and costs nothing. */
export function OldPictures({ dir, shotId, refresh, onChanged }: { dir: string; shotId: string; refresh?: unknown; onChanged: () => void }) {
  const [old, setOld] = useState<{ shot: string; items: { id: string; name: string }[] }>({ shot: "", items: [] });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    api.library<Library>(dir, "library").then((lib) => {
      const items = (lib?.items ?? []).filter((i) => lib.behind?.[i.id]?.includes(shotId)).map((i) => ({ id: i.id, name: i.name }));
      if (live) setOld({ shot: shotId, items });
    }).catch(() => {});
    return () => { live = false; };
  }, [dir, shotId, refresh, turn]);
  useEffect(() => { setNote(""); }, [shotId]);
  const items = old.shot === shotId ? old.items : [];
  if (!items.length && !note) return null;
  const move = async () => {
    setBusy(true); setNote("");
    try {
      let changed = 0;
      for (const it of items) changed += (await api.library<{ changed: string[] }>(dir, "adopt", { id: it.id, shots: [shotId] })).changed.length;
      if (!changed) setNote(t("This shot is locked, so it keeps the earlier picture. Unlock it to switch."));
      setTurn((n) => n + 1); onChanged();
    } catch (e) { setNote(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <div className="old-pics" role="status">
      {items.length > 0 && <>
        <span>{t("This shot uses an earlier picture of")}{" "}<b>{items.map((i) => i.name).join(", ")}</b>.</span>
        <button className="btn small" onClick={move} disabled={busy}>{items.length === 1 ? t("Use the new picture") : t("Use the new pictures")}</button>
        <span className="dim">{t("Free. The keyframe changes when you make it again.")}</span>
      </>}
      {note && <span className="error-text">{note}</span>}
    </div>
  );
}
