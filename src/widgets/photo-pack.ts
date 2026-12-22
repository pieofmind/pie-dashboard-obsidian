import { setSvgMarkup } from "../svg-markup";
import { App, TFile } from "obsidian";
import type { WidgetDef } from "../registry";
import { coverArt, markCoverHost } from "../views/cover-art";
import { h, icon, lifeCard, mono, str } from "./life-kit";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

/* ============================================================
   S2.2 — Photo pack (5 widget ảnh, config tĩnh)
   Nguồn thiết kế: docs/design-handoff/Pie Dashboard - Widget
   Gallery (Personal Life).html — wPhotoFeatured/wPhotoOfDay/
   wPolaroid/wAlbum/wMoodImage. Port y hệt: khung card() (life-kit)
   + style inline chép nguyên từ prototype.
   Ảnh: vault-image field (vault / URL); thiếu ảnh hoặc lỗi tải →
   gradient coverArt (prototype dùng Unsplash — không gọi mạng mặc định).
   ============================================================ */

const HEAD_FONT = "var(--pd-head-font,inherit)";

/** Resolve tên/đường dẫn ảnh trong vault → URL resource (pattern giống registry.ts). */
function resolveVaultImage(app: App, src: string): string {
  const clean = src.replace(/^\[\[|\]\]$/g, "").trim();
  const linked = app.metadataCache.getFirstLinkpathDest(clean, "");
  if (linked) return app.vault.getResourcePath(linked);
  const byPath = app.vault.getAbstractFileByPath(clean);
  if (byPath instanceof TFile) return app.vault.getResourcePath(byPath);
  return src;
}

function isUrl(src: string): boolean {
  return /^https?:\/\//.test(src);
}

/**
 * Ảnh phủ kín `frame` (frame phải position:relative) trong một lớp riêng: thiếu ảnh / lỗi tải → gradient
 * coverArt trong CHÍNH lớp đó, không đụng scrim/overlay của frame. (.pdw-cover-svg là absolute inset:0.)
 */
function renderPhoto(frame: HTMLElement, app: App, src: string, position: string | undefined, hue: string, uid: string): void {
  const layer = h(frame, "div", "position:absolute;inset:0", undefined, "pdw-photo-layer");
  const fallback = () => {
    layer.empty();
    setSvgMarkup(layer, coverArt(hue, uid));
    markCoverHost(layer);
  };
  const clean = (src || "").trim();
  if (!clean) return fallback();
  const img = h(layer, "img", `width:100%;height:100%;object-fit:cover;filter:var(--pd-img-filter);object-position:${position || "center"}`);
  img.setAttribute("alt", "");
  img.setAttribute("loading", "lazy");
  img.onerror = fallback;
  try {
    img.src = isUrl(clean) ? clean : resolveVaultImage(app, clean);
  } catch {
    fallback();
  }
}

function parseItems(input: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(input)) return input.filter((item) => item && typeof item === "object") as Array<Record<string, unknown>>;
  if (typeof input !== "string" || !input.trim()) return [];
  try {
    const parsed = JSON.parse(input) as unknown;
    return Array.isArray(parsed) ? (parsed.filter((item) => item && typeof item === "object") as Array<Record<string, unknown>>) : [];
  } catch {
    return [];
  }
}

