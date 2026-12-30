import { t, pluralS } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, type DirectorsReview, type ReviewFinding } from "./api";

/** The kinds of finding, in the words a filmmaker would use. */
export const KIND_LABEL: Record<string, string> = {
  off_beat: "Timing", section_change: t("The music changes"), climax_pace: t("The high point"), same_framing: "Variety", too_many_beats: t("Too much in one shot"), payoff_cut_away: t("A payoff that may be cut away"),
  footage_left_out: t("Footage left out"), continuity: "Continuity", director_caution: t("Noted when planned"),
};

/** A look at the whole cut as a viewer would see it, with fixes you accept one by one. Free and offline: nothing is rendered, charged or changed until you apply a suggestion. */
export function DirectorsReviewSheet({ dir, onClose, onSelectShot, onOpenSuggestions }: { dir: string; onClose: () => void; onSelectShot: (id: string) => void; onOpenSuggestions: () => void }) {
  const [rev, setRev] = useState<DirectorsReview | null>(null);
  const [filed, setFiled] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(() => { api.directorsReview(dir, "review").then(setRev).catch((e) => setError(errorText(e))); }, [dir]);
  useEffect(load, [load]);

  const suggest = async (ids: string[] | null) => {
    setBusy(ids ? ids[0] : "all"); setError("");
    try {
      const r = await api.directorsReview<{ proposed: { finding: string }[] }>(dir, "propose", ids ? { ids } : {});
      setFiled(new Set([...filed, ...r.proposed.map((p) => p.finding)]));
    } catch (e) { setError(errorText(e)); } finally { setBusy(""); }
  };
  const withFix = (rev?.findings ?? []).filter((f) => f.proposal && !filed.has(f.id));
  return (
    <Sheet onDismiss={onClose} label={t("Director's review")} className="wide">
        <h2>{t("Director's review")}</h2>
        <p className="sub">{t("A look at the whole cut as a viewer would see it: the beat, the music's changes, the pace of the high point, shots asked to do too much, footage left out. Free and offline. Fixes become suggestions you accept one by one.")}</p>
        {!rev && !error && <p className="dim">{t("Looking at your cut…")}</p>}
        {rev && !rev.findings.length && <p className="status-ok">{t("Nothing stands out. The cut keeps to the beat and every shot holds what it is asked.")}</p>}
        {rev && rev.findings.length > 0 && <p className="dim">{rev.summary.findings}{" "}{t("thing")}{rev.summary.findings === 1 ? "" : pluralS}{" "}{t("to look at,")}{" "}{rev.summary.with_fix}{" "}{t("with a fix ready.")}</p>}
        {withFix.length > 1 && <button className="btn small primary" disabled={!!busy} onClick={() => suggest(null)}>{busy === "all" ? t("Filing…") : t("Suggest all {n} fixes", { n: withFix.length })}</button>}
        {filed.size > 0 && <p className="status-ok">{filed.size}{" "}{t("suggestion")}{filed.size === 1 ? "" : pluralS}{" "}{t("filed.")}{" "}<button className="link" onClick={onOpenSuggestions}>{t("Review them")}</button></p>}
        {(rev?.findings ?? []).map((f: ReviewFinding) => (
          <div key={f.id} className={`dr-row ${f.level}`}>
            <div><span className="chip">{KIND_LABEL[f.kind] ?? f.kind}</span> <b>{f.title}</b></div>
            <div className="dim">{f.detail}</div>
            <div className="dr-acts">
              {f.shots.slice(0, 4).map((s) => <button key={s} className="link" onClick={() => onSelectShot(s)}>{s}</button>)}
              {f.proposal && (filed.has(f.id) ? <span className="status-ok">{t("Suggested")}</span>
                : <button className="btn small" disabled={!!busy} onClick={() => suggest([f.id])} title={t("Files a suggestion; nothing changes until you apply it")}>{busy === f.id ? t("Filing…") : t("Suggest: {label}", { label: f.proposal.label })}</button>)}
            </div>
          </div>))}
        {error && <div className="error-text">{error}</div>}
        <div className="sheet-actions"><button className="btn" onClick={onClose}>{t("Close")}</button></div>
      </Sheet>
  );
}
