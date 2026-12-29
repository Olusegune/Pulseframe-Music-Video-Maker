import { t as tr } from "./i18n";
import { useEffect, useState } from "react";
import { api, errorText, type SeedreamPick, type SeedreamStatus } from "./api";

export type ModelRow = { label: string; provider: string; model: string; price_usd: number | null; verified: boolean; family?: string; strength?: string; consider?: string; watch?: string; sees_references?: boolean | null };
export type ModelList = { video: ModelRow[]; image: ModelRow[]; advice?: string };
type Pins = Partial<Record<"image" | "video", { provider: string; model: string }>>;

/** Pure: the price of one shot or still, in words. */
export function priceText(kind: "image" | "video", price: number | null): string {
  if (price == null) return kind === "image" ? tr("price after the first render") : tr("price shown before each render");
  const p = price < 0.1 ? price.toFixed(3) : price.toFixed(2);
  return kind === "video" ? tr("about ${p} for a 5-second shot", { p }) : tr("about ${p} a picture", { p });
}

/** Pure: whether this row is the pinned model. */
export const isPinned = (pins: Pins | undefined, kind: "image" | "video", r: Pick<ModelRow, "provider" | "model">): boolean => pins?.[kind]?.provider === r.provider && pins?.[kind]?.model === r.model;

/** Pure: the small tags under a model's name, in the order a person decides by. */
export function modelTags(r: ModelRow, kind: "image" | "video"): string[] {
  return [r.verified ? tr("proven here") : tr("not yet proven"), ...(kind === "image" && r.sees_references === true ? [tr("sees your character pictures")] : []), ...(kind === "image" && r.sees_references === false ? [tr("words only: can't see your pictures")] : [])];
}


/** Pure: what a Seedream 5.0 Pro route says about itself, so a route that was only read from the provider's page never reads as proven. */
export function seedreamRouteNote(r: { available: boolean; verified: boolean; why_not: string | null; listed_usd?: number }): string {
  const price = r.listed_usd == null ? "" : tr(" Listed price about ${n} a picture.", { n: r.listed_usd < 0.1 ? r.listed_usd.toFixed(3) : r.listed_usd.toFixed(2) });
  if (!r.available) return (r.why_not ?? tr("Not connected.")) + price;
  return (r.verified ? tr("proven here.") : tr("From the service's documentation, not yet proven with a real picture here.")) + price;
}

/** Pure: Auto's pick in words, with the price and why, or the problem. */
/** The engine's answer about Seedream, only if it has the parts the chooser draws; anything else (an engine that is too old, a damaged answer) shows no Seedream group instead of crashing the screen. */
export function usableSeedream(x: unknown): SeedreamStatus | null {
  const s = x as Partial<SeedreamStatus> | null | undefined;
  return s && typeof s === "object" && s.auto && typeof s.auto === "object" && Array.isArray(s.routes) ? (s as SeedreamStatus) : null;
}

export function seedreamPickText(p: Pick<SeedreamPick, "usd" | "reason">): string {
  return `${p.reason}${p.usd == null ? "" : tr(" Listed price about ${n} a picture.", { n: p.usd < 0.1 ? p.usd.toFixed(3) : p.usd.toFixed(2) })}`;
}

/**
 * Choose the model that makes the pictures, or the video, for the whole project, with a sentence on what each is good for. "Let PULSEFRAME choose" follows the cost setting above it.
 * Choosing one fixes it for every shot, which is what keeps people looking the same from picture to picture.
 */
