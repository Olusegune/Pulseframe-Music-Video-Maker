import { t } from "./i18n";
import { useEffect, useState } from "react";
import { api, errorText } from "./api";
import { Fold } from "./Fold";

type Mod = { label: string; provider: string; model: string };
type DirectShot = { shot: string; scene: number | string | null; kinds: string[]; seconds: number | null; best: Mod | null; current: Mod | null; changes_model: boolean; current_hard: string[]; current_soft: string[]; options: number };
export type Direct = { aspect: string; shots: DirectShot[]; flagged: number; caps_checked: string[]; not_connected: { label: string; provider: string; note: string }[] };
type Row = { label: string; provider: string; model: string; preview: boolean; key: boolean; documented: boolean; usd: number | null; price_basis: string; hard: string[]; soft: string[]; unknown: string[]; current: boolean; fits: boolean };
type ShotRead = { shot: string; models: Row[]; best: Mod | null; changes_model: boolean; not_connected: { label: string; usd: number | null; price_basis: string; would_help: string[]; why_not: string }[] };

/** The providers you have a key for. The engine is given no keys, so the app says which ones exist. */
const connected = (): Promise<string[]> => Promise.resolve().then(() => api.keyStatus()).then((k) => (["kie", "fal", "google"] as const).filter((p) => k?.[p])).catch(() => []);

const name = (m: Mod | null) => (m ? `${m.label} (${m.provider})` : t("no model chosen"));
const PRICE: Record<string, string> = { charged: t("charged before"), listed: t("published price"), seeded: t("starting figure"), assumed: t("assumed (no price known)"), documented: t("documented by the provider") };
const usd = (n: number | null | undefined): string => (n === null || n === undefined ? t("no price known") : `$${n.toFixed(2)}`);

function ShotDetail({ dir, shot }: { dir: string; shot: string }) {
  const [r, setR] = useState<ShotRead | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { connected().then((providers) => api.advisor(dir, "director_shot", { shot, providers })).then((x) => setR(x as ShotRead)).catch((e) => setErr(errorText(e))); }, [dir, shot]);
  if (err) return <p className="error-text" role="alert">{err}</p>;
  if (!r) return <p className="dim">{t("Reading {shot}…", { shot: shot })}</p>;
  return (
    <div className="vdir-detail">
      <ul>
        {r.models.map((m) => (
          <li key={`${m.provider}/${m.model}`} className={m.fits ? "" : "no"}>
            <b>{m.label}</b> <span className="dim">{m.provider}{m.current ? t(" · in use") : ""}{m.preview ? t(" · preview") : ""}{m.key ? "" : t(" · no key")}</span>
            <span>{usd(m.usd)} <span className="dim">({PRICE[m.price_basis] ?? m.price_basis})</span></span>
            {m.hard.map((h) => <span key={h} className="ad-warn">{t("Cannot do this shot: {h}.", { h: h })}</span>)}
            {m.soft.map((s) => <span key={s} className="dim">{t("Would change: {s}.", { s: s })}</span>)}
            {!m.documented && <span className="dim">{t("No provider documentation recorded for its limits.")}</span>}
          </li>))}
      </ul>
      {r.not_connected.filter((n) => n.would_help.length > 0).map((n) => (
        <p key={n.label} className="dim" role="note">{n.label}{" "}{t("is not connected, so it cannot be used yet. It")}{" "}{n.would_help.join(", ")}. {n.why_not}</p>))}
    </div>
  );
}

/**
 * The Video Director: for each shot, what the model in use would leave out or cannot do, and which connected model fits better. It advises only: a model you chose is never swapped, what
 * a model drops is named, a provider preview is marked, and models the app cannot call yet are listed apart.
 */
export function VideoDirector({ dir }: { dir: string }) {
  const [d, setD] = useState<Direct | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { connected().then((providers) => api.advisor(dir, "direct", { providers })).then((x) => setD((x as Direct) ?? null)).catch(() => {}); }, [dir]);
  if (!d || !Array.isArray(d.shots)) return null;
  const flagged = d.shots.filter((s) => s.current_hard.length || s.current_soft.length);
  return (
    <Fold id="video-director" title={t("Video Director")} hint={d.flagged ? t("{flagged} shot{n} to look at", { flagged: d.flagged, n: d.flagged === 1 ? "" : "s" }) : t("nothing left out")} defaultOpen={d.flagged > 0}>
      <div className="vdir">
        <p className="dim">{t("Each shot is judged against what its video model is documented to take: longest take, reference pictures, end picture, your film's {aspect} shape. This only advises: nothing is rendered, charged or switched.", { aspect: d.aspect })}</p>
        {flagged.length === 0 && <p className="status-ok">{t("The model in use can take everything each shot asks of it.")}</p>}
        <ul className="vdir-shots">
          {flagged.map((s) => (
            <li key={s.shot}>
              <div><b>{s.shot}</b> <span className="dim">{s.kinds.join(", ")}{s.seconds ? ` · ${s.seconds} s` : ""} · {name(s.current)}</span></div>
              {s.current_hard.map((h) => <div key={h} className="ad-warn">{t("Cannot do this shot: {h}.", { h: h })}</div>)}
              {s.current_soft.map((x) => <div key={x} className="dim">{x}.</div>)}
              {s.changes_model && s.best && <div>{t("A better fit:")}{" "}<b>{name(s.best)}</b>{t(". Your model stays until you change it.")}</div>}
              <button className="link" aria-expanded={open === s.shot} onClick={() => setOpen(open === s.shot ? null : s.shot)}>{open === s.shot ? t("Hide the models") : t("Compare the models")}</button>
              {open === s.shot && <ShotDetail dir={dir} shot={s.shot} />}
            </li>))}
        </ul>
        {d.not_connected.length > 0 && <>
          <h4>{t("Not connected yet")}</h4>
          <ul className="vdir-nc">{d.not_connected.map((n) => <li key={n.label}><b>{n.label}</b> <span className="dim">{n.note}</span></li>)}</ul>
        </>}
        {d.caps_checked[0] && <p className="dim">{t("Provider limits last read from their documentation on")}{" "}{d.caps_checked[0]}.</p>}
      </div>
    </Fold>
  );
}
