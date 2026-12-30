import { t as tr, pluralS } from "./i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import { Fold } from "./Fold";
import { api, errorText } from "./api";
import { ask } from "./ask";

export type Control = { label?: string; plain?: string; phrase?: string };
export type Preset = { id: string; name: string; inspiration: string; description: string; card: string | null; basePrompt: string; controls: Record<string, number>; custom: boolean; drops_colour: boolean };
export type Registry = { note: string; bands: Record<string, string>; controls: Record<string, Control>; advanced: Record<string, Control>; presets: Preset[] };
export type Level = { mode: "inherit" | "off" | "on"; preset?: string; strength?: number; overrides?: Record<string, number> };
export type State = {
  schema: number; mode: "off" | "on"; preset?: string; strength?: number; overrides?: Record<string, number>; colour_policy?: string;
  lock?: { locked: boolean }; scenes?: Record<string, Level>; shots?: Record<string, Level>; assets?: Record<string, Level>; custom?: { id: string; name: string }[];
};
export type Got = { state: State; resolved: { active: boolean; name?: string; strength?: number; source?: string; missing?: string } | null; warnings: string[]; locked: boolean; can_undo: boolean; can_redo: boolean };
type Preview = { active: boolean; before: string; after: string; added: string; avoid: string; skipped: { control: string; why: string }[]; left_out: string[]; preset: string | null; missing?: string | null };
type RerenderPlan = { model: string; variants: number; usd_est: number; words: string; avoid: string; skipped: { control: string; why: string }[]; conflicts: { why: string; options: string[] }[]; limits: string[] };

export const CONTROL_ORDER = ["globalIllumination", "subsurfaceScattering", "ambientOcclusion", "caustics", "specular", "detail", "volumetrics", "bloom"];
export const ADVANCED_ORDER = ["roughness", "sheen", "refraction", "hair", "skinTexture", "atmosphericDepth"];

/** Pure: a slider's value after strength, rounded once (the same arithmetic as the engine). */
export const scaledValue = (v: number, strength: number) => Math.floor((v * strength) / 100 + 0.5);

/** Pure: the band word for a scaled value, from the manifest's bands. */
export function bandWord(v: number, bands: Record<string, string>): string {
  if (v <= 0) return bands["0"] || "omit";
  for (const [rng, word] of Object.entries(bands)) {
    if (rng === "0") continue;
    const [lo, hi] = rng.split("-").map(Number);
    if (v >= lo && v <= hi) return word;
  }
  return "strong";
}

/** Pure: the value a slider shows: an explicit setting, else the look's own. */
export const shown = (key: string, p: Preset | undefined, over: Record<string, number> | undefined) => (over && key in over ? over[key] : p?.controls?.[key] ?? 0);

/** Pure: the next card for an arrow key in a row of `n` cards (wraps). */
export function nextCard(i: number, key: string, n: number, perRow = 4): number {
  if (key === "ArrowRight") return (i + 1) % n;
  if (key === "ArrowLeft") return (i - 1 + n) % n;
  if (key === "ArrowDown") return Math.min(n - 1, i + perRow);
  if (key === "ArrowUp") return Math.max(0, i - perRow);
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  return i;
}

const usd = (n: number) => (n < 0.1 ? n.toFixed(3) : n.toFixed(2));

/**
 * Rendering & Shading: how light and surfaces look in generated pictures, chosen on its own beside Art Style. Off by default; nothing is sent to a model when it is Off or when you only look at a card.
 * It describes a look in words. No renderer is used, and results vary by model.
 */
