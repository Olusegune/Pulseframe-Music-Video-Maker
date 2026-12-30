import { t } from "./i18n";
import { api, type BoardShot } from "./api";
import * as I from "./icons";
import { KF_LABEL, kfStatus, type KfOptions } from "./kfBoardLogic";

/**
 * The contact sheet: every shot's keyframe at a glance, with its words, its state and the one thing to do next. Click a picture to see it larger; the list view has the rest of the choices.
 */
export function KeyframeBoard({ dir, shots, opts, thumbs, look, modes, onChoose, onLock, onRemake, onOpen }: {
  dir: string; shots: BoardShot[]; opts: Record<string, KfOptions | undefined>; thumbs: Record<string, string | null>; look: string; modes: Record<number, string>;
  onChoose: (shot: string, job: string) => void; onLock: (shot: string, on: boolean) => void; onRemake: (shot: string) => void; onOpen: (image: string) => void;
}) {
  return (
    <ul className="kb-grid" aria-label={t("Keyframe contact sheet")}>
      {shots.map((s) => {
        const o = opts[s.id];
        const st = kfStatus(o, s.locked);
        const shown = o?.chosen ?? o?.options.find((p) => !p.rejected)?.image ?? null;
        const src = shown ? (o?.options.find((p) => p.image === shown) && thumbs[shown]) || shown : null;
        const first = o?.options.find((p) => !p.rejected);
        return (
          <li key={s.id} className={`kb-card ${st}`}>
            <button className="kb-img" disabled={!shown} onClick={() => shown && onOpen(shown)} aria-label={shown ? t("{id}: open the keyframe larger", { id: s.id }) : t("{id}: no keyframe yet", { id: s.id })}>
              {src ? <img src={api.mediaUrl(`${dir}/${src}`)} alt="" draggable={false} /> : <span className="kb-empty">{st === "rendering" ? <span className="spin" /> : <I.ImageIcon size={22} />}</span>}
              {st === "approved" && <span className="kb-badge"><I.Check size={11} /></span>}
              {o?.options.find((p) => p.image === shown)?.check === false && <span className="kb-warn" title={t("The keyframe check found something to look at")}><I.Alert size={12} /></span>}
            </button>
            <div className="kb-meta">
              <div className="kb-top"><b className="num">{s.id}</b><span className={`kb-st ${st}`}>{KF_LABEL[st]}</span></div>
              <p className="kb-desc" title={s.beat}>{s.beat}</p>
              <p className="dim kb-sub">{[s.framing, modes[s.scene], look].filter(Boolean).join(" · ")}</p>
              <div className="kb-act">
                {st === "choose" && first && <button className="btn small primary" onClick={() => onChoose(s.id, first.job)}>{t("Approve")}</button>}
                {(st === "failed" || st === "missing" || st === "choose" || st === "approved") && !s.locked && <button className="btn small ghost" onClick={() => onRemake(s.id)}>{st === "failed" || st === "missing" ? t("Make") : t("Another")}</button>}
                {(st === "approved" || st === "locked") && <button className="btn small ghost" aria-pressed={s.locked} onClick={() => onLock(s.id, !s.locked)}>{s.locked ? t("Unlock") : t("Lock")}</button>}
              </div>
            </div>
          </li>);
      })}
    </ul>
  );
}
