import { setSvgMarkup } from "../svg-markup";
import { App, TFile } from "obsidian";
import { guardUrl } from "../data/net-gate";
import type { WidgetDef } from "../registry";
import { coverArt, markCoverHost } from "../views/cover-art";
import { toLocalYmd } from "../data/local-date";
import { calcPress } from "./calc-eval";
import { h, icon, lifeCard, mono, num, str } from "./life-kit";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

/* ============================================================
   Life tools pack — 4 widget tiện ích (Personal Life)
   Nguồn thiết kế: docs/design-handoff/Pie Dashboard - Widget
   Gallery (Personal Life).html — wCounter/wCalc/wMapEmbed/wSocial.
   ============================================================ */

const INSET = "var(--pd-card-2)";

/** U1. Bộ đếm nhanh — số đếm lưu trong config widget, tuỳ chọn tự về 0 mỗi ngày. */
export const counterWidget: WidgetDef = {
  type: "life-counter",
  title: vt("Bộ đếm nhanh"),
  icon: "plus",
  desc: vt("Nút +/− đếm bất cứ thứ gì hằng ngày"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "label", label: vt("Đếm gì"), type: "text", placeholder: vt("Ly nước hôm nay") },
    { key: "hint", label: vt("Dòng nhắc dưới"), type: "text", placeholder: vt("Mục tiêu 8 ly · giữ đủ nước nhé!") },
    { key: "count", label: vt("Giá trị hiện tại"), type: "number" },
    { key: "resetDaily", label: vt("Tự về 0 mỗi ngày"), type: "toggle" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const today = toLocalYmd(new Date());
    const stale = (c.resetDaily === true || c.resetDaily === "true") && c.countDate && c.countDate !== today;
    let count = stale ? 0 : Math.max(0, Math.floor(num(c.count, c.count === undefined ? 6 : 0)));
    const body = lifeCard(el, { title: str(c.title, vt("Bộ đếm nhanh")), icon: "plus", type: vt("Bộ đếm"), sub: vt("Nút +/− đếm bất cứ thứ gì hằng ngày"), cls: "pdw-lp-counter" });
    const wrap = h(body, "div", "display:flex;flex-direction:column;align-items:center;gap:14px;padding:8px 0");
    h(wrap, "div", "font-size:12px;color:var(--pd-muted)", str(c.label, vt("Ly nước hôm nay")));
    const row = h(wrap, "div", "display:flex;align-items:center;gap:20px");
    const minus = h(row, "button", `width:44px;height:44px;border-radius:99px;border:1px solid var(--pd-card-border);background:${INSET};color:var(--pd-text);font-size:22px;cursor:pointer;display:grid;place-items:center`, "−");
    const value = mono(h(row, "div", "font-size:44px;font-weight:800;min-width:64px;text-align:center", String(count)));
    const plus = h(row, "button", "width:44px;height:44px;border-radius:99px;border:none;background:var(--pd-accent);color:#fff;font-size:22px;cursor:pointer;display:grid;place-items:center", "+");
    h(wrap, "div", "font-size:11px;color:var(--pd-faint)", str(c.hint, vt("Mục tiêu 8 ly · giữ đủ nước nhé!")));
    const bump = (d: number) => {
      count = Math.max(0, count + d);
      value.setText(String(count));
      ctx.updateConfig?.({ count, countDate: today });
    };
    minus.setAttribute("aria-label", vt("Giảm"));
    plus.setAttribute("aria-label", vt("Tăng"));
    minus.onclick = () => bump(-1);
    plus.onclick = () => bump(1);
  },
};

/** U2. Máy tính bỏ túi — tính thật, không eval (calc-eval.ts). */
export const calculatorWidget: WidgetDef = {
  type: "life-calculator",
  title: vt("Máy tính"),
  icon: "calculator",
  desc: vt("Máy tính bỏ túi hoạt động thật"),
  defaultSize: { w: 4, h: 5 },
  category: "personal",
  hugContent: true,
  render(el) {
    const body = lifeCard(el, { title: vt("Máy tính"), icon: "calculator", type: vt("Máy tính"), sub: vt("Máy tính bỏ túi hoạt động thật"), cls: "pdw-lp-calc" });
    let display = "0";
    const screen = mono(h(body, "div", `text-align:right;font-size:28px;font-weight:800;padding:10px 12px;background:${INSET};border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);margin-bottom:10px;overflow:hidden;white-space:nowrap`, "0"));
    const grid = h(body, "div", "display:grid;grid-template-columns:repeat(4,1fr);gap:7px");
    const keys = [["C", "⌫", "%", "÷"], ["7", "8", "9", "×"], ["4", "5", "6", "−"], ["1", "2", "3", "+"], ["0", ".", "="]];
    for (const k of keys.flat()) {
      const op = ["÷", "×", "−", "+", "="].includes(k);
      const fn = ["C", "⌫", "%"].includes(k);
      const bg = k === "=" ? "var(--pd-accent)" : op ? "color-mix(in srgb,var(--pd-accent) 14%,transparent)" : fn ? INSET : "var(--pd-card-2)";
      const fg = k === "=" ? "#fff" : op ? "var(--pd-accent)" : "var(--pd-text)";
      const btn = h(grid, "button", `grid-column:span ${k === "0" ? 2 : 1};padding:13px 0;border-radius:var(--pd-radius-sm);border:1px solid var(--pd-card-border);cursor:pointer;font:inherit;font-size:15px;font-weight:600;font-family:var(--font-mono);background:${bg};color:${fg};height:auto`, k);
      btn.onclick = () => {
        display = calcPress(display, k);
        screen.setText(display);
      };
    }
  },
};