/** P1. Ảnh nổi bật — hero 16:9 với tiêu đề/địa điểm overlay. */
export const photoFeaturedWidget: WidgetDef = {
  type: "photo-featured",
  title: vt("Ảnh nổi bật"),
  icon: "image",
  desc: vt("Một tấm ảnh lớn kèm địa điểm & chú thích"),
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  hugContent: true,
  fields: [
    { key: "src", label: vt("Ảnh (vault / URL)"), type: "vault-image" },
    { key: "position", label: vt("Vị trí ảnh"), type: "select", options: ["center", "top", "bottom"] },
    { key: "location", label: vt("Địa điểm (pill)"), type: "text", placeholder: vt("Rừng thông · Đà Lạt") },
    { key: "title", label: vt("Tiêu đề"), type: "text", placeholder: vt("Sáng sớm trong sương") },
    { key: "caption", label: vt("Chú thích dưới ảnh"), type: "text", placeholder: vt("Chụp lúc 05:42 · f/2.8 · ISO 200") },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const sample = !c.src && !c.location && !c.title && !c.caption;
    const v = (key: string, fallback: string) => (sample ? fallback : toText(c[key] || ""));
    // `title` của widget này là tiêu đề ẢNH (field có sẵn) → không dùng làm tiêu đề card.
    const body = lifeCard(el, { title: str(c.title, vt("Ảnh nổi bật")), icon: "image", type: vt("Ảnh nổi bật"), sub: vt("Một tấm ảnh lớn kèm địa điểm & chú thích"), cls: "pdw-lp-pfeat" });
    const frame = h(body, "div", "position:relative;border-radius:var(--pd-radius-sm);overflow:hidden;aspect-ratio:16/9");
    renderPhoto(frame, ctx.app, (c.src || "") as string, c.position as string | undefined, "blue", inst.id);
    h(frame, "div", "position:absolute;inset:0", undefined, "pdw-photo-scrim pdw-photo-scrim--feat");
    const overlay = h(frame, "div", "position:absolute;left:0;right:0;bottom:0;padding:18px 20px;color:#fff");
    const location = v("location", vt("Rừng thông · Đà Lạt"));
    if (location) {
      const pill = h(overlay, "span", "display:inline-flex;align-items:center;gap:5px;font-size:10px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.08em;background:rgba(255,255,255,.16);backdrop-filter:blur(6px);padding:4px 9px;border-radius:99px");
      icon(pill, "map-pin");
      pill.appendText(location);
    }
    const title = v("title", vt("Sáng sớm trong sương"));
    if (title) h(overlay, "div", `font-size:19px;font-weight:700;margin-top:9px;font-family:${HEAD_FONT}`, title);
    const caption = v("caption", vt("Chụp lúc 05:42 · f/2.8 · ISO 200"));
    if (!caption) return;
    const meta = h(body, "div", "display:flex;align-items:center;gap:6px;font-size:11px;color:var(--pd-muted);margin-top:11px");
    icon(meta, "camera");
    meta.appendText(caption);
  },
};

/** P2. Ảnh của ngày — dọc 4:5, badge ngày góc trên-trái + caption dưới. */
export const photoOfDayWidget: WidgetDef = {
  type: "photo-of-day",
  title: vt("Ảnh của ngày"),
  icon: "camera",
  desc: vt("Ảnh nổi bật mỗi ngày kèm dòng cảm nghĩ"),
  defaultSize: { w: 3, h: 5 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "src", label: vt("Ảnh (vault / URL)"), type: "vault-image" },
    { key: "day", label: vt("Ngày"), type: "text", placeholder: "09" },
    { key: "month", label: vt("Tháng"), type: "text", placeholder: vt("Tháng 7") },
    { key: "caption", label: vt("Dòng cảm nghĩ"), type: "textarea" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const sample = !c.src && !c.day && !c.month && !c.caption;
    const body = lifeCard(el, { title: str(c.title, vt("Ảnh của ngày")), icon: "camera", type: vt("Ảnh hôm nay"), sub: vt("Ảnh nổi bật mỗi ngày kèm dòng cảm nghĩ"), cls: "pdw-lp-pday" });
    const frame = h(body, "div", "position:relative;border-radius:var(--pd-radius-sm);overflow:hidden;aspect-ratio:4/5");
    renderPhoto(frame, ctx.app, (c.src || "") as string, "center", "pink", inst.id);
    const badge = h(frame, "div", "position:absolute;top:12px;left:12px;background:rgba(0,0,0,.5);backdrop-filter:blur(6px);color:#fff;border-radius:calc(10 * var(--pd-ru));padding:7px 11px;text-align:center;line-height:1.1");
    mono(h(badge, "div", "font-size:22px;font-weight:800", sample ? "09" : toText(c.day || "01")));
    const month = sample ? vt("Tháng 7") : toText(c.month || "");
    if (month) h(badge, "div", "font-size:9px;text-transform:uppercase;letter-spacing:.1em;opacity:.85", month);
    const heart = h(frame, "div", "position:absolute;top:12px;right:12px;color:#fff;opacity:.9");
    icon(heart, "heart");
    const caption = sample ? vt("Một buổi chiều ở bờ biển — nơi mọi lo toan tan theo con sóng.") : toText(c.caption || "");
    if (caption) h(body, "div", "font-size:12.5px;color:var(--pd-muted);margin-top:11px;line-height:1.5", caption);
  },
};

