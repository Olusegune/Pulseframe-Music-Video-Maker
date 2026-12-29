import { t } from "./i18n";
import { api, type Job } from "./api";
import { ask } from "./ask";

type Retryable = { id: string; provider: string; model: string; kind?: string | null; shot_id: string; provider_job_id?: string | null };

/** Sending a render again is a new paid request, so it shows what it will cost and asks first, like any other render. Null when the answer is no. */
export async function retryRender(dir: string, job: Retryable): Promise<Job | null> {
  const kind = job.kind || "video";
  if (job.provider !== "comfyui") {
    let price = t("The price could not be worked out here; your provider charges its usual rate.");
    if (kind !== "asset") {
      try {
        const e = await api.renderEstimate(dir, [job.shot_id], job.provider, job.model, kind as "video" | "image" | "lipsync");
        if (e.usd != null) price = `About $${e.usd.toFixed(2)}.`;
        else if (e.basis) price = `${e.basis}.`;
      } catch { /* the wording above says the price is not known */ }
    }
    const already = job.provider_job_id ? t(" The service already has this render: “Check again (no charge)” may get the result without paying again.") : "";
    if (!await ask(t("Send this render again? It is a new request and is charged again. {price}{already}", { price: price, already: already }), { ok: t("Send and pay") })) return null;
  }
  return api.retryRender(dir, job.id, job.shot_id, job.provider, kind);
}
