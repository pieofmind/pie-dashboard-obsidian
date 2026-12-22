import { App } from "obsidian";
import { CollectionItem, CollectionViewConfig } from "../data/source-types";
import { openItem } from "./open-item";
import { renderPropertyValue } from "./property-renderers";
import { h, icon, mono } from "../widgets/life-kit";

function resolveCover(app: App, src: string): string {
  if (/^https?:\/\//.test(src)) return src;
  const clean = src.replace(/^\[\[|\]\]$/g, "").trim();
  const f = app.metadataCache.getFirstLinkpathDest(clean, "");
  return f ? app.vault.getResourcePath(f) : src;
}

/** Extras opt-in (gắn bởi resolveCollectionSpec) — không thuộc CollectionViewConfig chuẩn. */
type GalleryExtras = CollectionViewConfig & { statProps?: string[]; progressProp?: string; columns?: number; icon?: string };

/** Bảng màu thẻ (PAL của thiết kế) — bìa gradient khi note không có ảnh. */
const PAL = ["var(--pd-c1)", "var(--pd-c2)", "var(--pd-c3)", "var(--pd-c4)"];
/** Cao ảnh bìa theo cỡ thẻ (anh Nguyên muốn bìa cao hơn thiết kế 70px). */
const COVER_H: Record<string, number> = { compact: 100, cozy: 130, large: 160 };

function progressOf(it: CollectionItem, view: GalleryExtras): number | null {
  const explicit = view.progressProp
    ? it.properties[view.progressProp]
    : undefined;
  const progressProp = Object.entries(view.propTypes || {}).find(([, type]) => type === "progress")?.[0];
  const raw = explicit ?? it.properties[progressProp || "task_progress"] ?? it.properties["progress"];
  if (raw === undefined || raw === null || raw === "") return null;
  const n = Number(`${raw as string}`.replace("%", ""));
  return isNaN(n) ? null : Math.max(0, Math.min(100, n));
}

/** "total_assignment" | "total|Total Assignment" → "Total Assignment". */
function statLabel(prop: string): string {
  if (prop.includes("|")) return prop.split("|").slice(1).join("|").trim();
  return prop
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}
function statKey(prop: string): string {
  return prop.includes("|") ? prop.split("|")[0].trim() : prop;
}

function galleryProps(items: CollectionItem[], view: CollectionViewConfig): string[] {
  if (view.visibleProps?.length) return view.visibleProps.slice(0, 5);
  const keys = new Set<string>();
  items.slice(0, 8).forEach((it) => {
    Object.keys(it.properties).forEach((key) => {
      if (!["position", "aliases", "cssclasses", "tags", "title", view.coverProp || "cover"].includes(key)) keys.add(key);
    });
  });
  return Array.from(keys).slice(0, 3);
}

/** Render CollectionItem[] thành lưới thẻ có cover (ảnh thật hoặc art gradient). */
export function renderGallery(
  el: HTMLElement,
  items: CollectionItem[],
  view: CollectionViewConfig,
  app: App
): void {
  const ex = view as GalleryExtras;
  const size = view.cardSize || "cozy";
  const grid = h(el, "div", "gap:10px", undefined, "pdw-coll-gallery");
  grid.setAttribute("data-size", size);
  // E5d — columns opt-in: N cột giãn đều kín hàng (mockup .courses repeat(5,minmax(0,1fr))).
  if (ex.columns && ex.columns > 0) grid.style.gridTemplateColumns = `repeat(${ex.columns}, minmax(0, 1fr))`;
  const props = galleryProps(items, view);
  const coverH = COVER_H[size] ?? COVER_H.cozy;
  items.forEach((it, i) => {
    const tone = PAL[i % PAL.length];
    const card = h(grid, "div", "border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);overflow:hidden;background:var(--pd-card-2);box-shadow:none", undefined, "pdw-coll-card");
    const cov = h(card, "div", `height:${coverH}px;aspect-ratio:auto;position:relative;overflow:visible;background:linear-gradient(135deg,color-mix(in srgb,${tone} 55%,#fff),${tone})`, undefined, "pdw-coll-cover");
    if (it.cover) {
      const img = h(cov, "img", "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block");
      img.onerror = () => img.remove(); // ảnh hỏng → lộ nền gradient của cover
      img.src = resolveCover(app, it.cover);
    }
    const badge = h(cov, "span", `position:absolute;left:10px;bottom:-14px;z-index:2;width:30px;height:30px;border-radius:var(--pd-radius-chip);background:var(--pd-card-bg);border:1px solid var(--pd-card-border);display:grid;place-items:center;color:${tone}`);
    icon(badge, ex.icon || "file-text");
    if (it.status && !ex.statProps?.length) cov.createSpan({ cls: "pd-chip pd-chip-onphoto", text: it.status });

    const body = h(card, "div", "padding:20px 11px 11px;display:block", undefined, "pdw-coll-cardbody");
    h(body, "div", "font-size:12.5px;font-weight:600;margin-bottom:8px", it.title, "pdw-coll-cardtitle");
    const ROW = "display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:11px;padding:2px 0;line-height:1.45";
    if (ex.statProps?.length) {
      // Stat lines opt-in: "label ... số" (số mono), khớp mockup Course card.
      card.addClass("pdw-coll-card--stats");
      const stats = h(body, "div", "display:block", undefined, "pdw-coll-cardstats");
      ex.statProps.forEach((prop) => {
        const row = h(stats, "div", ROW, undefined, "pdw-coll-cardstat");
        h(row, "span", "color:var(--pd-faint);overflow:hidden;text-overflow:ellipsis;white-space:nowrap", statLabel(prop), "pdw-coll-cardstat-k");
        const raw = it.properties[statKey(prop)];
        mono(h(row, "b", "color:var(--pd-text);flex:0 0 auto", raw === undefined || raw === null ? "0" : `${raw as string}`, "pdw-coll-cardstat-v"));
      });
    } else if (view.showProps !== false && props.length) {
      const meta = h(body, "div", "display:block", undefined, "pdw-coll-cardmeta");
      props.forEach((prop) => {
        const row = h(meta, "div", ROW, undefined, "pdw-coll-cardprop");
        h(row, "span", "color:var(--pd-faint);overflow:hidden;text-overflow:ellipsis;white-space:nowrap", prop, "pdw-coll-cardprop-k");
        const val = h(row, "span", "min-width:0;overflow:hidden;text-align:right", undefined, "pdw-coll-cardprop-v");
        renderPropertyValue(val, prop, it.properties[prop], view);
      });
    }
    const prog = progressOf(it, ex);
    if (prog !== null) {
      const line = h(body, "div", "display:flex;align-items:center;gap:7px;margin-top:9px");
      const bar = h(line, "span", "flex:1;height:5px;border-radius:var(--pd-radius-bar);background:var(--pd-hair);overflow:hidden", undefined, "pdw-cover-bar");
      h(bar, "i", `display:block;height:100%;width:${prog}%;background:${prog >= 100 ? "var(--pd-ok)" : tone};border-radius:0`);
      mono(h(line, "span", "font-size:10px;color:var(--pd-muted)", `${Math.round(prog)}%`, "pdw-coll-cardpct"));
    }
    if (it.path) {
      card.addClass("is-clickable");
      card.onclick = () => openItem(app, it.path);
    }
  });
}
