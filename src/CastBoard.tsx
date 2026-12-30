import { t, pluralS } from "./i18n";
import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type CastBoard } from "./api";

/** One cell of the grid: the clothes named for this person in this scene, and whether they drift within the scene or change from the last one. */
export function Cell({ cell, onShot }: { cell?: CastBoard["people"][number]["cells"][string]; onShot: (id: string) => void }) {
  if (!cell) return <td className="cb-empty" aria-label={t("not in this scene")}>·</td>;
  const flag = cell.drift.length ? "drift" : cell.changed ? "change" : "";
  return (
    <td className={`cb-cell ${flag}`} title={cell.drift.length ? t("Different clothes in {n}", { n: cell.drift[0].join(t(" and ")) }) : cell.changed ? t("Different from the last scene they were in") : ""}>
      {cell.unknown ? <span className="dim">{t("not described")}</span> : <span>{cell.words.slice(0, 7).join(" ")}</span>}
      {cell.drift.length > 0 && <div><button className="link" onClick={() => onShot(cell.drift[0][1])}>{t("drifts:")}{" "}{cell.drift[0].join(" / ")}</button></div>}
      {!cell.drift.length && cell.changed && <div className="dim">{t("changes")}</div>}
    </td>
  );
}

/** Who wears what, scene by scene. Marks where one person's clothes drift inside a scene (the model will draw two outfits) or change between scenes. Reads the shots' wardrobe notes. */
export function CastBoardSheet({ dir, onClose, onSelectShot }: { dir: string; onClose: () => void; onSelectShot: (id: string) => void }) {
  const [b, setB] = useState<CastBoard | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api.castBoard(dir).then(setB).catch((e) => setError(errorText(e))); }, [dir]);
  return (
    <Sheet onDismiss={onClose} label={t("Cast board")} className="wide">
        <h2>{t("Cast board")}</h2>
        <p className="sub">{t("Who wears what, scene by scene, read from the shots' wardrobe notes.")}{" "}<b>{t("Drifts")}</b>{" "}{t("means two shots of one scene dress the same person very differently;")}{" "}<b>{t("changes")}</b>{" "}{t("means different from the last scene they were in (fine if it is a costume change). It reads words only, so it can miss what the words do not say.")}</p>
        {!b && !error && <p className="dim">{t("Reading the wardrobe notes…")}</p>}
        {b && !b.people.length && <p className="dim">{t("No people are named in the shots yet.")}</p>}
        {b && b.people.length > 0 && <p className="dim">{b.summary.people}{" "}{t("people ·")}{" "}{b.summary.drift}{" "}{t("drift")}{b.summary.drift === 1 ? "" : pluralS}{" "}{t("within a scene ·")}{" "}{b.summary.changes}{" "}{t("change")}{b.summary.changes === 1 ? "" : pluralS}{" "}{t("between scenes.")}</p>}
        {b && b.people.length > 0 && (
          <div className="cb-wrap"><table className="cb">
            <thead><tr><th scope="col">{t("Person")}</th>{b.scenes.map((s) => <th key={s.number} scope="col" title={s.heading}>{s.number}</th>)}</tr></thead>
            <tbody>{b.people.map((p) => (
              <tr key={p.person}><th scope="row">{p.person}</th>{b.scenes.map((s) => <Cell key={s.number} cell={p.cells[String(s.number)]} onShot={onSelectShot} />)}</tr>))}</tbody>
          </table></div>)}
        {error && <div className="error-text">{error}</div>}
        <div className="sheet-actions"><button className="btn" onClick={onClose}>{t("Close")}</button></div>
      </Sheet>
  );
}
