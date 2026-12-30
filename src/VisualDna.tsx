import { t, pluralS } from "./i18n";
import { useEffect, useState } from "react";
import { api } from "./api";
import { Fold } from "./Fold";

export type DnaStep = { id: string; label: string; state: "set" | "partial" | "missing"; hint: string };
export type Dna = {
  look: { id: string; name: string; words: string };
  bible: { filled: string[]; empty: string[]; text: Record<string, string> };
  other_looks: { scenes: number; shots: number };
  model: { policy: string; baseline: string | null };
  people: { id: string; name: string; pictures: number; in_shots: boolean; look: string | null }[];
  unnamed_people: string[];
  things: { wardrobe: number; prop: number; set: number };
  style: { anchors: number; scored: number; drifting: string[]; drifting_count: number; threshold: number };
  checklist: DnaStep[];
};

const MARK = { set: "✓", partial: "!", missing: "–" } as const;
const WORD = { set: "set", partial: t("needs a look"), missing: t("not set") } as const;

/** The film's Visual DNA in one place: what makes it look like itself, and what is still open. Read from what the project already holds; nothing here changes a picture or sends anything. */
export function VisualDna({ dir }: { dir: string }) {
  const [d, setD] = useState<Dna | null>(null);
  useEffect(() => { Promise.resolve(api.visualDna(dir)).then((x) => setD((x as Dna) ?? null)).catch(() => {}); }, [dir]);
  if (!d || !Array.isArray(d.checklist)) return null;
  const open = d.checklist.filter((s) => s.state !== "set").length;
  return (
    <Fold id="visual-dna" title={t("Visual DNA")} hint={open ? t("{open} to look at", { open: open }) : "complete"} defaultOpen={open > 0}>
      <div className="vdna">
        <p className="dim">{t("Everything that makes this film look like itself, gathered from your style, rules, people, picture model and measured keyframes. Findings about shots that wander from it appear in the Supervisor, where you accept, ignore or ask for a fix.")}</p>
        <ul className="vdna-list">{d.checklist.map((s) => (
          <li key={s.id} className={`vdna-${s.state}`}><span aria-label={WORD[s.state]}>{MARK[s.state]}</span> <b>{s.label}</b>{s.hint ? <span className="dim"> {s.hint}</span> : null}</li>))}</ul>
        <dl className="vdna-facts">
          <dt>{t("Look")}</dt><dd>{d.look.name}{d.other_looks.scenes + d.other_looks.shots ? t(", with another look in {scenes} scene{n} and {shots} shot{n2}", { scenes: d.other_looks.scenes, n: d.other_looks.scenes === 1 ? "" : "s", shots: d.other_looks.shots, n2: d.other_looks.shots === 1 ? "" : "s" }) : ""}</dd>
          <dt>{t("Picture model")}</dt><dd>{d.model.baseline ?? t("not chosen yet")} <span className="dim">· {d.model.policy}</span></dd>
          <dt>{t("People")}</dt><dd>{d.people.length ? d.people.map((p) => `${p.name} (${p.pictures} picture${p.pictures === 1 ? "" : "s"})`).join(", ") : t("none yet")}</dd>
          <dt>{t("Things")}</dt><dd>{d.things.wardrobe}{" "}{t("wardrobe,")}{" "}{d.things.prop}{" "}{t("prop")}{d.things.prop === 1 ? "" : pluralS}, {d.things.set}{" "}{t("place")}{d.things.set === 1 ? "" : pluralS}</dd>
          <dt>{t("Measured")}</dt><dd>{d.style.scored ? t("{scored} keyframe{n} scored, {drifting_count} under {threshold}", { scored: d.style.scored, n: d.style.scored === 1 ? "" : "s", drifting_count: d.style.drifting_count, threshold: d.style.threshold }) : t("not measured yet")}{d.style.drifting.length ? `: ${d.style.drifting.join(", ")}` : ""}</dd>
        </dl>
        {d.style.drifting_count > 0 && <button className="btn small" onClick={() => window.dispatchEvent(new Event("pf-open-supervisor"))}>{t("Review in the Supervisor")}</button>}
      </div>
    </Fold>);
}
