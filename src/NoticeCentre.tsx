import { t } from "./i18n";
import { Sheet } from "./Sheet";
import * as I from "./icons";
import type { Notice, NoticeGo } from "./notices";
import { ago, type Logged } from "./messageLog";

const ICON = { error: I.Alert, warn: I.Alert, info: I.Check } as const;

/** One place for what needs a person: failed renders, shots to look at, keyframes waiting. Each line says what and where; the button goes there. Nothing is changed from here. */
export function NoticeCentre({ notices, earlier = [], onGo, onClear, onClose }: { notices: Notice[]; earlier?: Logged[]; onGo: (go: NoticeGo) => void; onClear?: () => void; onClose: () => void }) {
  return (
    <Sheet onDismiss={onClose} label={t("Notifications")} className="nc-sheet">
      <div className="vs-head"><h2>{t("Notifications")}</h2><div style={{ flex: 1 }} />
        <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><I.Close size={18} /></button></div>
      <p className="sub">{t("What needs you, in one place. Nothing here is changed or sent until you open it.")}</p>
      {notices.length === 0 ? <p className="nc-clear" role="status"><I.Check size={16} />{" "}{t("Nothing needs you right now.")}</p> :
        <ul className="nc-list">{notices.map((n) => { const Ic = ICON[n.level]; return (
          <li key={n.id} className={`nc-item ${n.level}`}>
            <span className="nc-ic" aria-hidden="true"><Ic size={16} /></span>
            <span className="nc-body"><b>{n.title}</b><span className="dim">{n.detail}</span></span>
            <button className="btn small" onClick={() => { onGo(n.go); }}>{n.label}</button></li>); })}</ul>}
      {earlier.length > 0 && <section aria-label={t("Earlier messages")} className="nc-earlier">
        <div className="nc-earlier-head"><h4>{t("Earlier")}</h4>{onClear && <button className="link" onClick={onClear}>{t("Clear")}</button>}</div>
        <ul className="nc-list">{earlier.map((m) => <li key={m.id} className={`nc-item ${m.level === "error" ? "error" : "info"}`}>
          <span className="nc-ic" aria-hidden="true">{m.level === "error" ? <I.Alert size={16} /> : <I.Check size={16} />}</span>
          <span className="nc-body"><b>{m.title}</b><span className="dim">{m.text}</span></span>
          <span className="dim nc-when">{ago(m.at)}</span></li>)}</ul></section>}
    </Sheet>
  );
}
