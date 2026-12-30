import { t as tr, pluralS } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { api, errorText, fmtTime, type ScriptPlan, type ShowItem, type ShowStatus } from "./api";
import { LibrarySheet } from "./Board";
import { DialogueEditor, VoicesSheet } from "./Dialogue";
import { AmbienceSheet, BudgetSheet, CardSheet, useShowOvernight } from "./ShowExtras";
import { SongMaker } from "./SongMaker";
import * as I from "./icons";
import { ask } from "./ask";

const AUDIO = ["mp3", "wav", "m4a", "flac", "aac", "ogg"];
const IMAGE = ["png", "jpg", "jpeg", "webp"];
const TRANSITION: Record<ShowItem["transition"], string> = { cut: "Cut", black: tr("Through black"), flow: tr("Flow into next") };
const mins = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** A show: acts of numbers (songs) and spoken scenes, one cast and one world, exported as one film. */
export function ShowView({ dir, onOpenItem, onHome }: { dir: string; onOpenItem: (path: string) => void; onHome: () => void }) {
  const [st, setSt] = useState<ShowStatus | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [adding, setAdding] = useState<null | { kind: "number" | "scene"; song?: string; title: string; setting?: string; act: number }>(null);
  const [castOpen, setCastOpen] = useState(false);
  const [voicesOpen, setVoicesOpen] = useState(false);
  const [dialogue, setDialogue] = useState<ShowItem | null>(null);
  const [progress, setProgress] = useState("");
  const [script, setScript] = useState<null | { file: string; songs?: string; one?: boolean; plan?: ScriptPlan; err?: string }>(null);
  const [costumeAct, setCostumeAct] = useState<number | null>(null);
  const [card, setCard] = useState<null | { act: number; item?: ShowItem }>(null);
  const [ambience, setAmbience] = useState<ShowItem | null>(null);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [subs, setSubs] = useState(true);
  const [making, setMaking] = useState<number | null>(null);

  const load = useCallback(async () => { setSt(await api.show("status", dir)); }, [dir]);
  useEffect(() => { load().catch((e) => setErr(errorText(e))); }, [load]);
  useEffect(() => {
    const un = api.onEngine((e) => { if ((e.task === "show" || e.task === "voices") && e.stage) setProgress(String(e.stage)); });
    return () => { un.then((f) => f()); };
  }, []);

  const act = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label); setErr(""); setNote("");
    try { await fn(); await load(); } catch (e) { setErr(errorText(e)); } finally { setBusy(""); setProgress(""); }
  };
  const chooseSong = async (actIndex: number) => {
    const f = await open({ filters: [{ name: "Song", extensions: AUDIO }] });
    if (typeof f === "string") setAdding({ kind: "number", song: f, title: f.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, ""), act: actIndex });
  };
  const addExisting = async (actIndex: number) => {
    const f = await open({ filters: [{ name: "PULSEFRAME Project", extensions: ["pulseframe"] }] });
    if (typeof f === "string") await act("existing", () => api.show("add_existing", dir, { project: f.replace(/[\\/][^\\/]+\.pulseframe$/i, ""), act: actIndex }));
  };
  const previewScript = async (file: string, songs?: string, one?: boolean) => {
    setScript({ file, songs, one });
    try { setScript({ file, songs, one, plan: await api.show<ScriptPlan>("preview_script", dir, { file, songs_dir: songs, one_song: !!one }) }); }
    catch (e) { setScript({ file, songs, one, err: errorText(e) }); }
  };
  const chooseScript = async () => {
    const f = await open({ filters: [{ name: "Script", extensions: ["txt", "md", "fountain", "pdf"] }] });
    if (typeof f === "string") await previewScript(f);
  };
  const chooseSongsFolder = async () => {
    const f = await open({ directory: true });
    if (script && typeof f === "string") await previewScript(script.file, f, script.one);
  };
  const importScript = () => {
    const x = script;
    setScript(null);
    if (!x) return;
    act("script", async () => {
      const r = await api.show<ShowStatus & { imported: { numbers: number; scenes: number; characters_added: number; songs_missing: number } }>(
        "import_script", dir, { file: x.file, songs_dir: x.songs, one_song: !!x.one });
      const n = r.imported;
      setNote(tr("Imported {numbers} number{n} and {scenes} scene{n2}", { numbers: n.numbers, n: n.numbers === 1 ? "" : "s", scenes: n.scenes, n2: n.scenes === 1 ? "" : "s" })
        + (n.characters_added ? tr(", {characters_added} new character{n} (cast their voices and images)", { characters_added: n.characters_added, n: n.characters_added === 1 ? "" : "s" }) : "")
        + (n.songs_missing ? tr(". {songs_missing} number{n} waiting for a song.", { songs_missing: n.songs_missing, n: n.songs_missing === 1 ? " is" : "s are" }) : "."));
    });
  };
  const attachSong = async (it: ShowItem) => {
    const f = await open({ filters: [{ name: "Song", extensions: AUDIO }] });
    if (typeof f === "string") await act("attach", () => api.show("attach_song", dir, { item: it.id, song: f }));
  };
  const exportShow = (actIndex?: number) => act("export", async () => {
    const r = await api.show<{ path: string; items: number; duration: number; subtitles?: string | null; chapters?: string | null; cues?: number; embedded?: boolean; embed_error?: string }>(
      "export", dir, { ...(actIndex === undefined ? {} : { act: actIndex }), subtitles: subs, chapters: subs });
    setNote(tr("Exported {items} items ({n}).", { items: r.items, n: mins(r.duration) }) + (r.subtitles || r.chapters
      ? tr(" Also wrote {n}{n2}.", { n: [r.subtitles && tr("subtitles ({cues} lines)", { cues: r.cues }), r.chapters && tr("chapters")].filter(Boolean).join(tr(" and ")), n2: r.embedded ? tr(", built into the film") : r.embed_error ? tr(" (could not build them into the film: {embed_error})", { embed_error: r.embed_error }) : "" }) : ""));
    await revealItemInDir(r.path).catch(() => {});
  });
  const overnight = useShowOvernight(dir, st ? st.acts.flatMap((a) => a.items) : [], load, () => exportShow(), setNote);

  if (!st) return <div className="show-page"><p className="dim">{err || tr("Opening the show…")}</p></div>;
  const all = st.acts.flatMap((a) => a.items);
  const noVoice = Array.from(new Set(st.characters)).filter((c) => !st.voices[c]);

  return (
    <div className="show-page">
      <header className="show-head">
        <button className="icon-btn" onClick={onHome} title={tr("Home")} aria-label={tr("Home")}><I.Home /></button>
        <div className="show-title">
          <input className="show-name" defaultValue={st.title} aria-label={tr("Show title")}
                 onBlur={(e) => e.target.value.trim() && e.target.value !== st.title && act("rename", () => api.show("rename", dir, { title: e.target.value }))} />
          <span className="dim num">{all.length}{" "}{tr("item")}{all.length === 1 ? "" : pluralS} · {mins(st.duration)}</span>
        </div>
        <div className="show-actions">
          <button className="btn ghost" disabled={!!busy} onClick={chooseScript} title={tr("Build acts, numbers and scenes from a script")}>{tr("Import script…")}</button>
          <button className="btn ghost" onClick={() => setCastOpen(true)} title={tr("Characters, places and props shared by every number and scene")}>{tr("Cast & Bible")}</button>
          <button className="btn ghost" onClick={() => setVoicesOpen(true)}>{tr("Voices")}{noVoice.length ? tr(" ({n} to cast)", { n: noVoice.length }) : ""}</button>
          <button className={`btn ghost${st.budget.over ? " over" : st.budget.near ? " near" : ""}`} onClick={() => setBudgetOpen(true)}
                  title={tr("Spending so far across the whole show, and the cap")}>{st.budget.cap_usd ? tr("${n} of ${n2}", { n: st.budget.spent_usd.toFixed(0), n2: st.budget.cap_usd.toFixed(0) }) : tr("${n} spent", { n: st.budget.spent_usd.toFixed(2) })}</button>
          {overnight.night
            ? <button className="btn ghost" onClick={overnight.halt} title={overnight.night.msg}>{tr("Stop overnight · {msg}", { msg: overnight.night.msg })}</button>
            : <button className="btn ghost" disabled={!!busy || !all.length} onClick={overnight.start} title={tr("Render every directed number and scene on your ComfyUI, one after another, then export the show")}>{tr("Render overnight")}</button>}
          <label className="dim" style={{ display: "flex", gap: 6, alignItems: "center" }} title={tr("Write subtitles (spoken lines and lyrics) and chapters next to the film and build them into it")}>
            <input type="checkbox" checked={subs} onChange={(e) => setSubs(e.target.checked)} />{" "}{tr("Subtitles & chapters")}</label>
          <button className="btn primary" disabled={!!busy || !!overnight.night || !all.length} onClick={() => exportShow()}>{busy === "export" ? tr("Exporting…") : tr("Export the show")}</button>
        </div>
      </header>
      {(progress || note || err) && <p className={err ? "error-text" : "dim"} role={err ? "alert" : "status"}>{err || progress || note}</p>}

      {st.acts.map((a) => (
        <section key={a.index} className="show-act">
          <div className="show-act-head">
            <input className="show-act-name" defaultValue={a.name} aria-label={tr("Name of {name}", { name: a.name })}
                   onBlur={(e) => e.target.value.trim() && e.target.value !== a.name && act("rename", () => api.show("rename", dir, { title: e.target.value, act: a.index }))} />
            <span className="dim num">{mins(a.items.reduce((t, i) => t + i.duration, 0))}</span>
            <div style={{ flex: 1 }} />
            {st.characters.length > 0 && <button className="link" disabled={!!busy} onClick={() => setCostumeAct(a.index)}
                    title={tr("Change what a character wears in this act")}>{tr("Costumes")}{Object.keys(a.costumes).length ? ` (${Object.keys(a.costumes).length})` : ""}</button>}
            {a.items.length > 0 && <button className="link" disabled={!!busy} onClick={() => exportShow(a.index)}>{tr("Export this act")}</button>}
            {a.items.length === 0 && st.acts.length > 1 && <button className="link" disabled={!!busy} onClick={() => act("act", () => api.show("remove_act", dir, { act: a.index }))}>{tr("Remove this empty act")}</button>}
          </div>
          <ol className="show-items">
            {a.items.map((it) => {
              const k = all.findIndex((x) => x.id === it.id);
              const needsDialogue = it.kind === "scene" && (!it.has_audio || it.lines === 0);
              return (
                <li key={it.id} className={`show-item ${it.kind}`}>
                  <div className="si-kind" aria-hidden>{it.kind === "number" ? "♪" : it.kind === "scene" ? "”" : "▭"}</div>
                  <div className="si-main">
                    <b>{it.title}</b>
                    <span className="dim num">
                      {it.kind === "number" ? tr("Number") : it.kind === "scene" ? tr("Spoken scene · {lines} line{n}", { lines: it.lines, n: it.lines === 1 ? "" : "s" }) : tr("Intermission{n}", { n: it.subtitle ? ` · ${it.subtitle}` : "" })}
                      {it.ambience ? tr(" · with sound under it") : ""}
                      {it.duration ? ` · ${it.kind === "intermission" ? `${Math.round(it.duration)} s` : fmtTime(it.duration)}` : ""}
                      {it.kind === "intermission" ? "" : it.shots ? tr(" · {rendered}/{shots} shots rendered", { rendered: it.rendered, shots: it.shots }) : it.analysed ? tr(" · not directed yet") : needsDialogue ? "" : tr(" · not analysed yet")}
                      {it.cost.usd || it.cost.kie_credits ? tr(" · spent {n}{n2}{n3}", { n: it.cost.usd ? `$${it.cost.usd.toFixed(2)}` : "", n2: it.cost.usd && it.cost.kie_credits ? " + " : "", n3: it.cost.kie_credits ? tr("{n} credits", { n: it.cost.kie_credits }) : "" }) : ""}
                    </span>
                    {it.problems.length > 0 && <ul className="si-problems">{it.problems.map((x) => <li key={x}>{x}</li>)}</ul>}
                    <div className="si-progress" aria-hidden><i style={{ width: `${it.shots ? (100 * it.rendered) / it.shots : 0}%` }} /></div>
                  </div>
                  <div className="si-actions">
                    {it.kind === "scene" && <button className="btn sm" onClick={() => setDialogue(it)}>{tr("Dialogue")}</button>}
                    {it.kind === "intermission" && <button className="btn sm" onClick={() => setCard({ act: a.index, item: it })}>{tr("Card")}</button>}
                    {it.kind !== "number" && <button className="btn sm" onClick={() => setAmbience(it)} title={tr("Ambience or music that plays under this item")}>{tr("Sound")}</button>}
                    {it.song_pending && <button className="btn sm" disabled={!!busy} onClick={() => attachSong(it)}>{tr("Attach song…")}</button>}
                    {it.kind !== "intermission" && <button className="btn sm primary" disabled={needsDialogue || it.song_pending} title={needsDialogue ? tr("Write and voice the dialogue first") : it.song_pending ? tr("Attach its song first") : undefined}
                            onClick={() => onOpenItem(it.path)}>{tr("Open")}</button>}
                    <button className="icon-btn" disabled={!!busy || k === 0} aria-label={tr("Move {title} earlier", { title: it.title })} onClick={() => act("move", () => api.show("move", dir, { item: it.id, delta: -1 }))}>↑</button>
                    <button className="icon-btn" disabled={!!busy || k === all.length - 1} aria-label={tr("Move {title} later", { title: it.title })} onClick={() => act("move", () => api.show("move", dir, { item: it.id, delta: 1 }))}>↓</button>
                    {st.acts.length > 1 && <select value={a.index} aria-label={tr("Act for {title}", { title: it.title })} onChange={(e) => act("act", () => api.show("set_act", dir, { item: it.id, act: Number(e.target.value) }))}>
                      {st.acts.map((x) => <option key={x.index} value={x.index}>{x.name}</option>)}</select>}
                    <button className="icon-btn" aria-label={tr("Remove {title}", { title: it.title })} title={tr("Remove from the show (its folder is kept)")}
                            onClick={async () => await ask(tr("Remove \"{title}\" from the show? Its folder is kept in the show's \"removed\" folder.", { title: it.title })) && act("remove", () => api.show("remove", dir, { item: it.id }))}>
                      <I.Close size={14} /></button>
                  </div>
                  {k < all.length - 1 && <label className="si-transition">
                    <span className="dim">{tr("then")}</span>
                    <select value={it.transition} disabled={!!busy} onChange={(e) => act("transition", () => api.show("transition", dir, { item: it.id, kind: e.target.value }))}>
                      {Object.entries(TRANSITION).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </label>}
                </li>
              );
            })}
          </ol>
          <div className="show-add">
            <button className="btn ghost sm" disabled={!!busy} onClick={() => chooseSong(a.index)}>{tr("+ Song")}</button>
            <button className="btn ghost sm" disabled={!!busy} onClick={() => setMaking(a.index)} title={tr("Compose a song with ElevenLabs Music (optional)")}>{tr("+ Make a song…")}</button>
            <button className="btn ghost sm" disabled={!!busy} onClick={() => setAdding({ kind: "scene", title: "", setting: "", act: a.index })}>{tr("+ Spoken scene")}</button>
            <button className="btn ghost sm" disabled={!!busy} onClick={() => addExisting(a.index)}>{tr("+ Existing project…")}</button>
            <button className="btn ghost sm" disabled={!!busy} onClick={() => setCard({ act: a.index })}>{tr("+ Intermission")}</button>
          </div>
        </section>
      ))}
      <button className="btn ghost" disabled={!!busy} onClick={() => act("act", () => api.show("add_act", dir, {}))}>{tr("+ Add an act")}</button>

      {making !== null && <SongMaker onClose={() => setMaking(null)}
        onUse={(s) => { const a = making; setMaking(null);
          act("add", () => api.show("add_number", dir, { song: s.path, title: s.title, lyrics: s.lyrics || undefined, act: a })); }} />}
      {adding && <Sheet onDismiss={() => setAdding(null)} label={tr("Add to the show")} onSubmit={(e) => { e.preventDefault(); const x = adding; setAdding(null);
                act("add", () => x.kind === "number" ? api.show("add_number", dir, { song: x.song, title: x.title.trim() || "Untitled", act: x.act })
                  : api.show("add_scene", dir, { title: x.title.trim() || "Scene", setting: x.setting, act: x.act })); }} style={{ width: "min(520px, calc(100vw - 48px))" }}>
          <h2>{adding.kind === "number" ? tr("Add a song") : tr("Add a spoken scene")}</h2>
          {adding.song && <p className="dim">{adding.song.split(/[\\/]/).pop()}</p>}
          <label className="field"><span>{tr("Title")}</span><input className="text-input" autoFocus value={adding.title} onChange={(e) => setAdding({ ...adding, title: e.target.value })} /></label>
          {adding.kind === "scene" && <label className="field"><span>{tr("Where and when (optional)")}</span>
            <textarea className="text-input" rows={2} value={adding.setting} placeholder={tr("e.g. A rooftop at dusk, after the market closes")}
                      onChange={(e) => setAdding({ ...adding, setting: e.target.value })} /></label>}
          <div className="sheet-actions"><button type="button" className="btn ghost" onClick={() => setAdding(null)}>{tr("Cancel")}</button>
            <button className="btn primary" type="submit">{tr("Add")}</button></div>
        </Sheet>}
      {script && <Sheet onDismiss={() => setScript(null)} label={tr("Import a script")} style={{ width: "min(620px, calc(100vw - 48px))", maxHeight: "80vh", overflow: "auto" }}>
          <h2>{tr("Import a script")}</h2>
          <p className="dim">{script.file.split(/[\\/]/).pop()}</p>
          {script.err && <p className="error-text" role="alert">{script.err}</p>}
          {!script.plan && !script.err && <p className="dim">{tr("Reading the script…")}</p>}
          {script.plan && <>
            <p><b>{script.plan.totals.acts}</b>{" "}{tr("act")}{script.plan.totals.acts === 1 ? "" : pluralS}, <b>{script.plan.totals.numbers}</b>{" "}{tr("number")}{script.plan.totals.numbers === 1 ? "" : pluralS},
              {" "}<b>{script.plan.totals.scenes}</b>{" "}{tr("spoken scene")}{script.plan.totals.scenes === 1 ? "" : pluralS}, <b>{script.plan.totals.lines}</b>{" "}{tr("line")}{script.plan.totals.lines === 1 ? "" : pluralS}{" "}{tr("of dialogue.")}
              {script.plan.characters.length > 0 && <>{" "}{tr("Characters:")}{" "}{script.plan.characters.join(", ")}.</>}</p>
            {script.plan.acts.map((a, i) => <div key={i}><b>{a.name}</b>
              <ul className="script-items">{a.items.map((it, k) => <li key={k}>{it.kind === "number" ? "♪" : "”"} {it.title}
                {it.kind === "number" && <span className="dim"> {it.song ? tr("· song: {n}", { n: it.song.split(/[\\/]/).pop() }) : tr("· needs a song")}</span>}</li>)}</ul></div>)}
            {script.plan.warnings.map((w) => <p key={w} className="si-problems"><span>{w}</span></p>)}
            {script.plan.format === "screenplay" && <label className="dim" style={{ display: "flex", gap: 6, alignItems: "center", margin: "6px 0" }}
                   title={tr("Put all the music into one number, for a single recorded song that holds every verse and chorus")}>
              <input type="checkbox" checked={!!script.one} onChange={(e) => previewScript(script.file, script.songs, e.target.checked)} />{" "}{tr("My music is one recorded song")}</label>}
            <p className="dim">{tr("Songs are not in a script. Pick a folder of recorded songs to match them by name, or attach each song afterwards. Nothing already in the show is changed.")}</p>
          </>}
          <div className="sheet-actions">
            <button className="btn ghost" onClick={() => setScript(null)}>{tr("Cancel")}</button>
            <button className="btn ghost" onClick={chooseSongsFolder} disabled={!script.plan}>{script.songs ? tr("Change songs folder…") : tr("Match songs from a folder…")}</button>
            <button className="btn primary" disabled={!script.plan} onClick={importScript}>{tr("Import")}</button>
          </div>
        </Sheet>}
      {costumeAct !== null && st.acts[costumeAct] && <CostumeSheet dir={dir} act={st.acts[costumeAct]} characters={Array.from(new Set(st.characters))}
                                                                 onClose={() => { setCostumeAct(null); load(); }} />}
      {card && <CardSheet dir={dir} act={card.act} item={card.item} onClose={(changed) => { setCard(null); if (changed) load(); }} />}
      {ambience && <AmbienceSheet dir={dir} item={ambience} onClose={() => { setAmbience(null); load(); }} />}
      {budgetOpen && <BudgetSheet dir={dir} budget={st.budget} onClose={() => { setBudgetOpen(false); load(); }} />}
      {castOpen && <LibrarySheet dir={st.cast_dir} scenes={[]} onClose={() => { setCastOpen(false); act("sync", () => api.show("sync", dir, {})); }} onChanged={() => {}} />}
      {voicesOpen && <VoicesSheet show={dir} characters={st.characters} onClose={() => { setVoicesOpen(false); load(); }} />}
      {dialogue && <DialogueEditor item={dialogue} characters={st.characters} voices={st.voices}
                                   onVoices={() => setVoicesOpen(true)} onClose={() => { setDialogue(null); load(); }}
                                   onOpen={(p) => { setDialogue(null); onOpenItem(p); }} />}
    </div>
  );
}

