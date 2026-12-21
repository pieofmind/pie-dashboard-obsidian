import { App } from "obsidian";
import { CollectionItem, CollectionViewConfig } from "../data/source-types";
import { openItem } from "./open-item";
import { statusTone } from "./property-renderers";
import { chip, h, mono } from "../widgets/life-kit";

function itemTime(it: CollectionItem, view: CollectionViewConfig): number {
  const prop = view.dateProp || "date";
  const raw = it.date || it.properties[prop];
  const t = raw ? new Date(`${raw as string}`).getTime() : NaN;
  return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
}

function formatDate(ts: number): string {
  if (ts === Number.MAX_SAFE_INTEGER) return "—";
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Render CollectionItem[] thành timeline dọc theo date/dateProp. */
export function renderTimeline(
  el: HTMLElement,
  items: CollectionItem[],
  view: CollectionViewConfig,
  app: App
): void {
  const sorted = [...items].sort((a, b) => itemTime(a, view) - itemTime(b, view));
  // Lưới 44px ngày | 18px trục | thẻ — như wCollTimeline (trục vẽ trong từng hàng, hàng cuối không nối).
  const wrap = h(el, "div", "position:relative;padding:0 0 0 4px;display:block", undefined, "pdw-timeline");
  wrap.addClass("pdw-timeline--axis");
  sorted.forEach((it, i) => {
    const ts = itemTime(it, view);
    const tone = statusTone("status", it.status || "");
    const row = h(wrap, "div", "display:grid;grid-template-columns:44px 18px 1fr;align-items:start;gap:0", undefined, "pdw-timeline-row");
    mono(h(row, "div", "font-size:10.5px;color:var(--pd-muted);text-align:right;padding:10px 8px 0 0", formatDate(ts), "pdw-timeline-date"));
    const axis = h(row, "div", "position:relative;align-self:stretch");
    h(axis, "span", `position:absolute;left:8px;top:0;bottom:0;width:1px;background:${i === sorted.length - 1 ? "transparent" : "var(--pd-hair)"}`);
    h(axis, "span", `position:absolute;left:4px;top:12px;width:9px;height:9px;border-radius:99px;background:${tone};box-shadow:0 0 0 4px color-mix(in srgb,${tone} 16%,transparent)`, undefined, "pdw-timeline-pin");
    const node = h(row, "div", "min-width:0", undefined, "pdw-timeline-node");
    const card = h(node, "div", "margin:0 0 9px 4px;padding:9px 11px;background:var(--pd-card-2);border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);display:flex;align-items:center;justify-content:space-between;gap:8px", undefined, "pdw-timeline-card");
    const txt = h(card, "div", "min-width:0");
    h(txt, "div", "font-size:12.5px;font-weight:600", it.title, "pdw-timeline-title");
    const meta = [it.properties.owner, it.properties.stage, it.properties.priority]
      .filter((v) => v !== undefined && v !== null && v !== "")
      .map(String)
      .slice(0, 3);
    if (meta.length) h(txt, "div", "font-size:10.5px;color:var(--pd-muted);margin-top:2px", meta.join(" · "), "pdw-timeline-meta");
    if (it.status) chip(card, it.status, tone, "white-space:nowrap;flex:0 0 auto");
    if (it.path) {
      card.addClass("is-clickable");
      card.onclick = () => openItem(app, it.path);
    }
  });
}