/** U3. Bản đồ nhúng Google Maps theo địa điểm (gửi địa điểm tới Google). */
export const mapEmbedWidget: WidgetDef = {
  type: "life-map",
  title: vt("Bản đồ"),
  icon: "map",
  desc: vt("Bản đồ nhúng định vị nhanh địa điểm (Google Maps — địa điểm được gửi tới Google)"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "query", label: vt("Địa điểm"), type: "text", placeholder: "Hoan Kiem Lake Hanoi" },
    { key: "zoom", label: vt("Độ phóng (1-20)"), type: "number" },
    { key: "caption", label: vt("Chú thích"), type: "text", placeholder: vt("Hồ Hoàn Kiếm, Hà Nội") },
  ],
  render(el, inst) {
    const c = inst.config;
    const body = lifeCard(el, { title: str(c.title, vt("Bản đồ")), icon: "map", type: "Google Maps", sub: vt("Bản đồ nhúng định vị nhanh địa điểm"), cls: "pdw-lp-map" });
    const query = str(c.query, "Hoan Kiem Lake Hanoi");
    const zoom = Math.min(20, Math.max(1, Math.round(num(c.zoom, 13))));
    const mapUrl = guardUrl(`https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=${zoom}&output=embed`);
    if (!mapUrl) return void h(body, "div", "font-size:12px;color:var(--pd-muted);padding:8px").setText(vt("Chế độ riêng tư đang bật — không tải bản đồ."));
    const frame = h(body, "iframe", "width:100%;height:190px;border:0;border-radius:var(--pd-radius-sm);filter:var(--pd-img-filter)");
    frame.setAttribute("src", mapUrl);
    frame.setAttribute("loading", "lazy");
    frame.setAttribute("referrerpolicy", "no-referrer-when-downgrade");
    const cap = h(body, "div", "display:flex;align-items:center;gap:6px;font-size:11px;color:var(--pd-muted);margin-top:10px");
    icon(cap, "map");
    cap.appendText(str(c.caption, c.query ? query : vt("Hồ Hoàn Kiếm, Hà Nội")));
  },
};

function resolveImage(app: App, src: string): string {
  if (/^https?:\/\//.test(src)) return src;
  const clean = src.replace(/^\[\[|\]\]$/g, "").trim();
  const linked = app.metadataCache.getFirstLinkpathDest(clean, "");
  if (linked) return app.vault.getResourcePath(linked);
  const byPath = app.vault.getAbstractFileByPath(clean);
  return byPath instanceof TFile ? app.vault.getResourcePath(byPath) : src;
}

function parseImages(input: unknown): string[] {
  let raw: unknown = input;
  if (typeof input === "string") {
    try {
      raw = JSON.parse(input);
    } catch {
      raw = [];
    }
  }
  return Array.isArray(raw)
    ? raw.map((r) => (r && typeof r === "object" ? toText((r as Record<string, unknown>).src).trim() : "")).filter(Boolean)
    : [];
}

const SOCIAL_HEIGHTS = [130, 96, 112, 150, 104, 120];
const SOCIAL_HUES = ["teal", "green", "blue", "amber", "slate", "pink"];

/** F3. Bảng cảm hứng — lưới masonry 3 cột từ ảnh vault/URL; thiếu ảnh → nền gradient. */
export const socialFeedWidget: WidgetDef = {
  type: "life-social",
  title: vt("Bảng cảm hứng"),
  icon: "image",
  desc: vt("Lưới ảnh vision board (ảnh vault hoặc URL)"),
  defaultSize: { w: 4, h: 5 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    {
      key: "images",
      label: vt("Ảnh"),
      type: "media-items",
      itemFields: [{ key: "src", label: vt("Ảnh"), type: "vault-image" }],
    },
    { key: "caption", label: vt("Chú thích"), type: "text", placeholder: vt("Bảng cảm hứng từ Pinterest / Instagram") },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const body = lifeCard(el, { title: str(c.title, vt("Bảng cảm hứng")), icon: "image", type: vt("Mạng xã hội"), sub: vt("Lưới ảnh vision board từ mạng xã hội"), cls: "pdw-lp-social" });
    const images = parseImages(c.images);
    const cells = images.length ? images : Array.from({ length: 6 }, () => "");
    const cols = h(body, "div", "columns:3;column-gap:8px");
    cells.forEach((src, i) => {
      const cell = h(cols, "div", `break-inside:avoid;margin-bottom:8px;border-radius:var(--pd-radius-sm);overflow:hidden;height:${SOCIAL_HEIGHTS[i % SOCIAL_HEIGHTS.length]}px`);
      const fallback = () => {
        cell.empty();
        setSvgMarkup(cell, coverArt(SOCIAL_HUES[i % SOCIAL_HUES.length], `${inst.id}-${i}`));
        // .pdw-cover-svg là absolute/inset:0 theo khối định vị gần nhất (= cả card) → ép nằm trong ô.
        cell.querySelector("svg")?.addClass("pd-u-svg-cover");
        markCoverHost(cell);
      };
      if (!src) return fallback();
      const img = h(cell, "img", "width:100%;height:100%;object-fit:cover;filter:var(--pd-img-filter)");
      img.setAttribute("alt", "");
      img.setAttribute("loading", "lazy");
      img.onerror = fallback;
      img.src = resolveImage(ctx.app, src);
    });
    const cap = h(body, "div", "display:flex;align-items:center;gap:6px;font-size:11px;color:var(--pd-muted);margin-top:6px");
    icon(cap, "image");
    cap.appendText(str(c.caption, vt("Bảng cảm hứng từ Pinterest / Instagram")));
  },
};

export const lifeToolsPackWidgets: WidgetDef[] = [counterWidget, calculatorWidget, mapEmbedWidget, socialFeedWidget];
