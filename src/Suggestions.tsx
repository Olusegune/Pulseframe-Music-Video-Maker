import { t } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { api, errorText, type AgentProposal } from "./api";
import { SuggestedSet } from "./SetAsk";
import "./setplan.css";
import { MODE_LABEL, type FitMode } from "./takeWindowMath";

/** What a proposal would do, in a sentence the filmmaker can answer yes or no to. */
export function proposalText(p: AgentProposal): string {
  if (p.says) return p.says;          // a picture suggestion: the engine words it from the suggestion itself
  const shots = p.args.shots ?? (p.args.shot ? [p.args.shot] : []);
  const words = p.tool.replace(/_/g, " ");
  const note = (p.args as { note?: unknown }).note;
  if (p.tool === "give_direction_note" && typeof note === "string") return t("Give the Director this note: “{note}”", { note });          // the words themselves: they may have come from a file
  if (p.tool === "set_director_style") { const id = String((p.args as { id?: unknown }).id ?? ""); return t("Direct it in the manner of {n}", { n: id.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") }); }
  if (!shots.length) { const id = (p.args as { id?: unknown }).id; return `${words.charAt(0).toUpperCase()}${words.slice(1)}${typeof id === "string" ? `: ${id}` : ""}`; }
  const where = shots.length === 1 ? shots[0] : `${shots.length} shots (${shots.slice(0, 3).join(", ")}${shots.length > 3 ? "…" : ""})`;
  if (p.tool === "set_take_window" && p.args.fit) {
    const f = p.args.fit;
    const how = f.mode === "window" ? t("from {n} s into its take", { n: (f.in_s ?? 0).toFixed(1) }) : (MODE_LABEL[f.mode as FitMode] ?? f.mode).toLowerCase();
    return `Show ${where} ${how}`;
  }
  if (p.tool === "clear_take_window") return t("Show {where} from the start of its take again", { where });
  if (p.tool === "render_shots") return t("Render {where} on {n}{n2}{n3}", { where, n: p.args.provider ?? t("a service"), n2: p.args.model ? ` (${p.args.model})` : "", n3: p.cost?.usd != null ? t(": about ${n}", { n: p.cost.usd.toFixed(2) }) : "" });
  if (p.tool === "approve_take") return t("Approve a take for {where}", { where });
  return `${words} on ${where}`;
}

/** Pure: the waiting picture a suggestion uses, only when it is a name the engine makes (the suggestion is part of the project, which can come from someone else). */
export function waitingPicture(p: AgentProposal): string | null {
  const f = (p.args as { file?: unknown }).file;
  return typeof f === "string" && /^agent\/pictures\/[0-9a-f]{32}\.(png|jpg)$/.test(f) ? f : null;
}

const CHANGED = "pf-suggestions-changed";

/** The project's suggestions and the filmmaker's answer to them, shared by the suggestions sheet and the assistant panel so there is one way to apply one. */
export function useSuggestions(dir: string, onChanged?: () => void) {
  const [list, setList] = useState<AgentProposal[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [priced, setPriced] = useState<Record<string, number>>({});          // a render's price, worked out here (the agent has no provider keys)
  const load = useCallback(() => { api.agent<{ proposals: AgentProposal[] }>(dir, "proposals").then((r) => setList(r?.proposals ?? [])).catch((e) => setError(errorText(e))); }, [dir]);
  useEffect(() => {
    load();
    window.addEventListener(CHANGED, load);
    window.addEventListener("focus", load);                                    // a connected program may have suggested something while the person was in its window
    return () => { window.removeEventListener(CHANGED, load); window.removeEventListener("focus", load); };
  }, [load]);

  const getPrice = async (p: AgentProposal) => {
    setBusy(p.id); setError("");
    try {
      const e = await api.renderEstimate(dir, p.args.shots ?? [], p.args.provider ?? "fal", p.args.model ?? null);
      if (typeof e.usd !== "number") setError(t("This model's price is not published, so PULSEFRAME cannot say what this would cost. Render it yourself from the Render queue if you want it."));
      else { const usd = e.usd; setPriced((cur) => ({ ...cur, [p.id]: usd })); }
    } catch (e) { setError(errorText(e)); } finally { setBusy(""); }
  };
  const answer = async (p: AgentProposal, action: "apply" | "reject") => {
    setBusy(p.id); setError("");
    try {
      // applying a request to render is the confirmation of its price: the token is bound to exactly the shots and provider the request names
      const token = action === "apply" && p.tool === "render_shots"
        ? await api.confirmSpend(dir, p.args.shots ?? [], p.args.provider ?? "fal", p.args.kind === "image" ? "image" : "video") : null;
      await api.agent(dir, action, p.id, token);
      if (action === "apply") onChanged?.();
    } catch (e) { setError(errorText(e)); } finally { setBusy(""); window.dispatchEvent(new Event(CHANGED)); }
  };
  return { list, busy, error, priced, load, getPrice, answer };
}

export type Suggestions = ReturnType<typeof useSuggestions>;

/** One waiting suggestion with its two answers. A render shows its price before it can be started. */
export function SuggestionCard({ p, s, dir, onReview }: { p: AgentProposal; s: Suggestions; dir?: string; onReview?: (p: AgentProposal) => void }) {
  const usd = p.cost?.usd ?? s.priced[p.id];
  const review = p.tool === "edit_my_film" && !!onReview;          // an editing pass is read and ticked in its own sheet; its Apply is there
  const picture = dir ? waitingPicture(p) : null;
  return (
    <div className="tw-row ag-row">
      {dir && p.tool === "arrange_set" && <SuggestedSet dir={dir} set={String((p.args as { set?: unknown }).set ?? "")} steps={(p.args as { steps?: unknown }).steps ?? []} preview={(data) => api.realSets<{ view?: { file: string } }>("preview", dir, data)} />}
      {picture && <img className="ag-picture" src={api.mediaUrl(`${dir}/${picture}`)} alt={t("The picture this suggestion uses")} />}
      <div><b>{proposalText(p)}</b>{p.reason && <div className="dim">{p.reason}</div>}<div className="dim">{t("from")}{" "}{p.actor === "chat" ? t("this assistant") : p.actor}</div></div>
      <button className="btn small" disabled={!!s.busy} onClick={() => s.answer(p, "reject")}>{t("Not now")}</button>
      {p.tool === "edit_my_film" && !onReview ? <span className="dim">{t("Review it in Ask the director")}</span> : review ? <button className="btn small primary" disabled={!!s.busy} onClick={() => onReview!(p)}>{t("Review the changes")}</button> : p.tool === "render_shots" && usd == null
        ? <button className="btn small primary" disabled={!!s.busy} onClick={() => s.getPrice(p)}>{s.busy === p.id ? t("Working out the price…") : t("Show the price")}</button>
        : <button className="btn small primary" disabled={!!s.busy} onClick={() => s.answer(p, "apply")}>{s.busy === p.id ? t("Applying…") : p.tool === "render_shots" ? t("Render (about ${n})", { n: (usd as number).toFixed(2) }) : t("Apply")}</button>}
    </div>
  );
}