/** P3. Chồng ảnh polaroid — kỷ niệm (tối đa 3 tấm, rotate lệch). */
export const polaroidWidget: WidgetDef = {
  type: "polaroid",
  title: vt("Kỷ niệm (Polaroid)"),
  icon: "image",
  desc: vt("Chồng ảnh polaroid gợi nhớ chuyến đi"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    {
      key: "items",
      label: vt("Các ảnh"),
      type: "media-items",
      itemFields: [
        { key: "label", label: vt("Nhãn"), type: "text" },
        { key: "src", label: vt("Ảnh"), type: "vault-image" },
        { key: "hue", label: vt("Tông màu"), type: "hue" },
      ],
    },
    { key: "caption", label: vt("Chú thích dưới cùng"), type: "text", placeholder: vt("3 kỷ niệm chuyến đi mùa hè") },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const items = parseItems(c.items);
    const defaults: Array<Record<string, unknown>> = [
      { label: "Sa Pa", hue: "teal" },
      { label: vt("Tam Đảo"), hue: "green" },
      { label: vt("Mộc Châu"), hue: "amber" },
    ];
    const rots = [-6, 4, -2];
    const body = lifeCard(el, { title: str(c.title, vt("Kỷ niệm")), icon: "image", type: vt("Ảnh polaroid"), sub: vt("Chồng ảnh polaroid gợi nhớ chuyến đi"), cls: "pdw-lp-polaroid" });
    const stack = h(body, "div", "display:flex;justify-content:center;align-items:center;padding:16px 4px 20px;min-height:150px");
    (items.length ? items : defaults).slice(0, 3).forEach((item, i) => {
      const fig = h(stack, "figure", `margin:0;background:#fff;padding:7px 7px 22px;border-radius:calc(3 * var(--pd-ru));box-shadow:0 6px 16px rgba(0,0,0,.28);transform:rotate(${rots[i] ?? 0}deg);${i > 0 ? "margin-left:-26px;" : ""}position:relative;z-index:${3 - i}`);
      const photo = h(fig, "div", "position:relative;width:112px;height:112px;display:block;overflow:hidden");
      renderPhoto(photo, ctx.app, toText(item.src || ""), "center", toText(item.hue || defaults[i]?.hue || "slate"), `${inst.id}-${i}`);
      h(fig, "figcaption", `position:absolute;left:0;right:0;bottom:5px;text-align:center;font-size:11px;color:#333;font-family:${HEAD_FONT}`, toText(item.label || defaults[i]?.label || ""));
    });
    const foot = h(body, "div", "display:flex;align-items:center;gap:6px;font-size:11px;color:var(--pd-muted);justify-content:center");
    icon(foot, "image");
    foot.appendText(toText(c.caption || vt("3 kỷ niệm chuyến đi mùa hè")));
  },
};