export function RenderingSheet({ dir, shots = [], onClose, onChanged }: { dir: string; shots?: { id: string; label?: string }[]; onClose: () => void; onChanged?: () => void }) {
  const [reg, setReg] = useState<Registry | null>(null);
  const [got, setGot] = useState<Got | null>(null);
  const [err, setErr] = useState("");
  const [big, setBig] = useState<Preset | null>(null);
  const [saveName, setSaveName] = useState("");
  const [sample, setSample] = useState("A woman in a silk dress holds a glass jar of water in a sunlit courtyard.");
  const [prev, setPrev] = useState<Preview | null>(null);
  const [exc, setExc] = useState<{ scope: string; key: string; mode: string; preset: string }>({ scope: "shot", key: "", mode: "off", preset: "" });
  const [rr, setRr] = useState<{ shot: string; preset: string; strength: number; variants: number; keep: boolean }>({ shot: shots[0]?.id ?? "", preset: "", strength: 80, variants: 1, keep: true });
  const [plan, setPlan] = useState<RerenderPlan | null>(null);
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);

  const run = useCallback(async (action: string, data: Record<string, unknown> = {}) => {
    setErr("");
    try { const r = await api.rendering<Got>(dir, action, data); setGot(r); onChanged?.(); return r; } catch (e) { setErr(errorText(e)); return null; }
  }, [dir, onChanged]);

  useEffect(() => {
    let live = true;
    api.rendering<Registry>(dir, "registry").then((r) => live && setReg(r)).catch((e) => live && setErr(errorText(e)));
    api.rendering<Got>(dir, "get").then((r) => live && setGot(r)).catch((e) => live && setErr(errorText(e)));
    return () => { live = false; };
  }, [dir]);

  const st = got?.state;
  const on = st?.mode === "on";
  const presets = reg?.presets ?? [];
  const current = presets.find((p) => p.id === st?.preset);
  const strength = st?.strength ?? 100;
  const over = st?.overrides ?? {};
  const locked = !!got?.locked;

  const refreshPreview = useCallback(async () => {
    try { setPrev(await api.rendering<Preview>(dir, "preview", { kind: "shot", text: sample, performers: /\b(woman|man|singer|person|girl|boy)\b/i.test(sample) })); } catch { setPrev(null); }
  }, [dir, sample]);
  useEffect(() => { if (on) void refreshPreview(); else setPrev(null); }, [on, st?.preset, st?.strength, JSON.stringify(over), got?.locked, refreshPreview]);   // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (id: string) => { if (!locked) void run("set", { preset: id, mode: "on" }); };
  const keyCard = (e: React.KeyboardEvent, i: number) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const j = nextCard(i, e.key, presets.length);
    cards.current[j]?.focus();
  };

  const slider = (key: string, meta: Control | undefined, group: "controls" | "advanced") => {
    const v = shown(key, current, over);
    const explicit = key in over;
    const word = bandWord(scaledValue(v, strength), reg?.bands ?? {});
    return (
      <div className="rs-slide" key={key}>
        <label htmlFor={`rs-${key}`}>{meta?.label ?? key}{explicit && <span className="rs-mark" title={tr("You changed this from the look's own value")}>{" "}{tr("(changed)")}</span>}</label>
        <input id={`rs-${key}`} type="range" min={0} max={100} step={5} value={v} disabled={!on || locked}
          aria-valuetext={`${v} of 100, ${word}`}
          onChange={(e) => void run("set", { overrides: { [key]: Number(e.target.value) } })} />
        <span className="dim rs-val" aria-hidden="true">{v} · {word}</span>
        {explicit && !locked && <button className="link" onClick={() => void run("set", { overrides: { [key]: null } })} aria-label={tr("Put {n} back to the look's value", { n: meta?.label ?? key })}>{tr("Reset")}</button>}
        <p className="dim rs-plain" id={`rs-${key}-d`}>{meta?.plain}{group === "advanced" ? tr(" It only applies where the picture has it.") : ""}</p>
      </div>
    );
  };

  const planRerender = async () => {
    setBusy(true); setErr(""); setPlan(null);
    try { setPlan(await api.rerenderPlan<RerenderPlan>(dir, { shot: rr.shot, preset: rr.preset, strength: rr.strength, variants: rr.variants, colour_policy: undefined, protected: rr.keep ? ["colours of the costume"] : [] })); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const makeRerender = async () => {
    if (!plan) return;
    if (!(await ask(tr("Re-render {shot}?\n\n{variants} new picture{n} on {model}: about ${n2}.\n\nThe approved keyframe stays as it is; the new ones wait beside it.", { shot: rr.shot, variants: rr.variants, n: rr.variants === 1 ? "" : "s", model: plan.model, n2: usd(plan.usd_est) }), { ok: tr("Pay about ${n} and make it", { n: usd(plan.usd_est) }) }))) return;
    setBusy(true);
    try {
      await api.rerenderQueue(dir, { shot: rr.shot, preset: rr.preset, strength: rr.strength, variants: rr.variants, protected: rr.keep ? ["colours of the costume"] : [], colour_policy: rr.keep ? "keep" : "drop" });
      setInfo(tr("Making {variants} new picture{n} for {shot}. They appear beside the approved keyframe when ready; nothing is replaced until you use one.", { variants: rr.variants, n: rr.variants === 1 ? "" : "s", shot: rr.shot }));
      setPlan(null);
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };

  const groups: [string, Record<string, Level> | undefined][] = [["scene", st?.scenes], ["shot", st?.shots], ["asset", st?.assets]];
  const rows = groups.flatMap(([scope, g]) => Object.entries(g ?? {}).map(([key, lv]) => ({ scope, key, lv })));

  return (
    <Sheet label={tr("Rendering and shading")} onDismiss={onClose} className="rs-sheet">
      <h2>{tr("Rendering & Shading")}</h2>
      <p className="dim" id="rs-note">{tr("How light and surfaces look in generated pictures, apart from the art style.")}{" "}{reg?.note ?? ""}{" "}{tr("It is Off until you choose a look, and old projects are unchanged.")}</p>
      {err && <p className="error-text" role="alert">{err}</p>}
      {got?.warnings.map((w, i) => <p key={i} className="warn-text" role="alert">{w}</p>)}

      <div className="rs-top">
        <div role="radiogroup" aria-label={tr("Rendering and shading")} className="seg">
          <button role="radio" aria-checked={!on} className={!on ? "on" : ""} disabled={locked} onClick={() => void run("set", { mode: "off" })}>{tr("Off")}</button>
          <button role="radio" aria-checked={on} className={on ? "on" : ""} disabled={locked || !st?.preset} onClick={() => void run("set", { mode: "on" })} title={st?.preset ? "" : tr("Pick a look below first")}>{tr("On")}</button>
        </div>
        <label className="rs-strength">{tr("Strength")}
          <input type="range" min={0} max={100} step={5} value={strength} disabled={!on || locked} onChange={(e) => void run("set", { strength: Number(e.target.value) })} aria-valuetext={`${strength} percent`} />
          <span className="dim">{strength}%</span>
        </label>
        <button className="btn ghost" disabled={!got?.can_undo} onClick={() => void run("undo")}>{tr("Undo")}</button>
        <button className="btn ghost" disabled={!got?.can_redo} onClick={() => void run("redo")}>{tr("Redo")}</button>
      </div>
      <p className="dim" role="status">{on && current ? `${current.name}${locked ? " (locked: kept the same across batches until you unlock)" : ""}` : tr("Off: pictures are asked for exactly as before.")}</p>

      <div className="rs-grid" role="radiogroup" aria-label={tr("Looks")} aria-describedby="rs-note">
        {presets.map((p, i) => {
          const sel = on && st?.preset === p.id;
          const first = sel || (!st?.preset && i === 0);
          return (
            <div key={p.id} className="rs-cardwrap">
              <button ref={(el) => { cards.current[i] = el; }} role="radio" aria-checked={sel} tabIndex={first ? 0 : -1} className={`rs-card${sel ? " on" : ""}`} disabled={locked && !sel}
                title={`${p.description}${p.inspiration ? tr(" (inspired by {inspiration})", { inspiration: p.inspiration }) : ""}`} onClick={() => pick(p.id)} onKeyDown={(e) => keyCard(e, i)}>
                {p.card ? <img src={p.card} alt="" loading="lazy" width={640} height={360} /> : <div className="rs-nocard" aria-hidden="true" />}
                <span className="rs-name">{p.name}</span>
              </button>
              {p.card && <button className="link rs-zoom" onClick={() => setBig(p)} aria-label={tr("Larger preview of {name}", { name: p.name })}>{tr("Larger")}</button>}
            </div>
          );
        })}
      </div>
      {big && big.card && (
        <Sheet label={tr("{name} preview", { name: big.name })} onDismiss={() => setBig(null)}>
          <h3>{big.name}</h3>
          <img src={big.card} alt={tr("{name}: an example of this look", { name: big.name })} style={{ width: "100%", borderRadius: 8 }} />
          <p className="dim">{tr("{description}. This picture shows the idea of the look; it is not sent to any model. Results vary by model.", { description: big.description })}</p>
          <button className="btn" onClick={() => setBig(null)}>{tr("Close")}</button>
        </Sheet>
      )}

      <Fold id="rs-adjust" title={tr("Adjust this look")} hint={on ? tr("Each slider is a weight; 0 leaves that effect out") : tr("Pick a look first")}>
        {on && current && reg ? (
          <>
            {CONTROL_ORDER.map((k) => slider(k, reg.controls[k], "controls"))}
            <Fold id="rs-advanced" title={tr("More controls")} hint={tr("Used only where the picture has them")}>{ADVANCED_ORDER.map((k) => slider(k, reg.advanced[k], "advanced"))}</Fold>
            <button className="btn ghost" disabled={locked || (Object.keys(over).length === 0 && !st?.colour_policy)} onClick={() => void run("reset")}>{tr("Reset to {name}", { name: current.name })}</button>
          </>
        ) : <p className="dim">{tr("Choose a look above to adjust it.")}</p>}
      </Fold>

      <Fold id="rs-lock" title={tr("Keep it consistent")} hint={tr("Lock, and save your own looks")}>
        <p className="dim">{tr("Locking keeps this treatment the same for every picture queued from now on, until you unlock it. A scene, shot or picture exception still applies.")}</p>
        <button className="btn" disabled={!on && !locked} onClick={() => void run(locked ? "unlock" : "lock")}>{locked ? tr("Unlock") : tr("Lock this look")}</button>
        <div className="rs-save">
          <input className="text-input" aria-label={tr("Name for your look")} placeholder={tr("Name for your own look")} value={saveName} maxLength={60} onChange={(e) => setSaveName(e.target.value)} />
          <button className="btn" disabled={!on || !saveName.trim()} onClick={async () => { const r = await run("save_custom", { name: saveName }); if (r) { setSaveName(""); const rg = await api.rendering<Registry>(dir, "registry"); setReg(rg); } }}>{tr("Save as my look")}</button>
        </div>
        {(st?.custom ?? []).map((c) => (
          <p key={c.id} className="rs-custom">{c.name}
            <button className="link" onClick={async () => { const doc = await api.rendering<unknown>(dir, "export_custom", { id: c.id }); try { await navigator.clipboard.writeText(JSON.stringify(doc)); setInfo(`${c.name} copied. Paste it into another project's Import box.`); } catch { setInfo(JSON.stringify(doc)); } }}>{tr("Copy")}</button>
            <button className="link" onClick={async () => { await run("delete_custom", { id: c.id }); setReg(await api.rendering<Registry>(dir, "registry")); }}>{tr("Delete")}</button></p>
        ))}
        <label className="fr-label" htmlFor="rs-import">{tr("Import a look")}{" "}<span className="dim">{tr("(paste what Copy gave you)")}</span></label>
        <input id="rs-import" className="text-input" onChange={() => {}} onPaste={async (e) => { const t = e.clipboardData.getData("text"); e.preventDefault(); try { await run("import_custom", { doc: JSON.parse(t) }); setReg(await api.rendering<Registry>(dir, "registry")); } catch { setErr(tr("That is not a look from PULSEFRAME.")); } }} />
      </Fold>

      <Fold id="rs-prompt" title={tr("What gets added to a request")} hint={tr("Before and after, free")}>
        <label className="fr-label" htmlFor="rs-sample">{tr("A sample picture description")}</label>
        <textarea id="rs-sample" className="text-input" rows={2} value={sample} maxLength={600} onChange={(e) => setSample(e.target.value)} onBlur={() => void refreshPreview()} />
        {prev?.active ? (
          <>
            <p><strong>{tr("Added:")}</strong> {prev.added}</p>
            {prev.avoid && <p><strong>{tr("Avoided:")}</strong> {prev.avoid}</p>}
            {prev.skipped.length > 0 && <p className="dim">{tr("Left out here:")}{" "}{prev.skipped.map((s) => `${s.control} (${s.why})`).join("; ")}</p>}
            <p className="dim">{tr("Before: {before}", { before: prev.before })}</p>
            <p className="dim">{tr("After: {after}", { after: prev.after })}</p>
          </>
        ) : <p className="dim">{on ? tr("Nothing is added for this description.") : tr("Off: nothing is added.")}</p>}
      </Fold>

      <Fold id="rs-exceptions" title={tr("Exceptions")} hint={rows.length ? tr("{n} set", { n: rows.length }) : tr("Different for a scene, shot or picture")}>
        {rows.length === 0 && <p className="dim">{tr("Everything follows the project look.")}</p>}
        <ul className="rs-exc">{rows.map((r) => (
          <li key={`${r.scope}:${r.key}`}>{r.scope} {r.key}: {r.lv.mode === "on" ? `${presets.find((p) => p.id === r.lv.preset)?.name ?? r.lv.preset}` : r.lv.mode === "off" ? tr("Off") : tr("follows the project (with changes)")}
            <button className="link" onClick={() => void run("set_level", { scope: r.scope, key: r.key, level: null })}>{tr("Remove")}</button></li>
        ))}</ul>
        <div className="rs-addexc">
          <select aria-label={tr("Applies to")} value={exc.scope} onChange={(e) => setExc({ ...exc, scope: e.target.value })}><option value="scene">{tr("Scene number")}</option><option value="shot">{tr("Shot")}</option><option value="asset">{tr("Picture (asset id)")}</option></select>
          <input className="text-input" aria-label={tr("Which one")} placeholder={exc.scope === "scene" ? "2" : exc.scope === "shot" ? "S01-02" : tr("asset id")} value={exc.key} onChange={(e) => setExc({ ...exc, key: e.target.value })} />
          <select aria-label={tr("Treatment")} value={exc.mode} onChange={(e) => setExc({ ...exc, mode: e.target.value })}><option value="off">{tr("Off")}</option><option value="inherit">{tr("Follow the project")}</option><option value="on">{tr("Another look")}</option></select>
          {exc.mode === "on" && <select aria-label={tr("Look")} value={exc.preset} onChange={(e) => setExc({ ...exc, preset: e.target.value })}><option value="">{tr("Choose…")}</option>{presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
          <button className="btn" disabled={!exc.key.trim() || (exc.mode === "on" && !exc.preset)} onClick={() => void run("set_level", { scope: exc.scope, key: exc.key.trim(), level: { mode: exc.mode, preset: exc.preset || undefined } })}>{tr("Add")}</button>
        </div>
      </Fold>

      <Fold id="rs-rerender" title={tr("Re-render a keyframe in another look")} hint={tr("Paid: the price is shown first")}>
        <p className="dim">{tr("The approved keyframe is the only picture sent, with a request to keep the people, pose, costume, camera and setting and change only the light and surfaces. That is attempted, not guaranteed. The original stays; the new picture waits beside it.")}</p>
        <div className="rs-addexc">
          <select aria-label={tr("Shot to re-render")} value={rr.shot} onChange={(e) => { setRr({ ...rr, shot: e.target.value }); setPlan(null); }}><option value="">{tr("Choose a shot…")}</option>{shots.map((s) => <option key={s.id} value={s.id}>{s.label ?? s.id}</option>)}</select>
          <select aria-label={tr("Look to apply")} value={rr.preset} onChange={(e) => { setRr({ ...rr, preset: e.target.value }); setPlan(null); }}><option value="">{tr("Choose a look…")}</option>{presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <label className="dim">{tr("Strength")}{" "}<input type="range" min={5} max={100} step={5} value={rr.strength} onChange={(e) => { setRr({ ...rr, strength: Number(e.target.value) }); setPlan(null); }} aria-label={tr("Re-render strength")} /> {rr.strength}%</label>
          <label className="dim">{tr("Versions")}{" "}<select aria-label={tr("Versions")} value={rr.variants} onChange={(e) => { setRr({ ...rr, variants: Number(e.target.value) }); setPlan(null); }}>{[1, 2, 3].map((n) => <option key={n}>{n}</option>)}</select></label>
          <label className="dim"><input type="checkbox" checked={rr.keep} onChange={(e) => { setRr({ ...rr, keep: e.target.checked }); setPlan(null); }} />{" "}{tr("Keep the costume colours")}</label>
          <button className="btn" disabled={!rr.shot || !rr.preset || busy} onClick={() => void planRerender()}>{tr("Show price")}</button>
        </div>
        {plan && (
          <div role="status">
            <p><strong>{tr("About $")}{usd(plan.usd_est)}</strong>{" "}{tr("for")}{" "}{plan.variants}{" "}{tr("picture")}{plan.variants === 1 ? "" : pluralS}{" "}{tr("on")}{" "}{plan.model}.</p>
            <p className="dim">{tr("Words added: {words}", { words: plan.words })}</p>
            {plan.limits.map((l, i) => <p key={i} className="dim">{l}</p>)}
            {plan.conflicts.map((c, i) => <p key={i} className="warn-text">{tr("{why} With “Keep the costume colours” ticked it uses matte sculpted shading and keeps the colours; untick it to let them go.", { why: c.why })}</p>)}
            <button className="btn primary" disabled={busy} onClick={() => void makeRerender()}>{tr("Make it for about $")}{usd(plan.usd_est)}</button>
          </div>
        )}
        {info && <p className="dim" role="status">{info}</p>}
      </Fold>

      <div className="hf-row"><div style={{ flex: 1 }} /><button className="btn primary" onClick={onClose}>{tr("Done")}</button></div>
    </Sheet>
  );
}
