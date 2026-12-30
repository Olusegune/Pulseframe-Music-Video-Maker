import { t } from "./i18n";
import { useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./api";
import { Sheet } from "./Sheet";

/** Review the original generated file, not the library thumbnail. No approval happens here. */
export function AssetPicture({ dir, file, name }: { dir: string; file: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [size, setSize] = useState("");
  const src = api.mediaUrl(`${dir}/${file}`);
  return <>
    <button type="button" className="asset-picture-open" aria-label={t("Inspect full size: {name}", { name: name })} onClick={() => setOpen(true)}>
      <img src={src} alt={name} loading="lazy" />
      <span>{t("Inspect full size")}</span>
    </button>
    {open && createPortal(<Sheet label={t("Inspect {name}", { name: name })} onDismiss={() => setOpen(false)} className="asset-picture-review">
      <div className="vs-head"><h2>{name}</h2><span className="dim num">{size}</span><div style={{ flex: 1 }} />
        <button type="button" className="btn ghost" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? t("Fit picture") : t("Actual pixels")}</button>
        <button type="button" className="btn" onClick={() => setOpen(false)}>{t("Back to results")}</button></div>
      <div className={`asset-picture-canvas ${zoom ? "actual" : ""}`}>
        <img src={src} alt={t("Full-size {name}", { name: name })} onLoad={(e) => setSize(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight} px`)} />
      </div>
      <p className="dim">{t("Check the face, proportions and sheet views. Close this viewer and choose Use this only when you are satisfied.")}</p>
    </Sheet>, document.body)}
  </>;
}
