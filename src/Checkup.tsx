import { t } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import { ListEmpty, ListGroup, ListRow, ListSheet, ShotChips } from "./ListSheet";
import { api, errorText, type CheckItem, type Checkup, type PrepareResult } from "./api";
import * as I from "./icons";

export const LEVEL_TITLE: Record<CheckItem["level"], string> = { fix: t("Fix first"), look: t("Worth a look"), note: t("For your information") };

/** The list in the order it is read: what to fix, what to look at, what is only a note. Pure. */
export function groupItems(items: CheckItem[]): { level: CheckItem["level"]; title: string; items: CheckItem[] }[] {
  return (["fix", "look", "note"] as const).map((level) => ({ level, title: LEVEL_TITLE[level], items: items.filter((i) => i.level === level) })).filter((g) => g.items.length);
}

/** The one sentence at the top. Pure. */
export function checkSummary(r: Pick<Checkup, "summary" | "clean">): string {
  if (r.clean) return t("Nothing to fix. Every free check came back clean.");
  const { fix, look, note } = r.summary;
  return [fix ? `${fix} to fix` : "", look ? `${look} worth a look` : "", note ? `${note} for your information` : ""].filter(Boolean).join(" · ");
}

/** Check my video: every free check in one go (the Export check, pacing, the Director's review, the Supervisor), as one list with the shots each is about and the place to deal with it.
 *  It reads the project and nothing else: nothing is sent anywhere, nothing is charged, nothing is changed. */
export function CheckupSheet({ dir, onClose, onOpen, onShot, prepareFirst = false }: { dir: string; onClose: () => void; onOpen: (where: NonNullable<CheckItem["open"]>) => void; onShot: (id: string) => void; prepareFirst?: boolean }) {
  const [prepared, setPrepared] = useState<PrepareResult | null>(null);
  const [res, setRes] = useState<Checkup | null>(null);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState("");
  const run = useCallback(() => { setBusy(true); setErr(""); api.checkup(dir).then(setRes).catch((e) => setErr(errorText(e))).finally(() => setBusy(false)); }, [dir]);
  const prepare = useCallback(() => {
    setBusy(true); setErr(""); setPrepared(null);
    api.guide<PrepareResult>(dir, "prepare").then(setPrepared).catch((e) => setErr(errorText(e))).finally(() => run());
  }, [dir, run]);
  useEffect(() => { if (prepareFirst) prepare(); else run(); }, [run, prepare, prepareFirst]);
  const failed = (res?.ran ?? []).filter((r) => !r.ok);
  return (
    <ListSheet label={t("Check my video")} title={t("Check my video")} className="ck-sheet" onClose={onClose} status={busy ? t("Looking at everything…") : res ? checkSummary(res) : ""}
               intro={t("Every free check in one go. Nothing is sent anywhere, nothing is charged and nothing is changed.")}
               footNote={res ? `Checked: ${res.ran.filter((r) => r.ok).map((r) => r.name).join(", ")}.` : ""}
               foot={<>
                 <button className="btn" disabled={busy} onClick={prepare} title={t("Listens to the voices, designs the dance if there is none and runs every free check. Nothing is sent or charged.")}>{t("Prepare my video (free)")}</button>
                 <button className="btn" disabled={busy} onClick={run}>{busy ? t("Checking…") : t("Check again")}</button>
                 <button className="btn primary" onClick={onClose}>{t("Close")}</button></>}>
        {prepared && <div className="ck-prepared" role="status"><b>{t("Prepared, free:")}</b>
          {prepared.steps.map((s) => <div key={s.step} className="dim"><I.Check size={12} /> {s.step}: {s.note}</div>)}</div>}
        {busy && <div className="q-live"><span className="spin sm" />{" "}{t("Checking the takes, the pacing, the cuts and the Supervisor…")}</div>}
        {err && <div className="error-text" role="alert">{err}</div>}
        {res && groupItems(res.items).map((g) => (
          <ListGroup key={g.level} title={g.title} count={g.items.length} tone={g.level}>
            {g.items.map((i) => (
              <ListRow key={i.id} tone={g.level} title={i.title} detail={i.detail}
                       shots={<ShotChips shots={i.shots} more={i.more} onShot={(s) => { onShot(s); onClose(); }} />}
                       actions={i.open && i.label ? <button className={`btn small ${g.level === "fix" ? "primary" : ""}`} onClick={() => { onClose(); onOpen(i.open!); }}>{i.label}</button> : undefined} />))}
          </ListGroup>))}
        {res?.clean && <ListEmpty>{t("Ready to export.")}</ListEmpty>}
        {failed.length > 0 && <p className="dim" role="note">{failed.map((f) => f.name).join(", ")}{" "}{t("could not be checked (")}{failed.map((f) => f.error).join("; ")}{t("). The rest ran.")}</p>}
      </ListSheet>
  );
}