/** P4. Album du lịch — lưới 2×2 ảnh theo địa điểm. */
export const albumWidget: WidgetDef = {
  type: "album",
  title: vt("Album du lịch"),
  icon: "map-pin",
  desc: vt("Bộ sưu tập ảnh theo địa điểm đã đến"),
  defaultSize: { w: 6, h: 5 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    {
      key: "items",
      label: vt("Các địa điểm"),
      type: "media-items",
      itemFields: [
        { key: "label", label: vt("Nhãn"), type: "text" },
        { key: "count", label: vt("Số ảnh"), type: "text" },
        { key: "src", label: vt("Ảnh"), type: "vault-image" },
        { key: "hue", label: vt("Tông màu"), type: "hue" },
      ],
    },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const items = parseItems(c.items);
    const defaults: Array<Record<string, unknown>> = [
      { label: "Kyoto", count: vt("12 ảnh"), hue: "amber" },
      { label: "Paris", count: vt("28 ảnh"), hue: "blue" },
      { label: "Bali", count: vt("41 ảnh"), hue: "green" },
      { label: "Roma", count: vt("19 ảnh"), hue: "red" },
    ];
    const body = lifeCard(el, { title: str(c.title, vt("Album du lịch")), icon: "map-pin", type: vt("Album du lịch"), sub: vt("Bộ sưu tập ảnh theo địa điểm đã đến"), cls: "pdw-lp-album" });
    const grid = h(body, "div", "display:grid;grid-template-columns:1fr 1fr;gap:9px");
    (items.length ? items : defaults).slice(0, 4).forEach((item, i) => {
      const cell = h(grid, "div", "position:relative;border-radius:var(--pd-radius-sm);overflow:hidden;aspect-ratio:1");
      renderPhoto(cell, ctx.app, toText(item.src || ""), "center", toText(item.hue || defaults[i]?.hue || "slate"), `${inst.id}-${i}`);
      h(cell, "div", "position:absolute;inset:0", undefined, "pdw-photo-scrim pdw-photo-scrim--album");
      const meta = h(cell, "div", "position:absolute;left:10px;bottom:8px;color:#fff");
      h(meta, "div", "font-size:13px;font-weight:700", toText(item.label || defaults[i]?.label || ""));
      const count = toText(item.count || defaults[i]?.count || "");
      if (count) h(meta, "div", "font-size:10px;opacity:.85", count);
    });
  },
};

/** P5. Cảm hứng thị giác — ảnh 3:2 + quote nghiêng + caption tone. */
export const moodImageWidget: WidgetDef = {
  type: "mood-image",
  title: vt("Cảm hứng thị giác"),
  icon: "image",
  desc: vt("Ảnh nền tạo không khí + một dòng ngắn"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "src", label: vt("Ảnh (vault / URL)"), type: "vault-image" },
    { key: "position", label: vt("Vị trí ảnh"), type: "select", options: ["center", "top", "bottom"] },
    { key: "quote", label: vt("Câu ngắn overlay"), type: "text", placeholder: vt("Chậm lại một nhịp.") },
    { key: "caption", label: vt("Chú thích tông màu"), type: "text", placeholder: vt("Tông màu cảm hứng hôm nay · Xanh rừng") },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const sample = !c.src && !c.quote && !c.caption;
    const body = lifeCard(el, { title: str(c.title, vt("Cảm hứng thị giác")), icon: "image", type: vt("Ảnh cảm xúc"), sub: vt("Ảnh nền tạo không khí + một dòng ngắn"), cls: "pdw-lp-mood" });
    const frame = h(body, "div", "position:relative;border-radius:var(--pd-radius-sm);overflow:hidden;aspect-ratio:3/2");
    renderPhoto(frame, ctx.app, (c.src || "") as string, c.position as string | undefined, "teal", inst.id);
    const scrim = h(frame, "div", "position:absolute;inset:0;display:flex;align-items:flex-end;padding:16px", undefined, "pdw-photo-scrim pdw-photo-scrim--mood");
    const quote = sample ? vt("“Chậm lại một nhịp.”") : toText(c.quote || "");
    if (quote) h(scrim, "div", `color:#fff;font-family:${HEAD_FONT};font-size:16px;font-weight:600;font-style:italic;text-shadow:0 1px 8px rgba(0,0,0,.4)`, quote);
    const caption = sample ? vt("Tông màu cảm hứng hôm nay · Xanh rừng") : toText(c.caption || "");
    if (caption) h(body, "div", "font-size:11px;color:var(--pd-faint);margin-top:10px", caption);
  },
};

export const photoPackWidgets: WidgetDef[] = [
  photoFeaturedWidget,
  photoOfDayWidget,
  polaroidWidget,
  albumWidget,
  moodImageWidget,
];
