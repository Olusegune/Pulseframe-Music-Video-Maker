import { t as tr, pluralS } from "./i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Sheet } from "./Sheet";
import { api, errorText, fmtTime, type BoardShot, type Estimate, type Job, type Section } from "./api";
import * as I from "./icons";
import { FramesPanel } from "./Frames";
import { ask } from "./ask";
import { KeyframeBoard } from "./KeyframeBoard";
import { kfLine, kfSummary, kfToMake } from "./kfBoardLogic";
import { LookCheck } from "./LookCheck";
import { ColourMatchSheet } from "./ColourMatch";
import { TestShotSheet } from "./OneShotTest";
import { REMAKE_NOTE } from "./Render";
import { pickTestShot } from "./testShot";

/** Select → keyframes → review → video: pay for video only where the still is already right.
 *  Nothing is deleted: rejected stills are only hidden from automatic picks, and earlier takes stay in each shot's versions. */
type Option = { job: string; image: string; model: string; provider: string; created: number; rejected: boolean; check: boolean | null };
type Options = Record<string, { chosen: string | null; options: Option[]; active: number; failed: number }>;
type Route = { provider: string | null; model?: string; label?: string; free?: boolean; reason?: string };
type Step = "select" | "review" | "video";

const media = (dir: string, rel: string) => api.mediaUrl(`${dir}/${rel}`);
export const money = (e: Estimate | null, provider?: string | null) => !e ? "…" : provider === "comfyui" ? "free"
  : provider === "kie" && e.kie_credits_est != null ? `≈ ${Math.round(e.kie_credits_est)} Kie credits`
  : e.usd != null ? `≈ $${e.usd.toFixed(2)}` : e.usd_known > 0 ? `≈ $${e.usd_known.toFixed(2)} + ${e.unknown} unpriced`
  : tr("price not known in advance (billed by the provider)");

/** Song sections as the selection chips: neighbours with the same label merged, repeats numbered, empty ones left out. */
/** What the confirmation must say about end frames: which shots switch model, which can't use theirs. */
export const endNote = (e: Estimate | null) => {
  if (!e) return "";
  const sw = (e as Estimate & { end_frame_models?: { shot: string; title: string }[] }).end_frame_models ?? [];
  const no = (e as Estimate & { end_frame_unsupported?: string[] }).end_frame_unsupported ?? [];
  return (sw.length ? tr("\n\nShots with an end frame render on the start + end version: {n}.", { n: sw.map((s) => `${s.shot} → ${s.title}`).join(", ") }) : "")
    + (no.length ? tr("\n\nThis model can't use an end frame, so it won't be sent for: {n}.", { n: no.join(", ") }) : "");
};

export function sectionGroups(sections: Section[], shots: { start: number; end: number }[]) {
  const merged: { label: string; start: number; end: number }[] = [];
  for (const s of sections) {
    const last = merged[merged.length - 1];
    if (last && last.label === s.label) last.end = s.end; else merged.push({ label: s.label, start: s.start, end: s.end });
  }
  const total: Record<string, number> = {}, seen: Record<string, number> = {};
  merged.forEach((g) => { total[g.label] = (total[g.label] ?? 0) + 1; });
  const nice = (l: string) => l.charAt(0) + l.slice(1).toLowerCase();
  return merged.map((g) => ({ ...g, label: nice(g.label) + (total[g.label] > 1 ? ` ${(seen[g.label] = (seen[g.label] ?? 0) + 1)}` : "") }))
    .filter((g) => shots.some((x) => x.start < g.end - 0.01 && x.end > g.start + 0.01));
}