export { showDirOf } from "./paths";

/** What each character wears in one act: an image and a note that stand in for the cast image in every item of the act. */
function CostumeSheet({ dir, act, characters, onClose }: { dir: string; act: ShowStatus["acts"][number]; characters: string[]; onClose: () => void }) {
  const [costumes, setCostumes] = useState(act.costumes);
  const [notes, setNotes] = useState<Record<string, string>>(Object.fromEntries(Object.entries(act.costumes).map(([k, v]) => [k, v.note ?? ""])));
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const call = async (who: string, data: Record<string, unknown>) => {
    setBusy(who); setErr("");
    try { const r = await api.show("set_costume", dir, { act: act.index, character: who, ...data }); setCostumes(r.acts[act.index].costumes); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(""); }
  };
  const pick = async (who: string) => {
    const f = await open({ filters: [{ name: tr("Costume image"), extensions: IMAGE }] });
    if (typeof f === "string") await call(who, { image: f, note: notes[who] ?? "" });
  };
  return (
    <Sheet onDismiss={onClose} label={tr("Costumes")} style={{ width: "min(620px, calc(100vw - 48px))", maxHeight: "80vh", overflow: "auto" }}>
        <h2>{tr("Costumes: {name}", { name: act.name })}</h2>
        <p className="dim">{tr("A costume replaces the character's cast image, and adds your note, for every number and scene in this act. The cast itself is not changed.")}</p>
        {err && <p className="error-text" role="alert">{err}</p>}
        {characters.map((c) => (
          <div key={c} className="costume-row">
            <b>{c}</b>
            <input className="text-input" value={notes[c] ?? ""} placeholder={tr("e.g. a blue ball gown, hair up")} aria-label={tr("Costume note for {c}", { c: c })}
                   onChange={(e) => setNotes({ ...notes, [c]: e.target.value })} />
            <button className="btn sm" disabled={!!busy} onClick={() => pick(c)}>{costumes[c]?.file ? tr("Change image…") : tr("Choose image…")}</button>
            <button className="btn sm" disabled={!!busy || (!(notes[c] ?? "").trim() && !costumes[c]?.file)} onClick={() => call(c, { note: notes[c] ?? "" })}>{tr("Save note")}</button>
            {costumes[c] && <button className="btn sm ghost" disabled={!!busy} onClick={() => { setNotes({ ...notes, [c]: "" }); call(c, { clear: true }); }}>{tr("Remove")}</button>}
          </div>
        ))}
        <div className="sheet-actions"><button className="btn primary" onClick={onClose}>{tr("Done")}</button></div>
      </Sheet>
  );
}
