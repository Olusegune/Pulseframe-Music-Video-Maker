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
const WORD = { set: "set", partial: "needs a look", missing: "not set" } as const;

/** The film's Visual DNA in one place: what makes it look like itself, and what is still open. Read from what the project already holds; nothing here changes a picture or sends anything. */
export function VisualDna({ dir }: { dir: string }) {
  const [d, setD] = useState<Dna | null>(null);
  useEffect(() => { Promise.resolve(api.visualDna(dir)).then((x) => setD((x as Dna) ?? null)).catch(() => {}); }, [dir]);
  if (!d || !Array.isArray(d.checklist)) return null;
  const open = d.checklist.filter((s) => s.state !== "set").length;
  return (
    <Fold id="visual-dna" title="Visual DNA" hint={open ? `${open} to look at` : "complete"} defaultOpen={open > 0}>
      <div className="vdna">
        <p className="dim">Everything that makes this film look like itself, gathered from your style, rules, people, picture model and measured keyframes. Findings about shots that wander from it appear in the Supervisor, where you accept, ignore or ask for a fix.</p>
        <ul className="vdna-list">{d.checklist.map((s) => (
          <li key={s.id} className={`vdna-${s.state}`}><span aria-label={WORD[s.state]}>{MARK[s.state]}</span> <b>{s.label}</b>{s.hint ? <span className="dim"> {s.hint}</span> : null}</li>))}</ul>
        <dl className="vdna-facts">
          <dt>Look</dt><dd>{d.look.name}{d.other_looks.scenes + d.other_looks.shots ? `, with another look in ${d.other_looks.scenes} scene${d.other_looks.scenes === 1 ? "" : "s"} and ${d.other_looks.shots} shot${d.other_looks.shots === 1 ? "" : "s"}` : ""}</dd>
          <dt>Picture model</dt><dd>{d.model.baseline ?? "not chosen yet"} <span className="dim">· {d.model.policy}</span></dd>
          <dt>People</dt><dd>{d.people.length ? d.people.map((p) => `${p.name} (${p.pictures} picture${p.pictures === 1 ? "" : "s"})`).join(", ") : "none yet"}</dd>
          <dt>Things</dt><dd>{d.things.wardrobe} wardrobe, {d.things.prop} prop{d.things.prop === 1 ? "" : "s"}, {d.things.set} place{d.things.set === 1 ? "" : "s"}</dd>
          <dt>Measured</dt><dd>{d.style.scored ? `${d.style.scored} keyframe${d.style.scored === 1 ? "" : "s"} scored, ${d.style.drifting_count} under ${d.style.threshold}` : "not measured yet"}{d.style.drifting.length ? `: ${d.style.drifting.join(", ")}` : ""}</dd>
        </dl>
        {d.style.drifting_count > 0 && <button className="btn small" onClick={() => window.dispatchEvent(new Event("pf-open-supervisor"))}>Review in the Supervisor</button>}
      </div>
    </Fold>);
}