export function ModelChoice({ dir, kind, onChanged }: { dir: string; kind: "image" | "video"; onChanged?: () => void }) {
  const [list, setList] = useState<ModelList | null>(null);
  const [pins, setPins] = useState<Pins>({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.routing<ModelList>(dir, "models").then(setList).catch((e) => setErr(errorText(e)));
    api.routing<{ pins?: Pins }>(dir, "status").then((s) => setPins(s.pins ?? {})).catch(() => {});
  }, [dir]);
  const [sd, setSd] = useState<SeedreamStatus | null>(null);
  const [sdNote, setSdNote] = useState("");
  useEffect(() => {
    if (kind === "image") api.providers<SeedreamStatus>("seedream").then((r) => setSd(usableSeedream(r))).catch(() => setSd(null));
  }, [kind, dir]);
  const pin = async (row: { provider: string; model: string } | null) => {
    setBusy(true); setErr("");
    try {
      const s = await api.routing<{ pins?: Pins }>(dir, "set", { pin: row ? { kind, provider: row.provider, model: row.model } : { kind, clear: true } });
      setPins(s.pins ?? {}); onChanged?.();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  // Seedream 5.0 Pro: Auto and each connected route resolve to ONE concrete provider and model, shown with the listed price before it is pinned. Nothing switches routes by itself later.
  const chooseSeedream = async (provider: string | null) => {
    setBusy(true); setErr(""); setSdNote("");
    try {
      const pick = await api.providers<SeedreamPick>("seedream_auto", provider ? { configured: [provider] } : { resolution: "1K" });
      setSdNote(seedreamPickText(pick));
      await pin({ provider: pick.provider, model: pick.model });
    } catch (e) { setErr(errorText(e)); setBusy(false); }
  };
  const rows = list?.[kind] ?? [];
  const none = !pins[kind];
  return (
    <div className="mc" role="radiogroup" aria-label={kind === "image" ? tr("Picture model") : tr("Video model")}>
      <button role="radio" aria-checked={none} className={`mc-row mc-auto ${none ? "on" : ""}`} disabled={busy} onClick={() => pin(null)}>
        <b>{tr("Let PULSEFRAME choose")}</b><span className="dim">{tr("Follows the cost setting above. The best choice if you are not sure.")}</span>
      </button>
      {kind === "image" && sd && (
        <div className="mc-sd" role="group" aria-label={tr("Seedream 5.0 Pro")}>
          <p className="mc-line"><b>{tr("Seedream 5.0 Pro")}</b> <span className="dim">{tr("· pictures only, not video")}</span></p>
          <button role="radio" aria-checked={false} className="mc-row" disabled={busy || !sd.auto.available} onClick={() => chooseSeedream(null)}>
            <span className="mc-top"><b>{tr("Auto")}</b> <span className="mp-tag ok">{tr("recommended")}</span></span>
            <span className="mc-line dim">{sd.auto.available ? tr("Picks the cheaper of your connected routes and tells you the price.") : tr("Add a fal.ai or Kie.ai key in Settings.")}</span>
          </button>
          {sd.routes.map((r) => (
            <button key={r.provider} role="radio" aria-checked={isPinned(pins, "image", { provider: r.provider, model: r.models.edit })} className={`mc-row ${isPinned(pins, "image", { provider: r.provider, model: r.models.edit }) ? "on" : ""}`}
                    disabled={busy || !r.available} onClick={() => chooseSeedream(r.provider)} title={r.models.edit}>
              <span className="mc-top"><b>{r.name}</b></span>
              <span className="mc-line dim">{seedreamRouteNote(r)}</span>
            </button>))}
          <button role="radio" aria-checked={false} className="mc-row" disabled aria-disabled="true">
            <span className="mc-top"><b>{sd.direct.name}</b> <span className="mp-tag">{tr("not available")}</span></span>
            <span className="mc-line dim">{sd.direct.reason}</span>
          </button>
          {sdNote && <p className="mc-advice" role="status">{sdNote}</p>}
        </div>)}
      {list && rows.length === 0 && <p className="dim">{tr("Add a fal.ai, Kie.ai or OpenAI key in Settings to see the models you can use.")}</p>}
      {rows.map((r) => {
        const on = isPinned(pins, kind, r);
        return (
          <button key={r.provider + r.model} role="radio" aria-checked={on} className={`mc-row ${on ? "on" : ""}`} disabled={busy} onClick={() => pin(r)} title={r.model}>
            <span className="mc-top"><b>{r.label}</b> <span className="dim">· {r.provider}</span><span className="mc-price num">{priceText(kind, r.price_usd)}</span></span>
            <span className="mc-tags">{modelTags(r, kind).map((t) => <span key={t} className={`mp-tag ${t === "proven here" ? "ok" : ""}`}>{t}</span>)}</span>
            {r.strength && <span className="mc-line">{r.strength}</span>}
            {r.consider && <span className="mc-line dim">{tr("Consider it: {consider}", { consider: r.consider })}</span>}
            {r.watch && <span className="mc-line dim">{tr("Keep in mind: {watch}", { watch: r.watch })}</span>}
          </button>);
      })}
      {kind === "image" && list?.advice && <p className="mc-advice">{list.advice}</p>}
      {err && <p className="error-text" role="alert">{err}</p>}
    </div>
  );
}