export function SelectReview({ dir, shots, sections, initial, onClose, onQueued, onTested, start = "select", look = "" }: {
  dir: string; shots: BoardShot[]; sections: Section[]; initial: string[]; onClose: () => void; onQueued: (jobs: Job[]) => void; onTested?: (shot: string) => void; start?: "select" | "review"; look?: string;
}) {
  const [step, setStep] = useState<Step>(start);
  const [view, setView] = useState<"sheet" | "list">("sheet");
  const [big, setBig] = useState<string | null>(null);
  const [modes, setModes] = useState<Record<number, string>>({});
  const [lockedNow, setLockedNow] = useState<Record<string, boolean>>({});
  const [sel, setSel] = useState<Set<string>>(new Set(initial));
  const [variants, setVariants] = useState(2);
  const [route, setRoute] = useState<{ image: Route; video: Route } | null>(null);
  const [est, setEst] = useState<Estimate | null>(null);
  const [opts, setOpts] = useState<Options>({});
  const [thumbs, setThumbs] = useState<Record<string, string | null>>({});
  const [note, setNote] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [colourOpen, setColourOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const ids = useMemo(() => shots.filter((s) => sel.has(s.id)).map((s) => s.id), [shots, sel]);
  const editable = (s: BoardShot) => !s.locked;

  useEffect(() => { api.direction(dir, "read").then((r) => setModes(Object.fromEntries(r.scenes.map((s) => [s.scene, s.mode])))).catch(() => {}); }, [dir]);
  useEffect(() => {
    Promise.all([api.routing<Route>(dir, "pick", { kind: "image" }), api.routing<Route>(dir, "pick", { kind: "video" })])
      .then(([image, video]) => setRoute({ image, video })).catch((e) => setErr(errorText(e)));
  }, [dir]);

  const refresh = useCallback(async () => {
    if (!ids.length) return;
    const o = await api.library<Options>(dir, "keyframe_options", { shots: ids });
    setOpts(o);
    const imgs = Object.values(o).flatMap((x) => x.options.map((p) => p.image));
    if (imgs.length) setThumbs(await api.thumbs(dir, imgs));
  }, [dir, ids]);
  useEffect(() => { if (step !== "select") refresh().catch(() => {}); }, [step]);   // eslint-disable-line react-hooks/exhaustive-deps
  const working = Object.values(opts).some((o) => o.active > 0);
  useEffect(() => {   // while stills are rendering, keep the grid current
    if (!working) return;
    const t = setInterval(() => refresh().catch(() => {}), 5000);
    return () => clearInterval(t);
  }, [working, refresh]);

  const kind: "image" | "video" = step === "video" ? "video" : "image";
  const r = route?.[kind];
  const target = step === "video" ? ids.filter((id) => opts[id]?.chosen) : ids.filter((id) => !opts[id]?.chosen);   // what the next button renders
  const perShot = kind === "image" ? variants : 1;
  useEffect(() => {   // live price for what the next button will do
    setEst(null);
    if (!r?.provider || !target.length) return;
    let live = true;
    const t = setTimeout(() => api.renderEstimate(dir, target, r.provider!, r.model ?? null, kind)
      .then((e) => live && setEst(perShot > 1 ? { ...e, usd: e.usd == null ? null : e.usd * perShot, usd_known: e.usd_known * perShot,
        kie_credits_est: e.kie_credits_est == null ? undefined : e.kie_credits_est * perShot } : e)).catch(() => {}), 250);
    return () => { live = false; clearTimeout(t); };
  }, [dir, r?.provider, r?.model, kind, target.join(","), perShot]);   // eslint-disable-line react-hooks/exhaustive-deps

  /** One keyframe again: priced on its own and confirmed like any other batch. */
  const askOne = async (id: string) => {
    const rr = route?.image;
    const e = rr?.provider ? await api.renderEstimate(dir, [id], rr.provider, rr.model ?? null, "image").catch(() => null) : null;
    return ask(tr("Make a new keyframe for {id} on {n}.\n\nCost: {n2}. Start?{remake}", { id: id, n: rr?.label ?? rr?.model, n2: money(e, rr?.provider), remake: remake }));
  };
  /** Several stills again, to fix what the look check found: priced as one batch and confirmed like any other. */
  const rerollMany = async (shotIds: string[], note: string) => {
    const rr = route?.image;
    const list = shotIds.filter((id) => !(lockedNow[id] ?? shots.find((s) => s.id === id)?.locked));
    if (!rr?.provider || !list.length) return;
    const e = await api.renderEstimate(dir, list, rr.provider, rr.model ?? null, "image").catch(() => null);
    if (await ask(tr("Make {n} new still{n2} on {n3}, asking for: {note}.\n\nCost: {n4}. Nothing already approved is replaced. Start?{remake}", { n: list.length, n2: list.length === 1 ? "" : "s", n3: rr.label ?? rr.model, note: note, n4: money(e, rr.provider), remake: remake }))) void queue(list, "image", 1, [note]);
  };
  const remake = route?.image.provider === "comfyui" ? "" : `

${REMAKE_NOTE}`;
  const queue = async (shotIds: string[], k: "image" | "video", n: number, fix: string[] = []) => {
    const rr = route?.[k];
    if (!rr?.provider) { setErr(rr?.reason ?? tr("No renderer is set up for this. Settings → Keys, or ComfyUI.")); return false; }
    setBusy(k); setErr("");
    try {
      const jobs = await api.queueRender(dir, shotIds, rr.provider, rr.model ?? null, n > 1 ? { _variants: n } : {}, fix, k);
      await api.ensureRenderer(dir);
      onQueued(jobs);
      if (!jobs.length) setErr(tr("Nothing was queued: those shots are locked, undescribed, or already rendering."));
      await refresh();
      return jobs.length > 0;
    } catch (e) { setErr(errorText(e)); return false; } finally { setBusy(""); }
  };
  const act = async (f: () => Promise<unknown>) => { setErr(""); try { await f(); await refresh(); } catch (e) { setErr(errorText(e)); } };

  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const groups = useMemo(() => sectionGroups(sections, shots), [sections, shots]);
  const pickSection = (sec: { start: number; end: number }) => setSel((s) => {
    const inside = shots.filter((x) => editable(x) && x.start < sec.end - 0.01 && x.end > sec.start + 0.01).map((x) => x.id);
    const all = inside.every((id) => s.has(id));
    const n = new Set(s); inside.forEach((id) => (all ? n.delete(id) : n.add(id))); return n;
  });
  const needKf = ids.filter((id) => !opts[id]?.chosen);
  const chosenN = ids.filter((id) => opts[id]?.chosen).length;

  return (
    <Sheet onDismiss={onClose} label={tr("Select and review")} className="sr-sheet">
        <div className="vs-head">
          <h2>{tr("Select & review")}</h2>
          <ol className="sr-steps" aria-label={tr("Steps")}>
            {(["select", "review", "video"] as Step[]).map((s, i) => (
              <li key={s}><button className={step === s ? "on" : ""} disabled={s !== "select" && !ids.length} onClick={() => setStep(s)}>
                <span className="num">{i + 1}</span> {s === "select" ? tr("Select shots") : s === "review" ? tr("Keyframes") : tr("Video")}</button></li>))}
          </ol>
          <div style={{ flex: 1 }} />
          <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><I.Close size={18} /></button>
        </div>

        {step === "select" && <>
          <p className="sub">{tr("Pick only the shots you want to work on. Stills come first and cost a few cents; video is only made for the keyframes you approve.")}</p>
          {groups.length > 0 && <div className="sr-sections">
            {groups.map((s, i) => <button key={i} className="chip" onClick={() => pickSection(s)}>{s.label}</button>)}
            <button className="btn small primary" title={tr("Select every shot and go straight to making their keyframes")} onClick={() => { setSel(new Set(shots.filter(editable).map((s) => s.id))); setStep("review"); }}>{tr("Generate all keyframes")}</button>
            <button className="link" onClick={() => setSel(new Set(shots.filter(editable).map((s) => s.id)))}>{tr("All")}</button>
            <button className="link" onClick={() => setSel(new Set())}>{tr("None")}</button>
          </div>}
          <div className="sr-grid">
            {shots.map((s) => (
              <button key={s.id} className={`sr-cell ${sel.has(s.id) ? "on" : ""}`} disabled={s.locked} aria-pressed={sel.has(s.id)}
                      title={s.locked ? tr("Locked") : s.beat} onClick={() => toggle(s.id)}>
                <span className="sr-img" style={{ backgroundImage: s.keyframe ? `url("${media(dir, s.keyframe)}")` : undefined }} />
                <span className="sr-meta"><b className="num">{s.id}</b><span className="dim num">{fmtTime(s.start)}</span>
                  {sel.has(s.id) && <I.Check size={12} />}</span>
              </button>))}
          </div>
          <div className="sheet-actions">
            <span className="dim">{tr("{n} selected", { n: ids.length })}</span>
            <button className="btn primary" disabled={!ids.length} onClick={() => setStep("review")}>{tr("Next: keyframes")}</button>
          </div>
        </>}

        {step === "review" && <>
          <p className="sub">{tr("Click the still you want for each shot; it becomes the first frame of its video. Re-roll one shot with a note, or reject a still. Every still is kept.")}</p>
          {(() => {
            const lockedSet = new Set(shots.filter((s) => lockedNow[s.id] ?? s.locked).map((s) => s.id));
            const sum = kfSummary(ids, opts, lockedSet);
            const redo = kfToMake(ids, opts, lockedSet);
            const failed = kfToMake(ids, opts, lockedSet, true);
            return (<div className="kb-bar">
              <div className="kb-prog" role="progressbar" aria-valuemin={0} aria-valuemax={sum.total} aria-valuenow={sum.done} aria-label={tr("Keyframes approved")}><i style={{ width: `${sum.total ? Math.round((sum.done / sum.total) * 100) : 0}%` }} /></div>
              <span className="kb-line" role="status">{kfLine(sum)}</span>
              <div style={{ flex: 1 }} />
              {sum.choose > 0 && <button className="btn small" disabled={!!busy} title={tr("Approve the newest keyframe of every shot that has none chosen yet. Approved ones are never replaced.")}
                onClick={() => act(() => api.library(dir, "approve_keyframes", { shots: ids }))}>{tr("Approve all {choose} ready", { choose: sum.choose })}</button>}
              {failed.length > 0 && <button className="btn small" disabled={!!busy} onClick={async () => await ask(tr("Try {n} failed keyframe{n2} again on {n3}.\n\nCost: {n4}. Start?{remake}", { n: failed.length, n2: failed.length === 1 ? "" : "s", n3: r?.label ?? r?.model, n4: money(est, r?.provider), remake: remake })) && queue(failed, "image", 1)}>{tr("Retry {n} failed", { n: failed.length })}</button>}
              {redo.length > 0 && <button className="btn small primary" disabled={!!busy || !r?.provider} onClick={async () => await ask(tr("Make {n} stills ({variants} per shot) for the {n2} shots that have none, on {n3}.\n\nCost: {n4}. Nothing already approved is touched. Start?{remake}", { n: redo.length * variants, variants: variants, n2: redo.length, n3: r?.label ?? r?.model, n4: money(est, r?.provider), remake: remake })) && queue(redo, "image", variants)}>{tr("Make the {n} missing", { n: redo.length })}</button>}
              <div className="kb-view" role="group" aria-label={tr("View")}>
                <button className={view === "sheet" ? "on" : ""} aria-pressed={view === "sheet"} onClick={() => setView("sheet")}>{tr("Contact sheet")}</button>
                <button className={view === "list" ? "on" : ""} aria-pressed={view === "list"} onClick={() => setView("list")}>{tr("One by one")}</button>
              </div>
            </div>);
          })()}
          <LookCheck dir={dir} shots={ids} busy={!!busy} onReroll={(sh, note) => void rerollMany(sh, note)} onColourMatch={() => setColourOpen(true)}
            signature={ids.map((id) => { const o = opts[id]; const img = o?.chosen ?? o?.options.find((p) => !p.rejected)?.image; return img ? `${id}=${img}` : ""; }).filter(Boolean).join("|")} />
          {colourOpen && <ColourMatchSheet dir={dir} onClose={() => setColourOpen(false)} />}
          {view === "sheet" && <KeyframeBoard dir={dir} shots={shots.filter((s) => sel.has(s.id)).map((s) => ({ ...s, locked: lockedNow[s.id] ?? s.locked }))} opts={opts} thumbs={thumbs} look={look} modes={modes}
            onChoose={(shot, job) => act(() => api.library(dir, "choose_keyframe", { shot, job }))}
            onLock={(shot, on) => act(async () => { await api.library(dir, "lock", { shot, on }); setLockedNow((l) => ({ ...l, [shot]: on })); })}
            onRemake={async (shot) => { if (await askOne(shot)) void queue([shot], "image", 1); }} onOpen={setBig} />}
          {big && <div className="overlay kb-big" onClick={() => setBig(null)}><img src={media(dir, big)} alt={tr("The keyframe, larger")} /></div>}
          <div className="sr-rows" hidden={view === "sheet"}>
            {ids.map((id) => {
              const o = opts[id];
              return (
                <div key={id} className="sr-row">
                  <div className="sr-row-head"><b className="num">{id}</b>
                    {o?.chosen ? <span className="chip ready"><I.Check size={10} />{" "}{tr("keyframe chosen")}</span> : <span className="chip planned">{tr("choose one")}</span>}
                    {o?.active ? <span className="chip gen"><span className="spin sm" /> {o.active}{" "}{tr("rendering")}</span> : null}
                    {o?.failed ? <span className="dim">{tr("{failed} failed", { failed: o.failed })}</span> : null}
                    <div style={{ flex: 1 }} />
                    <input className="sr-note" placeholder={tr("Note for a re-roll, e.g. closer, warmer light")} value={note[id] ?? ""}
                           onChange={(e) => setNote((n) => ({ ...n, [id]: e.target.value }))} aria-label={tr("Note for {id}", { id: id })} />
                    <button className="btn ghost sm" disabled={!!busy} onClick={async () => await askOne(id) && queue([id], "image", 1, note[id]?.trim() ? [note[id].trim()] : [])}>{tr("Re-roll")}</button>
                  </div>
                  <details className="sr-endframe">
                    <summary>{tr("Start & end frames")}</summary>
                    <FramesPanel dir={dir} shot={id} compact onQueued={onQueued} />
                  </details>
                  <div className="sr-options">
                    {(o?.options ?? []).map((p) => (
                      <div key={p.job} className={`sr-opt ${o.chosen === p.image ? "on" : ""} ${p.rejected ? "off" : ""}`}>
                        <button className="sr-opt-img" style={{ backgroundImage: thumbs[p.image] ? `url("${media(dir, thumbs[p.image]!)}")` : undefined }}
                                onClick={() => act(() => api.library(dir, "choose_keyframe", { shot: id, job: p.job }))}
                                aria-label={tr("Use this still for {id}", { id: id })} title={p.model} />
                        <button className="sr-x" title={p.rejected ? tr("Restore") : tr("Reject")} aria-label={p.rejected ? tr("Restore") : tr("Reject")}
                                onClick={() => act(() => api.library(dir, "reject_keyframe", { job: p.job, on: !p.rejected }))}>{p.rejected ? "↺" : "×"}</button>
                        {o.chosen === p.image && <span className="sr-badge"><I.Check size={11} /></span>}
                      </div>))}
                    {!o?.options.length && !o?.active && <span className="dim">{tr("No stills yet.")}</span>}
                  </div>
                </div>);
            })}
          </div>
          <div className="sheet-actions sr-foot">
            {ids.length > 1 && <button className="btn ghost sm" disabled={!!busy} title={tr("Each selected shot ends exactly on the next shot's start frame: they play as one continuous move")}
              onClick={async () => { setErr(""); try { const r = await api.frames<{ chained: string[]; skipped: { shot: string; reason: string }[] }>(dir, "chain", { shots: ids });
                setErr(r.skipped.length ? tr("Flowing {n} shots together. Not changed: {n2}", { n: r.chained.length, n2: r.skipped.map((s) => `${s.shot} (${s.reason})`).join("; ") }) : ""); await refresh(); }
                catch (e) { setErr(errorText(e)); } }}>{tr("Flow selected shots together")}</button>}
            <label className="dim">{tr("Options per shot")}{" "}<select value={variants} onChange={(e) => setVariants(Number(e.target.value))}>
              {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            <span className="dim">{r?.label ?? r?.model ?? "…"} · {money(est, r?.provider)}</span>
            <div style={{ flex: 1 }} />
            <button className="btn" disabled={!!busy || !needKf.length || !r?.provider}
                    onClick={async () => await ask(tr("Make {n} stills ({variants} per shot) on {n2}.\n\nCost: {n3}. Start?{remake}", { n: needKf.length * variants, variants: variants, n2: r?.label ?? r?.model, n3: money(est, r?.provider), remake: remake })) && queue(needKf, "image", variants)}>
              {busy === "image" ? tr("Queuing…") : tr("Make stills for {n} shot{n2}", { n: needKf.length, n2: needKf.length === 1 ? "" : "s" })}</button>
            <button className="btn primary" disabled={!chosenN} onClick={() => setStep("video")}>{tr("Next: video ({chosenN})", { chosenN: chosenN })}</button>
          </div>
        </>}

        {step === "video" && <>
          <p className="sub">{tr("Video is made only for the")}{" "}{chosenN}{" "}{tr("shot")}{chosenN === 1 ? "" : pluralS}{" "}{tr("with a chosen keyframe. Takes you already have are kept; compare them in each shot's viewer and choose the one that goes in the video.")}</p>
          <div className="sr-grid">
            {ids.filter((id) => opts[id]?.chosen).map((id) => (
              <div key={id} className="sr-cell on static">
                <span className="sr-img" style={{ backgroundImage: `url("${media(dir, opts[id].chosen!)}")` }} />
                <span className="sr-meta"><b className="num">{id}</b></span>
              </div>))}
          </div>
          {ids.length > chosenN && <p className="dim">{ids.length - chosenN}{" "}{tr("selected shot(s) have no keyframe yet and are left out.")}</p>}
          <div className="sheet-actions">
            <span className="dim">{r?.label ?? r?.model ?? "…"} · {money(est, r?.provider)}</span>
            <div style={{ flex: 1 }} />
            <button className="btn ghost" onClick={() => setStep("review")}>{tr("Back")}</button>
            {chosenN > 1 && !!route?.video.provider && <button className="btn" disabled={!!busy} title={tr("Render one shot, look at it, then decide about the rest")} onClick={() => setTesting(true)}>{tr("Test one shot first")}</button>}
            <button className="btn primary" disabled={!!busy || !chosenN || !r?.provider}
                    onClick={async () => await ask(tr("Render {chosenN} video{n} on {n2}.{n3}\n\nCost: {n4}{n5}. Start?", { chosenN, n: chosenN === 1 ? "" : "s", n2: r?.label ?? r?.model, n3: endNote(est), n4: money(est, r?.provider), n5: r?.provider === "comfyui" ? tr(" (runs on your computer)") : "" }))
                      && queue(target, "video", 1).then((ok) => ok && onClose())}>
              {busy === "video" ? tr("Queuing…") : tr("Render {chosenN} video{n}", { chosenN: chosenN, n: chosenN === 1 ? "" : "s" })}</button>
          </div>
        </>}
        {testing && route?.video.provider && <TestShotSheet dir={dir} shots={shots} candidates={target} provider={route.video.provider} label={route.video.label ?? route.video.model ?? ""} modelId={route.video.model ?? ""}
          suggested={pickTestShot(shots.filter((s) => target.includes(s.id)).map((s) => ({ id: s.id, start: s.start, end: s.end, framing: s.framing, performers: s.performers })),
            Object.fromEntries(target.map((id) => [id, opts[id]?.chosen ?? ""])), new Set(), [])}
          onCancel={() => setTesting(false)} onQueued={(js, id) => { onQueued(js); onTested?.(id); setTesting(false); onClose(); }} />}
        {!route?.[kind]?.provider && route && <p className="error-text">{route[kind].reason ?? tr("No renderer is set up.")}</p>}
        {err && <div className="error-text" role="alert">{err}</div>}
      </Sheet>
  );
}
