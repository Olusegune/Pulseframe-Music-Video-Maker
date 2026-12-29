import { t as tr } from "./i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, AUTO_SHEET_MODEL, errorText, type CatalogItem, type RefItem } from "./api";
import { ask } from "./ask";
import { AssetPicture } from "./AssetPicture";
import { ModelPicker } from "./ModelPicker";

export type PackPanel = { id: string; key: string; label: string; status: "not_started" | "generating" | "review" | "approved" | "failed"; file: string | null;
  outdated: boolean; in_shots?: boolean; inferred: string[]; job: { id: string; output: string | null; error: string | null; state?: string } | null };
export type Pack = { name: string; master: { n: number; file: string; use_style: boolean; use_proportions: boolean; change: string } | null; stale: boolean;
  pictures: string[]; shared: Record<string, string[]>; combined: boolean; shows: { id: string; label: string; unseen: string }[];
  sheets: { id: string; title: string; panels: PackPanel[]; contact_sheet: string | null }[];
  use?: { options: { file: string; label: string }[]; picks: Partial<Record<Slot, string>>; active: boolean; ready: boolean } };
type Slot = "identity" | "face" | "figure";
const SLOTS: [Slot, string][] = [["identity", "Identity"], ["face", "Face"], ["figure", tr("Full length")]];
type Est = { signature?: string; count: number; title: string; usd: number | null; kie_credits_est?: number; basis?: string };

const PROVIDERS = [["kie", "Kie.ai"], ["fal", "fal.ai"], ["openai", "OpenAI"], ["google", "Google"]] as const;
const SAYS = { not_started: tr("Not made"), generating: tr("Being made…"), review: tr("Ready for review"), approved: "Approved", failed: "Failed" };
const price = (e: Est) => e.usd != null ? `about $${e.usd.toFixed(2)}${e.kie_credits_est ? ` (${e.kie_credits_est} Kie credits)` : ""}` : tr("a price this model doesn't publish");

/** Pure: where a set of panels stands, in words ("" when none has been asked for). */
export function progressWords(panels: PackPanel[]): string {
  const n = (s: PackPanel["status"]) => panels.filter((p) => p.status === s).length;
  return [[n("generating"), tr("being made")], [n("review"), tr("ready for you to review")], [n("failed"), "failed"], [n("approved"), "approved"]]
    .filter(([count]) => count).map(([count, words]) => `${count} ${words}`).join(" · ");
}

