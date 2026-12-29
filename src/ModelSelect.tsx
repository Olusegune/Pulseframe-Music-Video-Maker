import { t } from "./i18n";
import { useEffect, useState } from "react";
import { api, type CatalogItem } from "./api";

export type Pin = { provider: string; model: string };
const SERVICES = ["kie", "fal", "google"] as const;                     // Kie first: it is the default service
export const SERVICE_NAME: Record<string, string> = { kie: "Kie", fal: "fal", google: "Google" };

/** Which picture or video model to use. Choosing is free; the price sheet still comes before anything is sent. */
export function ModelSelect({ kind, label, value, onChange, loading }: { kind: "image" | "video"; label: string; value: Pin | null; onChange: (p: Pin) => void; loading?: boolean }) {
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  useEffect(() => {
    let live = true;
    void Promise.all(SERVICES.map((s) => Promise.resolve().then(() => api.renderCatalog(s, kind)).catch(() => [] as CatalogItem[])))
      .then((lists) => { if (live) setCatalog([...new Map(lists.flat().map((m) => [`${m.provider}|${m.model}`, m])).values()]); });
    return () => { live = false; };
  }, [kind]);
  const now = value ? `${value.provider}|${value.model}` : "";
  const known = catalog.some((c) => `${c.provider}|${c.model}` === now);
  return (
    <label className="sm-pick">{label}
      <select value={now} disabled={loading} onChange={(e) => { const [provider, model] = e.target.value.split("|"); if (model) onChange({ provider, model }); }}>
        {!now && <option value="">{loading ? t("Loading your choice…") : t("Choose a model")}</option>}
        {value && !known && <option value={now}>{SERVICE_NAME[value.provider] ?? value.provider}: {value.model}</option>}
        {catalog.map((c) => <option key={`${c.provider}|${c.model}`} value={`${c.provider}|${c.model}`}>{SERVICE_NAME[c.provider] ?? c.provider}: {c.title}</option>)}
      </select>
    </label>
  );
}