/** One character's reference pack: approve a master picture, choose sheets and panels, see the price, then approve each panel by itself. */
export function PackTab({ dir, item, unused, behind, onReview, onCut, onShow, onChanged }: {
  dir: string; item: RefItem; unused?: boolean; behind?: number; onReview?: () => void; onCut: () => void; onShow: (file: string) => void; onChanged?: () => void;
}) {
  const [picks, setPicks] = useState<Partial<Record<Slot, string>>>({});
  const [pack, setPack] = useState<Pack | null>(null);
  const [editing, setEditing] = useState(false);
  const [file, setFile] = useState("");
  const [only, setOnly] = useState(false);
  const [shows, setShows] = useState<string[]>([]);
  const [inferred, setInferred] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [useStyle, setUseStyle] = useState(false);
  const [useShape, setUseShape] = useState(false);
  const [change, setChange] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [provider, setProvider] = useState("kie");
  const [model, setModel] = useState(AUTO_SHEET_MODEL.kie);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [est, setEst] = useState<Est | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [compare, setCompare] = useState<string | null>(null);
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const progress = useRef<HTMLDivElement>(null);

  const load = useCallback(() => api.refgen<Pack>(dir, "pack", { id: item.id }).then((p) => { if (p?.sheets) setPack(p); }).catch((e) => setErr(errorText(e))), [dir, item.id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.renderCatalog(provider, "image").then((c) => setCatalog(Array.isArray(c) ? c : [])).catch(() => setCatalog([])); }, [provider]);
  const working = pack?.sheets.some((s) => s.panels.some((p) => p.status === "generating")) ?? false;
  useEffect(() => {
    if (!working) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [working, load]);
  const request = (ids: string[]) => ({ ids, views: ids, provider, model });
  useEffect(() => {
    setEst(null);
    if (!picked.length || !model || !pack?.master) return;
    let alive = true;
    api.refgen<Est>(dir, "estimate", request(picked)).then((e) => { if (alive) { setEst(e); setErr(""); } }).catch((e) => { if (alive) setErr(errorText(e)); });
    return () => { alive = false; };
  }, [dir, picked.join(","), provider, model, pack?.master?.n]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!pack) return <p className="dim">{err || tr("Loading the reference pack…")}</p>;
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setErr(""); try { await fn(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); } };
  const chosen = file || pack.master?.file || pack.pictures[0] || "";
  const others = pack.shared[chosen] ?? [];
  const missing = pack.shows.filter((s) => !shows.includes(s.id));
  const proposal = missing.length ? `Draw ${missing.map((s) => s.unseen).join("; ")} to match what is visible: the same materials, colours, build and art style, kept simple with nothing new added.` : "";
  const unseenText = inferred ?? proposal;
  const canApprove = !!chosen && only && !others.length && !pack.combined && (!missing.length || (agreed && !!unseenText.trim())) && !busy;

  const approve = () => run(async () => {
    setPack(await api.refgen<Pack>(dir, "pack_master", { id: item.id, file: chosen, shows, only_them: only, inferred: unseenText, use_style: useStyle, use_proportions: useShape, change }));
    setEditing(false); setPicked([]);
  });
  const generate = (ids: string[]) => run(async () => {
    const e = await api.refgen<Est>(dir, "estimate", request(ids));
    const ok = await ask(tr("Make {n} panel{n2} of {name} with {title}?\n\nCost: {n3}.{n4}\n\nNothing is sent until you press Make. ", { n: ids.length, n2: ids.length === 1 ? "" : "s", name: pack.name, title: e.title, n3: price(e), n4: e.basis ? `\n${e.basis}.` : "" })
      + tr("Each panel is kept only if you approve it."), { ok: tr("Make them") });
    if (!ok) return;
    await api.refgen(dir, "queue", { ...request(ids), confirmed: true, quote_signature: e.signature });
    setPicked([]); await load();
    progress.current?.scrollIntoView?.({ block: "start" });
  });
  const route = (p: PackPanel) => run(async () => setPack(await api.refgen<Pack>(dir, "pack_route", { id: item.id, panel: p.id.slice(5).split("__")[0], enabled: !p.in_shots })));
  const act = (action: "use" | "discard", job: string) => run(async () => { await api.refgen(dir, action, { job }); await load(); });

  const useNow = (action: "pack_use" | "pack_unuse") => run(async () => {
    setPack(await api.refgen<Pack>(dir, action, { id: item.id, ...(action === "pack_use" && { picks: { ...pack.use!.picks, ...picks } }) }));
    setPicks({}); onChanged?.(); window.dispatchEvent(new Event("pf-library-changed"));
  });
  const every = pack.sheets.flatMap((s) => s.panels);
  const asked = every.filter((p) => p.status !== "not_started");
  const making = every.filter((p) => p.status === "generating").length;

  return (
    <div className="pack">
      {err && <div className="error-text" role="alert">{err}</div>}
      <h4>{tr("1. Master picture")}</h4>
      {pack.stale && <p className="mp-warn" role="status">{tr("The approved master is no longer one of {name}'s pictures. Approve one again.", { name: pack.name })}</p>}
      {!pack.pictures.length ? <p className="dim">{tr("Add or make a picture of {name} first (Overview tab). The pack is drawn from it.", { name: pack.name })}</p>
        : pack.master && !editing ? <div className="as-actions">
          <button className="link" onClick={() => onShow(pack.master!.file)}>{tr("Approved master (design {n})", { n: pack.master.n })}</button>
          <span className="dim">{pack.master.use_style ? tr("Project art style applied. ") : tr("Keeps the picture's own art style. ")}{pack.master.use_proportions ? tr("Saved proportions applied. ") : ""}{pack.master.change && tr("Change: {change}", { change: pack.master.change })}</span>
          <button className="btn sm ghost" onClick={() => setEditing(true)}>{tr("Change…")}</button>
        </div> : <fieldset disabled={busy}>
          <label className="field"><span>{tr("Picture to use")}</span><select className="text-input" aria-label={tr("Master picture")} value={chosen} onChange={(e) => { setFile(e.target.value); setOnly(false); onShow(e.target.value); }}>
            {pack.pictures.map((f, n) => <option key={f} value={f}>{tr("Picture")}{" "}{n + 1}: {f.split("/").pop()}</option>)}</select></label>
          <AssetPicture dir={dir} file={chosen} name={`${pack.name}, proposed master`} />
          {others.length > 0 && <p className="mp-warn">{tr("This picture also belongs to")}{" "}{others.join(", ")}.</p>}
          <label className="as-check"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} disabled={others.length > 0 || pack.combined} />{" "}{tr("It shows only")}{" "}{pack.name}{tr(", nobody else")}</label>
          {(!only || others.length > 0 || pack.combined) && <p className="dim">{tr("More than one character in it? Which one is")}{" "}{pack.name}? <button className="link" onClick={() => { onShow(chosen); onCut(); }}>{tr("Cut out {name}…", { name: pack.name })}</button>{" "}{tr("Save the cut as the main picture (or a new asset), then approve it.")}</p>}
          <b>{tr("What does it show?")}</b>
          {pack.shows.map((s) => <label key={s.id} className="as-check"><input type="checkbox" checked={shows.includes(s.id)}
            onChange={(e) => { setShows(e.target.checked ? [...shows, s.id] : shows.filter((x) => x !== s.id)); setInferred(null); setAgreed(false); }} /> {s.label}</label>)}
          {missing.length > 0 && <>
            <p className="mp-warn">{tr("Must be inferred:")}{" "}{missing.map((s) => s.unseen).join("; ")}.</p>
            <label className="field"><span>{tr("Proposed design for the unseen parts (edit it)")}</span><textarea className="text-input" aria-label={tr("Design for unseen parts")} maxLength={600} value={unseenText} onChange={(e) => { setInferred(e.target.value); setAgreed(false); }} /></label>
            <label className="as-check"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />{" "}{tr("I approve drawing the unseen parts this way")}</label></>}
          <b>{tr("Changes (optional: leave empty to keep the character as in the picture)")}</b>
          <label className="as-check"><input type="checkbox" checked={useStyle} onChange={(e) => setUseStyle(e.target.checked)} />{" "}{tr("Redraw in the project's art style")}</label>
          {item.proportions?.words && <label className="as-check"><input type="checkbox" checked={useShape} onChange={(e) => setUseShape(e.target.checked)} />{" "}{tr("Apply the saved body & face proportions")}</label>}
          <label className="field"><span>{tr("Wardrobe, age or other change")}</span><input className="text-input" aria-label={tr("Requested change")} maxLength={300} value={change} onChange={(e) => setChange(e.target.value)} /></label>
          <div className="as-actions"><button className="btn primary" disabled={!canApprove} onClick={approve}>{tr("Approve as master")}</button>
            {editing && <button className="btn ghost" onClick={() => setEditing(false)}>{tr("Cancel")}</button>}</div>
        </fieldset>}

      {pack.master && !editing && <>
        <h4>{tr("2. Sheets and panels")}</h4>
        <p className="dim">{tr("Approved panels stay separate until you use them: identity, face and full length under Use in shots, single expressions and poses with Add to shot references. A shot’s input preview shows what fits the chosen model. Existing takes are not changed.")}</p>
        {working && <div className="as-actions"><button className="btn ghost" disabled={busy} onClick={() => run(async () => setPack(await api.refgen<Pack>(dir, "pack_cancel", { id: item.id })))}>{tr("Stop pending panels")}</button>
          <span className="dim">{tr("Stops waiting panels only. Panels being prepared or already submitted may still finish and cost money.")}</span></div>}
        <div ref={progress}>{asked.length > 0 && <div className="pack-progress" role="status">
          <b>{progressWords(every)}</b>
          {making > 0 && <><progress max={asked.length} value={asked.length - making} aria-label={tr("Panels finished")} />
            <span className="dim">{asked.length - making}{" "}{tr("of")}{" "}{asked.length}{" "}{tr("finished. This updates by itself; you can keep working.")}</span></>}
        </div>}</div>
        {pack.sheets.map((s) => {
          const ids = s.panels.map((p) => p.id);
          const all = ids.every((id) => picked.includes(id));
          return <div key={s.id} className="pack-sheet">
            <label className="as-check"><input type="checkbox" checked={all} onChange={() => setPicked(all ? picked.filter((x) => !ids.includes(x)) : [...new Set([...picked, ...ids])])} /> <b>{s.title}</b>
              <span className="dim">{progressWords(s.panels) || tr("{n} panels, none made", { n: s.panels.length })}</span></label>
            <details open={opened[s.id] ?? s.panels.some((p) => p.status === "review" || p.status === "failed")}>
              <summary onClick={(e) => { e.preventDefault(); setOpened({ ...opened, [s.id]: !(e.currentTarget.parentElement as HTMLDetailsElement).open }); }}>{opened[s.id] ?? s.panels.some((p) => p.status === "review" || p.status === "failed") ? tr("Hide") : tr("Show")}{" "}{tr("the")}{" "}{s.title.toLowerCase()}{" "}{tr("panels")}</summary>
              {s.id === "vocal" && <p className="dim">{tr("Approximate mouth shapes for reference. This is not timed lip-sync.")}</p>}
              <ul className="as-results pack-panels">{s.panels.map((p) => <li key={p.id}>
                <label className="as-check"><input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, p.id] : picked.filter((x) => x !== p.id))} /> {p.label}</label>
                <span className="dim">{SAYS[p.status]}{p.outdated ? tr(" · from an earlier design") : ""}{p.inferred.length ? tr(" · partly inferred") : ""}</span>
                {p.status === "review" && p.job?.output ? <AssetPicture dir={dir} file={p.job.output} name={`New ${p.label}`} />
                  : p.file && <AssetPicture dir={dir} file={p.file} name={`Approved ${p.label}`} />}
                {compare === p.id && pack.master && <div role="group" aria-label={tr("Compare {label} with master", { label: p.label })}>
                  <b>{tr("Approved master")}</b><AssetPicture dir={dir} file={pack.master.file} name="Master for comparison" />
                  <b>{tr("Panel")}</b><AssetPicture dir={dir} file={p.status === "review" && p.job?.output ? p.job.output : p.file!} name="Panel for comparison" />
                </div>}
                {p.status === "failed" && p.job?.error && <span className="error-text">{p.job.error}</span>}
                <div className="as-actions">
                  {(p.file || (p.status === "review" && p.job?.output)) && <button className="btn sm ghost" onClick={() => setCompare(compare === p.id ? null : p.id)}>{compare === p.id ? tr("Hide comparison") : tr("Compare with master")}</button>}
                  {p.file && ["expressions", "vocal", "poses"].includes(s.id) && <button className="btn sm ghost" disabled={busy || (!p.in_shots && p.outdated)} onClick={() => route(p)}>{p.in_shots ? tr("Remove from shot references") : tr("Add to shot references")}</button>}
                  {p.status === "review" && p.job && <><button className="btn sm primary" disabled={busy} onClick={() => act("use", p.job!.id)}>{tr("Approve")}</button>
                    <button className="btn sm ghost" disabled={busy} onClick={() => act("discard", p.job!.id)}>{tr("Discard")}</button></>}
                  {p.status !== "not_started" && p.status !== "generating" && <button className="btn sm ghost" disabled={busy} onClick={() => generate([p.id])}>{tr("Retry…")}</button>}
                </div>
              </li>)}</ul>
              {s.panels.some((p) => p.file) && <button className="btn ghost" disabled={busy} onClick={() => run(async () => setPack(await api.refgen<Pack>(dir, "sheet", { id: item.id, pack: s.id })))}>{tr("Put approved panels on a sheet")}</button>}
              {s.contact_sheet && <AssetPicture dir={dir} file={s.contact_sheet} name={`${s.title} sheet`} />}
            </details>
          </div>;
        })}
        {pack.use?.ready && <section className="as-card pack-use" aria-label={tr("Use in shots")}>
          <h4>{tr("3. Use in shots")}</h4>
          <p className="dim">{tr("Shots get these single pictures, each for its own job. Free. Your earlier pictures stay in the project and can be put back.")}</p>
          <div className="pack-use-row">{SLOTS.map(([slot, label]) => {
            const file = picks[slot] ?? pack.use!.picks[slot] ?? "";
            return <div key={slot}>
              <label className="field"><span>{label}</span><select className="text-input" aria-label={tr("{label} picture", { label: label })} value={file} disabled={busy} onChange={(e) => setPicks({ ...picks, [slot]: e.target.value })}>
                {slot !== "identity" && <option value="">{tr("None")}</option>}
                {pack.use!.options.map((o) => <option key={o.file} value={o.file}>{o.label}</option>)}</select></label>
              {file && <AssetPicture dir={dir} file={file} name={`${label} for shots`} />}
            </div>;
          })}</div>
          {(picks.identity ?? pack.use.picks.identity) === pack.master?.file && pack.use.options.length > 1 && <p className="dim">{tr("If the master is a sheet with several views, choose a single head picture for identity.")}</p>}
          <div className="as-actions">
            <button className="btn primary" disabled={busy || (pack.use.active && !Object.keys(picks).length)} onClick={() => useNow("pack_use")}>{!pack.use.active ? tr("Use in shots") : Object.keys(picks).length ? tr("Use these instead") : tr("In use")}</button>
            {pack.use.active && <button className="btn ghost" disabled={busy} onClick={() => useNow("pack_unuse")}>{tr("Put the earlier pictures back")}</button>}
          </div>
          {!!behind && <p className="mp-warn" role="note">{behind === 1 ? tr("1 approved shot still uses") : tr("{behind} approved shots still use", { behind: behind })}{" "}{tr("an earlier picture of")}{" "}{pack.name}. <button className="link" onClick={onReview}>{tr("Choose which to move")}</button></p>}
          {unused && <p className="mp-warn" role="note">{tr("No shot uses {name} yet. A character joins the shots whose performer has the same name; otherwise add it to scenes under Open the library.", { name: pack.name })}</p>}
        </section>}
        <div className="as-prompt-row">
          <select className="text-input" aria-label={tr("Pack image service")} value={provider} onChange={(e) => { setProvider(e.target.value); setModel(AUTO_SHEET_MODEL[e.target.value]); }}>
            {PROVIDERS.map(([p, label]) => <option key={p} value={p}>{label}</option>)}</select>
          <ModelPicker catalog={catalog} value={model} onChange={setModel} label={tr("Pack image model")} onRefresh={async () => setCatalog(await api.renderCatalog(provider, "image", true))} />
        </div>
        <div className="as-actions">
          <span className="dim">{!picked.length ? tr("Choose the panels to make.") : est ? tr("{count} pictures, {n}", { count: est.count, n: price(est) }) : tr("Working out the price…")}</span>
          <button className="btn primary" disabled={!picked.length || !est || busy} onClick={() => generate(picked)}>{busy ? tr("Working…") : tr("Generate…")}</button>
        </div>
      </>}
    </div>
  );
}
