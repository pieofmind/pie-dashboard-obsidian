// RS (#3) — NỘI DUNG: 22 WidgetDef inline (builtin, KHÔNG gom theo chủ đề — Nguyên chốt tách cơ
// chế/nội dung thuần di chuyển) + helper CHỈ widget ở đây dùng + mảng builtinWidgets (22 core + 6
// pack). Hạ tầng chia sẻ import 1 chiều từ ../registry (runtime, y student-pack.ts).
import { prependSvgMarkup, setSvgMarkup } from "../svg-markup";
import { LIFE_DATA, lifeConfig } from "../data/life-data-spec";
import { guardUrl } from "../data/net-gate"; import { openNote, animPaused } from "../prefs";
import { App, MarkdownRenderer, setIcon, TFile } from "obsidian";
import type { WidgetDef } from "../registry";
import { deriveSourceTag, sampleDate, SOURCE_FIELD, hasBinding } from "../registry";
import { formatClock, modeSeconds, photoMode } from "./pomodoro";
import { planNewRecord, whyNoNewRecord } from "../data/new-record";
import { createRecordNoteSafe } from "../new-record-note";
import { AddRecordModal } from "../modals/add-record-modal";
import { renderPomodoroPhoto } from "./pomodoro-photo";
import { h as lh, icon as lifeIcon, lifeCard, str } from "./life-kit";
import { routineWidget } from "./routine-widget";
import { renderTodo } from "./todo-view";
import { linkAction } from "./link-action";
import { asArr, str as toText } from "../data/json-read";
import { navCardWidget } from "./nav-card";
import { integrationPackWidgets } from "./integration-pack";
import { collChrome, emptyRecords } from "./coll-chrome";
import { fullCalendarWidget } from "./calendar-widget";
import { customWidget } from "./custom-widget";
import { kpiTile, linkList, periodBars, periodRows, plainList, stickerTile, timetable } from "./workspace-render";
import { renderView } from "../views/render-view";
import { coverArt, escapeSvgText, markCoverHost } from "../views/cover-art";
import { CollectionItem, DataSourceDef } from "../data/source-types";
import { radarSeriesFromItems, autoRadarMax } from "../data/goal-radar-map";
import { loadBound } from "./bound-rows";
import { taskRowsFromItems, timetableRowsFromItems } from "../data/manual-data-migration";
import { quotePackWidgets } from "./quote-pack";
import { photoPackWidgets } from "./photo-pack";
import { timePackWidgets } from "./time-pack";
import { lifeToolsPackWidgets } from "./life-tools-pack"; import { searchBarWidget } from "./search-pack"; import { homePackWidgets } from "./home-pack"; import { homeToolWidgets } from "./home-tools";
import { lifeMediaPackWidgets } from "./life-media-pack";
import { lifeTrackerPackWidgets } from "./life-tracker-pack";
import { lifeMorePackWidgets } from "./life-more-pack";
import { dc3PackWidgets } from "./dc-3-pack";
import { metricChartWidgets } from "./metric-charts";
import { specialChartWidgets } from "./special-charts";
import { progressChartWidgets } from "./progress-charts";
import { hierarchyChartWidgets } from "./hierarchy-charts";
import { flowChartWidgets } from "./flow-charts";
import { restChartWidgets } from "./rest-charts";
import { statChartWidgets } from "./stat-charts";
import { dc6PackWidgets } from "./dc-6-pack";
import { chartPackWidgets } from "./chart-pack";
import { controlPack } from "./control-pack";
import { studentPackWidgets } from "./student-pack";
import { garminPackWidgets } from "./garmin-pack";
import { contractKpi, isLegacyKpi, kpiAccent } from "./kpi-chart";
import { COND_RULES_FIELD } from "./chart-contract";
import { statusTag } from "../views/property-renderers";
import { statusLevel } from "../data/status-scale";
import { mergeStaticKinds } from "./kind-merge";

/** Tiêu đề section — không bọc card. */
export const headingWidget: WidgetDef = {
  type: "heading",
  title: "Tiêu đề",
  icon: "heading",
  desc: "Tiêu đề section (eyebrow + tựa)",
  defaultSize: { w: 12, h: 1 },
  category: "personal",
  bare: true,
  fields: [
    { key: "eyebrow", label: "Eyebrow (nhãn nhỏ)", type: "text" },
    { key: "text", label: "Tiêu đề", type: "text" },
    { key: "icon", label: "Icon (kiểu section)", type: "icon-pick" },
    { key: "sourceTag", label: "Chip nguồn (vd type: course)", type: "text" },
  ],
  render(el, inst) {
    el.addClass("pdw", "pdw-heading");
    el.parentElement?.addClass("pd-heading-host"); // ô lưới chứa heading neo nội dung xuống đáy (CSS .pd-heading-host)
    const c = inst.config;
    const eyebrow = (c.eyebrow as string) || "";
    if (eyebrow) el.createDiv({ cls: "pdw-eyebrow", text: eyebrow });
    const icon = c.icon as string;
    const sourceTag = c.sourceTag as string;
    // Kiểu "section" (khớp mockup sec-h): icon + tựa uppercase + chip nguồn phải.
    if (icon || sourceTag) {
      el.addClass("pdw-heading--section");
      const row = el.createDiv({ cls: "pdw-sec-h" });
      if (icon) setIcon(row.createSpan({ cls: "pdw-sec-ic" }), icon);
      row.createSpan({ cls: "pdw-sec-title", text: (c.text as string) || "Tiêu đề" });
      if (sourceTag) {
        const src = row.createSpan({ cls: "pdw-sec-src mono" });
        setIcon(src.createSpan({ cls: "pdw-sec-src-ic" }), "database");
        src.createSpan({ text: String(sourceTag) });
      }
    } else {
      el.createEl("h2", { cls: "pdw-h2", text: (c.text as string) || "Tiêu đề" });
    }
  },
};

/** Ô chỉ số lớn (stat/KPI) — #34: chạy qua hợp đồng biểu đồ chung (kpi-chart.ts), trừ cấu hình cũ static/percent-done. */
export const kpiWidget: WidgetDef = {
  ...contractKpi,
  category: "business",
  render(el, inst, ctx) {
    const c = inst.config;
    if (!isLegacyKpi(c)) return contractKpi.render(el, inst, ctx);
    const accent = kpiAccent(c);
    el.setAttribute("data-accent", accent);
    const live = c.dataMode === "percent-done";
    const valueEl = kpiTile(el, { label: (c.label as string) || "Nhãn", value: live ? "…" : toText(c.value || "0"), trend: c.trend as string | undefined, accent });
    if (!live || !ctx.data) return;
    return loadBound(el, "kpi", c, ctx, (items, spec) => {
      const done = items.filter((i) => i.properties.done).length;
      const pct = items.length ? Math.round((done / items.length) * 100) : 0;
      valueEl.setText(items.length ? pct + "%" : "0%");
      const lvl = c.measure ? statusLevel(pct, spec.view.propStatus?.[toText(c.measure)]) : undefined;
      if (lvl) statusTag(valueEl.parentElement ?? el, lvl);
    });
  },
};

/** Ô ghi chú markdown (render nội dung trong config). */
export const markdownWidget: WidgetDef = {
  type: "markdown",
  title: "Ghi chú (Markdown)",
  icon: "pencil",
  desc: "Ô ghi chú markdown",
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  fields: [{ key: "content", label: "Nội dung (Markdown)", type: "textarea" }],
  render(el, inst, ctx) {
    el.addClass("pdw", "pdw-md", "markdown-rendered");
    const md =
      (inst.config.content as string) ||
      "*Ô ghi chú — nhập nội dung ở config.content*";
    void MarkdownRenderer.render(ctx.app, md, el, "", ctx.component);
  },
};

/** Nhúng một note bất kỳ. */
export const noteEmbedWidget: WidgetDef = {
  type: "note-embed",
  title: "Nhúng note",
  icon: "file-text",
  desc: "Nhúng một note bất kỳ",
  defaultSize: { w: 5, h: 5 },
  category: "personal",
  fields: [{ key: "target", label: "Tên note (vd TASKS)", type: "text" }],
  render(el, inst, ctx) {
    el.addClass("pdw", "pdw-embed", "markdown-rendered");
    const target = (inst.config.target as string) || "";
    if (!target) {
      el.createDiv({ cls: "pdw-empty", text: "Chưa chọn note (config.target)" });
      return;
    }
    void MarkdownRenderer.render(ctx.app, `![[${target}]]`, el, "", ctx.component);
  },
};

/** Resolve tên/đường dẫn ảnh trong vault → URL resource để nhét vào <img>. */


export function resolveVaultImage(app: App, src: string): string {
  const clean = src.replace(/^\[\[|\]\]$/g, "").trim();
  const linked = app.metadataCache.getFirstLinkpathDest(clean, "");
  if (linked) return app.vault.getResourcePath(linked);
  const byPath = app.vault.getAbstractFileByPath(clean);
  if (byPath instanceof TFile) return app.vault.getResourcePath(byPath);
  return guardUrl(src);
}

export function isUrl(src: string): boolean {
  return /^https?:\/\//.test(src);
}

export function renderAssetBackground(
  el: HTMLElement,
  app: App,
  c: Record<string, unknown>,
  cls: string,
  fallbackHue: string
): void {
  const src = (c.src || c.coverSrc || "") as string;
  const kind = c.kind || (src ? "image" : "gradient");
  if ((kind === "image" || kind === "url") && src) {
    const img = el.createEl("img", { cls });
    // Ảnh không có trong vault / URL chết → nền vẽ sẵn thay cho biểu tượng ảnh vỡ.
    img.onerror = () => {
      img.remove();
      prependSvgMarkup(el, coverArt((c.hue || c.tone || fallbackHue) as string, toText(c.title || cls)));
      markCoverHost(el);
    };
    img.src = kind === "url" || isUrl(src) ? src : resolveVaultImage(app, src);
    img.style.objectPosition = (c.position || c.coverPos || "center") as string;
  } else {
    setSvgMarkup(el, coverArt((c.hue || c.tone || fallbackHue) as string, toText(c.title || cls)));
    markCoverHost(el);
  }
}

export function runLinkAction(app: App, act: Exclude<ReturnType<typeof linkAction>, { kind: "none" }>): void {
  if (act.kind === "note") {
    openNote(app, act.value);
  } else if (act.kind === "command") {
    (app as unknown as { commands: { executeCommandById(id: string): boolean } }).commands.executeCommandById(act.value);
  } else {
    window.open(act.value, "_blank");
  }
}

export const bannerWidget: WidgetDef = {
  type: "banner",
  title: "Banner",
  icon: "panel-top",
  desc: "Ảnh/gradient ngang cho template",
  defaultSize: { w: 12, h: 2 },
  category: "personal",
  flush: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    { key: "subtitle", label: "Mô tả", type: "text" },
    { key: "kind", label: "Kiểu", type: "select", options: ["gradient", "image", "url"] },
    { key: "src", label: "Ảnh (vault / URL)", type: "vault-image" },
    { key: "position", label: "Vị trí ảnh", type: "select", options: ["center", "top", "bottom"] },
    { key: "tone", label: "Tông màu", type: "select", options: ["blue", "amber", "green", "red", "slate", "teal", "pink"], group: "style" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-banner");
    el.setAttribute("data-tone", (c.tone as string) || "blue");
    renderAssetBackground(el.createDiv({ cls: "pdw-banner-media" }), ctx.app, c, "pdw-banner-img", "blue");
    const copy = el.createDiv({ cls: "pdw-banner-copy" });
    if (c.subtitle) copy.createDiv({ cls: "pdw-banner-sub", text: c.subtitle as string });
    copy.createEl("h1", { cls: "pdw-banner-title", text: (c.title as string) || "Dashboard" });
  },
};

export const imageWidget: WidgetDef = {
  type: "image",
  title: "Ảnh",
  icon: "image",
  desc: "Ảnh vault/URL hoặc gradient placeholder",
  defaultSize: { w: 3, h: 3 },
  category: "personal",
  flush: true,
  fields: [
    { key: "title", label: "Nhãn", type: "text" },
    { key: "kind", label: "Kiểu", type: "select", options: ["gradient", "image", "url"] },
    { key: "src", label: "Ảnh (vault / URL)", type: "vault-image" },
    { key: "position", label: "Vị trí ảnh", type: "select", options: ["center", "top", "bottom"] },
    { key: "hue", label: "Màu gradient", type: "select", options: ["blue", "amber", "green", "red", "slate", "teal", "pink"], group: "style" },
    { key: "tileLabel", label: "Tile: nhãn header (icon+chữ trên ô)", type: "text" },
    { key: "tileIcon", label: "Tile: icon header", type: "icon-pick" },
    { key: "footer", label: "Tile: chân (vd New page)", type: "text" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-image");
    // Chế độ "tile" (khớp mockup): header icon+nhãn TRÊN ô ảnh bo góc + footer mờ.
    if (c.tileLabel) {
      el.addClass("pdw-image--tile");
      const head = el.createDiv({ cls: "pdw-image-tilehead" });
      if (c.tileIcon) setIcon(head.createSpan({ cls: "pdw-image-tilehead-ic" }), toText(c.tileIcon));
      head.createSpan({ text: toText(c.tileLabel) });
      const media = el.createDiv({ cls: "pdw-image-tilemedia" });
      renderAssetBackground(media, ctx.app, c, "pdw-image-img", "amber");
      if (c.footer) {
        const foot = el.createDiv({ cls: "pdw-image-tilefoot" });
        setIcon(foot.createSpan({ cls: "pdw-image-tilefoot-ic" }), "plus");
        foot.createSpan({ text: toText(c.footer) });
      }
      return;
    }
    renderAssetBackground(el, ctx.app, c, "pdw-image-img", "amber");
    if (c.title) el.createSpan({ cls: "pd-chip pd-chip-onphoto pdw-image-label", text: c.title as string });
  },
};

function parseAssetItems(input: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(input)) return input.filter((item) => item && typeof item === "object") as Array<Record<string, unknown>>;
  if (typeof input !== "string" || !input.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(input);
    return asArr(parsed).filter((item) => item && typeof item === "object") as Array<Record<string, unknown>>;
  } catch {
    return [];
  }
}

export const collageWidget: WidgetDef = {
  type: "collage",
  title: "Collage",
  icon: "images",
  desc: "Bộ ảnh/sticker trang trí từ vault/URL hoặc gradient",
  defaultSize: { w: 3, h: 5 },
  category: "personal",
  flush: true,
  fields: [
    { key: "title", label: "Nhãn", type: "text" },
    {
      key: "items",
      label: "Các mảnh ghép",
      type: "media-items",
      itemFields: [
        { key: "label", label: "Nhãn", type: "text" },
        { key: "src", label: "Ảnh", type: "vault-image" },
        { key: "hue", label: "Tông màu", type: "hue" },
      ],
    },
    { key: "tone", label: "Tông màu", type: "select", options: ["blue", "amber", "green", "red", "slate", "teal", "pink"], group: "style" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-collage");
    el.setAttribute("data-tone", (c.tone as string) || "pink");
    const items = parseAssetItems(c.items);
    const defaults: Array<Record<string, unknown>> = ["pink", "amber", "green", "teal", "red", "slate"].map((hue, i) => ({
      title: `${(c.title as string) || "piece"} ${i + 1}`,
      hue,
    }));
    (items.length ? items : defaults).slice(0, 8).forEach((item, i) => {
      const piece = el.createDiv({ cls: "pdw-collage-piece" });
      piece.setAttribute("data-i", String(i));
      renderAssetBackground(piece, ctx.app, item, "pdw-collage-img", toText(item.hue || c.tone || "pink"));
      if (item.label || item.title) piece.createSpan({ cls: "pdw-collage-label", text: String(item.label || item.title) });
    });
  },
};

export const stickerWidget: WidgetDef = {
  type: "sticker",
  title: "Sticker",
  icon: "badge",
  desc: "Sticker/icon trang trí nhỏ",
  defaultSize: { w: 2, h: 2 },
  category: "personal",
  fields: [
    { key: "label", label: "Nhãn", type: "text" },
    { key: "icon", label: "Icon", type: "icon-pick" },
    { key: "kind", label: "Kiểu", type: "select", options: ["icon", "image", "url", "gradient"] },
    { key: "src", label: "Ảnh (vault / URL)", type: "vault-image" },
    { key: "tone", label: "Tông màu", type: "select", options: ["blue", "amber", "green", "red", "slate", "teal", "pink"], group: "style" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.setAttribute("data-tone", (c.tone as string) || "amber");
    const kind = c.kind || (c.src ? "image" : "icon");
    const media = (kind === "image" || kind === "url") && c.src ? (host: HTMLElement) => renderAssetBackground(host, ctx.app, c, "pdw-sticker-img", "amber") : undefined;
    stickerTile(el, c, media);
  },
};

export const decorColumnWidget: WidgetDef = {
  type: "decor-column",
  title: "Decor column",
  icon: "panel-right",
  desc: "Cột sticker/ảnh trang trí cho dashboard cá nhân",
  defaultSize: { w: 2, h: 8 },
  category: "personal",
  flush: true,
  fields: [
    { key: "title", label: "Nhãn", type: "text" },
    {
      key: "items",
      label: "Các ô trang trí",
      type: "media-items",
      itemFields: [
        { key: "label", label: "Nhãn", type: "text" },
        { key: "icon", label: "Icon", type: "icon" },
        { key: "src", label: "Ảnh", type: "vault-image" },
        { key: "tone", label: "Tông màu", type: "hue" },
      ],
    },
    { key: "tone", label: "Tông màu", type: "select", options: ["blue", "amber", "green", "red", "slate", "teal", "pink"], group: "style" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-decorcol");
    el.setAttribute("data-tone", (c.tone as string) || "green");
    if (c.title) el.createDiv({ cls: "pdw-decorcol-title", text: c.title as string });
    const items = parseAssetItems(c.items);
    const defaults = [
      { label: "Study", icon: "graduation-cap", tone: "green" },
      { label: "Focus", icon: "timer", tone: "amber" },
      { label: "Notes", icon: "book-open", tone: "teal" },
      { label: "Mood", icon: "sparkles", tone: "pink" },
    ];
    (items.length ? items : defaults).slice(0, 10).forEach((item, i) => {
      const cell = el.createDiv({ cls: "pdw-decorcol-cell" });
      cell.setAttribute("data-i", String(i));
      if (item.src) {
        renderAssetBackground(cell, ctx.app, item, "pdw-decorcol-img", toText(item.tone || c.tone || "green"));
      } else {
        const icon = cell.createDiv({ cls: "pdw-decorcol-icon" });
        setIcon(icon, toText(item.icon || "sparkles"));
        if (item.label) cell.createSpan({ cls: "pdw-decorcol-label", text: toText(item.label) });
      }
    });
  },
};

export const linkListWidget: WidgetDef = {
  type: "link-list",
  title: "Link list",
  icon: "list-plus",
  desc: "Nhóm shortcut / quick add",
  defaultSize: { w: 3, h: 3 },
  category: "business",
  // Bản gọn (rail): ô cao cố định làm danh sách dài bị cắt + hiện thanh cuộn → co theo nội dung.
  hugContent: (c) => c.compact === true || c.rail === true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    { key: "items", label: "Các mục", type: "link-items" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    let raw = asArr(c.items);
    if (typeof c.items === "string") {
      try {
        const parsed: unknown = JSON.parse(c.items);
        if (Array.isArray(parsed)) raw = asArr(parsed);
      } catch {
        raw = [];
      }
    }
    // S14.3 — bấm item chạy hành động (mở note / lệnh / URL). Không có hành động → chỉ hiển thị.
    const KIND: Record<string, string> = { note: "note", command: "cmd", url: "url" };
    const rows = raw.map((entry) => {
      const it = entry as Record<string, unknown>;
      const act = linkAction(it);
      return {
        label: toText(it.label || it.text || "Link"),
        icon: toText(it.icon || "arrow-up-right"),
        desc: toText(it.desc || (act.kind === "none" ? "" : act.value)),
        kind: KIND[act.kind] || "",
        onClick: act.kind === "none" ? undefined : () => runLinkAction(ctx.app, act),
      };
    });
    linkList(el, c, rows, c.compact === true || c.rail === true);
  },
};

/** Tiêu đề card kiểu .wc-t prototype: icon accent + chữ. */
function titleWithIcon(host: HTMLElement, cls: string, text: string, iconName: string): void {
  const t = host.createDiv({ cls });
  setIcon(t.createSpan({ cls: "pdw-sec-ic" }), iconName);
  t.createSpan({ text });
}

/** Thực thi hành động item — nơi DUY NHẤT chạm Obsidian API (logic phân giải ở link-action, đã test). */

/** 5 câu mẫu của prototype (wQuote/QUOTES) — hiện khi chưa cấu hình câu riêng. */
const SAMPLE_QUOTES: Array<[string, string]> = [
  ["Bắt đầu từ đâu cũng được, miễn là bắt đầu hôm nay.", "Nhắc nhở"],
  ["Kỷ luật là chiếc cầu nối giữa mục tiêu và thành quả.", "Khẳng định"],
  ["Mỗi ngày một chút, rồi sẽ thành rất nhiều.", "Thói quen"],
  ["Bạn không cần hoàn hảo, chỉ cần đều đặn.", "Động lực"],
  ["Hãy tử tế với chính mình — tiến bộ cần thời gian.", "Chăm sóc"],
];

export const quoteWidget: WidgetDef = {
  type: "quote",
  title: "Quote",
  icon: "quote",
  desc: "Trích dẫn / affirmation",
  defaultSize: { w: 4, h: 2 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: "Tiêu đề", type: "text" }, 
    { key: "text", label: "Quote", type: "textarea" },
    { key: "by", label: "Nguồn", type: "text" },
  ],
  render(el, inst) {
    const c = inst.config;
    const list: Array<[string, string]> = c.text ? [[toText(c.text), toText(c.by || "")]] : SAMPLE_QUOTES;
    const now = new Date();
    // "đổi mỗi ngày": câu khởi đầu theo ngày trong năm.
    let idx = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000) % list.length;
    const body = lifeCard(el, { title: str(c.title, "Trích dẫn động lực"), icon: "quote", type: "Trích dẫn", sub: "Câu nói truyền cảm hứng, đổi mỗi ngày", cls: "pdw-lp-quote" });
    const box = lh(body, "div", "background:var(--pd-card-2);border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);padding:18px 18px 16px;position:relative");
    const mark = lifeIcon(lh(box, "div", "color:var(--pd-accent);opacity:.5;margin-bottom:6px"), "quote", 22);
    mark.querySelector("svg")?.setAttribute("fill", "currentColor");
    mark.querySelector("svg")?.setAttribute("stroke", "none");
    const text = lh(box, "div", "font-size:15px;font-weight:600;line-height:1.55;font-family:var(--pd-head-font,inherit)");
    const by = lh(box, "div", "font-size:11px;color:var(--pd-muted);margin-top:10px");
    const paint = () => {
      const [q, a] = list[idx];
      text.setText(q);
      by.setText(a ? `— ${a}` : "");
      by.style.display = a ? "" : "none";
    };
    paint();
    if (list.length > 1) {
      const next = lh(body, "button", "font:inherit;font-size:12.5px;font-weight:600;padding:9px 16px;border-radius:var(--pd-radius-sm);border:1px solid var(--pd-card-border);background:transparent;color:var(--pd-muted);cursor:pointer;height:auto;box-shadow:none;margin-top:12px;width:100%", "↻ Câu khác");
      next.onclick = () => {
        idx = (idx + 1) % list.length;
        paint();
      };
    }
  },
};

/* E5d — nhãn + phân số kỳ cho progressRows (gộp vào card đồng hồ, khớp mockup sb-clock-box). */
const CLOCK_PERIOD_LABELS: Record<string, string> = { year: "Year", month: "Month", week: "Week", day: "Day" };
function clockPeriodFraction(key: string, d: Date): number {
  const dayF = (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400;
  if (key === "day") return dayF;
  if (key === "week") return (((d.getDay() + 6) % 7) + dayF) / 7;
  if (key === "month") {
    const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return (d.getDate() - 1 + dayF) / dim;
  }
  const y = d.getFullYear();
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const doy = (d.getTime() - new Date(y, 0, 0).getTime()) / 86400000;
  return doy / (leap ? 366 : 365);
}

/** Toạ độ trên vòng tròn (0° = 12 giờ) — polar() của prototype. */
function clockPolar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}
const VI_WEEKDAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** Hộp đồng hồ của Student Life OS (.sb-clock-box): KHÔNG có tiêu đề card — chỉ mặt kim, giờ số, ngày, thanh kỳ. */
function sloClockBody(el: HTMLElement): HTMLElement {
  el.addClass("pdw", "pdw-lp", "pdw-lp-clock");
  return lh(el, "div", "display:flex;flex-direction:column", undefined, "pdw-lp-body");
}

export const clockWidget: WidgetDef = {
  type: "clock",
  title: "Đồng hồ",
  icon: "clock",
  desc: "Đồng hồ — digital hoặc mặt analog + ngày thật",
  defaultSize: { w: 3, h: 2 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: "Tiêu đề", type: "text" }, 
    { key: "label", label: "Nhãn (thay ngày, chế độ digital)", type: "text" },
    { key: "analog", label: "Mặt kim (analog)", type: "select", options: ["false", "true"] },
    { key: "progressRows", label: "Thanh tiến độ kỳ (year,month,week)", type: "text", placeholder: "year,month,week" },
  ],
  render(el, inst) {
    const c = inst.config;
    // Cột rail: digital gọn + thanh kỳ (wClockRail của gallery Workspace); bật analog → hộp đồng hồ
    // của "Pie Dashboard - Student Life OS.html" (.sb-clock: mặt kim 92px + giờ số + ngày).
    const rail = c.rail === true || c.rail === "true";
    const analog = c.analog === true || c.analog === "true";
    const sloFace = rail && analog;
    const body = sloFace
      ? sloClockBody(el)
      : rail
      ? lifeCard(el, { title: str(c.title, "Đồng hồ"), icon: "clock", type: "Đồng hồ", sub: "", cls: "pdw-lp-clock" })
      : analog
      ? lifeCard(el, { title: "Đồng hồ kim", icon: "clock", type: "Đồng hồ kim", sub: "Mặt kim quay theo thời gian thực", cls: "pdw-lp-clock" })
      : lifeCard(el, { title: "Đồng hồ", icon: "clock", type: "Đồng hồ số", sub: "Giờ hệ thống cập nhật theo giây", cls: "pdw-lp-clock" });
    let hands: { h: SVGElement; m: SVGElement; s: SVGElement } | null = null;
    let digT: Text | null = null;
    let digS: HTMLElement | null = null;
    let digD: HTMLElement | null = null;
    let faceHands: { h: HTMLElement; m: HTMLElement; s: HTMLElement } | null = null;
    if (sloFace) {
      const wrap = lh(body, "div", "display:flex;flex-direction:column;align-items:center;gap:8px;padding:6px 0");
      const face = lh(wrap, "div", "position:relative;flex:0 0 auto;box-sizing:border-box;width:92px;height:92px;border-radius:50%;border:1.5px solid var(--pd-card-border)");
      for (let i = 0; i < 12; i++) {
        const q = i % 3 === 0;
        lh(face, "div", `position:absolute;left:50%;top:4px;width:1.5px;height:${q ? 9 : 6}px;background:var(--pd-${q ? "muted" : "faint"});transform-origin:50% 42px;transform:rotate(${i * 30}deg)`);
      }
      const hand = (w: number, len: number, color: string) =>
        lh(face, "div", `position:absolute;left:50%;bottom:50%;width:${w}px;height:${len}px;margin-left:${-w / 2}px;transform-origin:50% 100%;border-radius:99px;background:${color}`);
      faceHands = { h: hand(3, 26, "var(--pd-text)"), m: hand(2, 34, "var(--pd-text)"), s: hand(1, 38, "var(--pd-accent)") };
      lh(face, "div", "position:absolute;left:50%;top:50%;width:6px;height:6px;border-radius:50%;background:var(--pd-accent);transform:translate(-50%,-50%)");
      const digi = lh(wrap, "div", "font-size:17px;font-weight:700;letter-spacing:.02em;text-align:center;line-height:1.2", undefined, "pdw-lp-mono");
      digT = activeDocument.createTextNode("--:--:--");
      digi.appendChild(digT);
      digD = lh(wrap, "div", "font-size:11px;color:var(--pd-muted);text-align:center;margin-top:1px;white-space:nowrap");
    } else if (analog) {
      const wrap = lh(body, "div", "display:flex;justify-content:center;padding:4px 0");
      const svg = wrap.createSvg("svg", { attr: { viewBox: "0 0 160 160" } });
      svg.addClass("pd-u-svg-158");
      svg.createSvg("circle", { attr: { cx: 80, cy: 80, r: 74, fill: "none", stroke: "var(--pd-hair)", "stroke-width": 2 } });
      for (let i = 0; i < 12; i++) {
        const [x1, y1] = clockPolar(80, 80, 66, i * 30);
        const [x2, y2] = clockPolar(80, 80, 58, i * 30);
        svg.createSvg("line", { attr: { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1), stroke: "var(--pd-faint)", "stroke-width": i % 3 === 0 ? 2.5 : 1 } });
      }
      const hand = (y1: number, y2: number, color: string, w: number) =>
        svg.createSvg("line", { attr: { x1: 80, y1, x2: 80, y2, stroke: color, "stroke-width": w, "stroke-linecap": "round" } });
      hands = { h: hand(80, 42, "var(--pd-text)", 4.5), m: hand(80, 26, "var(--pd-text)", 3), s: hand(88, 22, "var(--pd-accent)", 1.6) };
      svg.createSvg("circle", { attr: { cx: 80, cy: 80, r: 4, fill: "var(--pd-accent)" } });
    } else if (rail) {
      const wrap = lh(body, "div", "text-align:center;padding:4px 0 12px;border-bottom:1px solid var(--pd-hair);margin-bottom:12px");
      const big = lh(wrap, "div", "font-size:34px;font-weight:700;letter-spacing:-1px;line-height:1.2", undefined, "pdw-lp-mono");
      digT = activeDocument.createTextNode("--:--");
      big.appendChild(digT);
      digD = lh(wrap, "div", "font-size:11px;color:var(--pd-muted)");
    } else {
      const wrap = lh(body, "div", "text-align:center;padding:8px 0");
      const big = lh(wrap, "div", "font-size:52px;font-weight:800;letter-spacing:-1px;line-height:1", undefined, "pdw-lp-mono");
      digT = activeDocument.createTextNode("--:--");
      big.appendChild(digT);
      digS = lh(big, "span", "font-size:22px;color:var(--pd-muted)", ":--");
      digD = lh(wrap, "div", "font-size:12.5px;color:var(--pd-muted);margin-top:10px");
    }

    // E5d — progressRows opt-in: gộp thanh Year/Month/Week vào cùng card đồng hồ (mockup sb-clock-box).
    const progKeys = toText(c.progressRows || (rail ? "year,month,week" : ""))
      .split(",")
      .map((s: string) => s.trim().toLowerCase())
      .filter((k: string) => k in CLOCK_PERIOD_LABELS);
    const progRows = !progKeys.length
      ? []
      : sloFace
      ? periodBars(lh(body, "div", "display:flex;flex-direction:column;gap:9px;margin-top:6px"), progKeys)
      : periodRows(body.createDiv({ cls: "pdw-clock-prog" }), progKeys);

    const pad = (n: number) => String(n).padStart(2, "0");
    const tick = () => {
      const d = new Date();
      if (hands) {
        const sec = d.getSeconds() + d.getMilliseconds() / 1000;
        const min = d.getMinutes() + sec / 60;
        const hr = (d.getHours() % 12) + min / 60;
        hands.h.setAttribute("transform", `rotate(${hr * 30} 80 80)`);
        hands.m.setAttribute("transform", `rotate(${min * 6} 80 80)`);
        hands.s.setAttribute("transform", `rotate(${sec * 6} 80 80)`);
      } else {
        if (faceHands) {
          // tick() của prototype: kim giờ = h*30 + phút*0.5, kim phút = phút*6, kim giây = giây*6.
          faceHands.h.style.transform = `rotate(${(d.getHours() % 12) * 30 + d.getMinutes() * 0.5}deg)`;
          faceHands.m.style.transform = `rotate(${d.getMinutes() * 6}deg)`;
          faceHands.s.style.transform = `rotate(${d.getSeconds() * 6}deg)`;
        }
        digT!.textContent = pad(d.getHours()) + ":" + pad(d.getMinutes()) + (faceHands ? ":" + pad(d.getSeconds()) : "");
        digS?.setText(":" + pad(d.getSeconds()));
        // Ngày THẬT hôm nay, live theo tick — nhãn cấu hình thay dòng ngày nếu có.
        digD!.setText((c.label as string) || (rail ? `${VI_WEEKDAYS[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}` : `${VI_WEEKDAYS[d.getDay()]}, ${d.getDate()} tháng ${d.getMonth() + 1} ${d.getFullYear()}`));
      }
      progRows.forEach(({ key, fill, pct: lbl }) => {
        const pct = Math.min(100, Math.max(0, clockPeriodFraction(key, d) * 100));
        fill.style.width = pct.toFixed(1) + "%";
        lbl.setText(`${Math.floor(pct)}%`);
      });
    };
    tick();
    const id = window.setInterval(() => animPaused(el) || tick(), hands ? 200 : 1000);
    return () => window.clearInterval(id);
  },
};

/** Card dự án có cover (ảnh vault/URL hoặc art theo hue) + progress. */
export const coverCardWidget: WidgetDef = {
  type: "cover-card",
  title: "Card dự án (cover)",
  icon: "image",
  desc: "Card dự án có cover + progress",
  defaultSize: { w: 2, h: 3 },
  category: "personal",
  flush: true,
  fields: [
    { key: "title", label: "Tên dự án", type: "text" },
    { key: "sub", label: "Mô tả (vd 8/12 việc · P1)", type: "text" },
    { key: "progress", label: "Tiến độ (0-100)", type: "number" },
    { key: "status", label: "Nhãn góc (vd Active)", type: "text" },
    { key: "coverKind", label: "Kiểu cover", type: "select", options: ["gradient", "image", "url", "none"] },
    { key: "coverSrc", label: "Ảnh (vault / URL)", type: "vault-image" },
    { key: "coverPos", label: "Vị trí ảnh", type: "select", options: ["center", "top", "bottom"] },
    { key: "hue", label: "Màu gradient", type: "select", options: ["blue", "amber", "green", "red", "slate", "teal"], group: "style" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-cover");
    el.setAttribute("data-hue", (c.hue as string) || "blue");
    const coverSrc = c.coverSrc as string;
    const kind = (c.coverKind || (coverSrc ? "image" : "gradient")) as string;
    if (kind !== "none") {
      const cover = el.createDiv({ cls: "pdw-cover-art" });
      if ((kind === "image" || kind === "url") && coverSrc) {
        const img = cover.createEl("img", { cls: "pdw-cover-img" });
        img.onerror = () => {
          img.remove();
          prependSvgMarkup(cover, coverArt((c.hue as string) || "blue", inst.id));
          markCoverHost(cover);
        };
        img.src = kind === "url" ? coverSrc : resolveVaultImage(ctx.app, coverSrc);
        if (c.coverPos) img.style.objectPosition = c.coverPos as string;
      } else {
        setSvgMarkup(cover, coverArt((c.hue as string) || "blue", inst.id));
        markCoverHost(cover);
      }
      if (c.status) cover.createSpan({ cls: "pd-chip pd-chip-onphoto", text: c.status as string });
    }
    const body = el.createDiv({ cls: "pdw-cover-body" });
    body.createDiv({ cls: "pdw-cover-title", text: (c.title as string) || "Dự án" });
    body.createDiv({ cls: "pdw-cover-sub", text: (c.sub as string) || "" });
    const p = Math.max(0, Math.min(100, Number(c.progress) || 0));
    body.createDiv({ cls: "pdw-cover-bar" }).createEl("i", { attr: { style: `width:${p}%` } });
  },
};

/** Đồng hồ tập trung (Pomodoro) — vòng đếm ngược chạy thật (wPomodoro của gallery Personal Life). */
export const pomodoroWidget: WidgetDef = {
  type: "pomodoro",
  title: "Tập trung (Pomodoro)",
  icon: "timer",
  desc: "Đồng hồ tập trung",
  defaultSize: { w: 3, h: 3 },
  category: "personal",
  // Có ảnh → kiểu Student Life OS, card tự lo padding (flush). Ảnh trên: co theo nội dung; ảnh phủ kín: lấp đầy ô.
  hugContent: (c) => photoMode(c) !== "full",
  shell: (c) => (photoMode(c) === "none" ? "standard" : "flush"),
  fields: [{ key: "title", label: "Tiêu đề", type: "text" }, 
    { key: "time", label: "Phút làm việc (Pomodoro)", type: "text", placeholder: "25:00" },
    { key: "bg", label: "Ảnh (vault hoặc URL) — bật kiểu có ảnh + 3 chế độ", type: "vault-image" },
    { key: "photoStyle", label: "Kiểu ảnh", type: "select", options: ["top", "full"], optionLabels: { top: "Ảnh ở trên", full: "Ảnh phủ kín thẻ" } },
    { key: "shortMin", label: "Phút nghỉ ngắn (kiểu có ảnh)", type: "number", placeholder: "5" },
    { key: "longMin", label: "Phút nghỉ dài (kiểu có ảnh)", type: "number", placeholder: "15" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const mode = photoMode(c);
    if (mode !== "none") {
      const bg = String(c.bg).trim();
      const url = isUrl(bg) ? bg : resolveVaultImage(ctx.app, bg);
      // resolveVaultImage trả nguyên chuỗi khi không thấy file → dùng nền cover-art thay ảnh vỡ.
      return renderPomodoroPhoto(el, c, isUrl(bg) || url !== bg ? url : null, inst.id, mode);
    }
    // S14.1 — pomodoro CHẠY THẬT. State trong closure; tick setInterval, cleanup trả về từ render().
    const total = modeSeconds("focus", c);
    let remaining = total;
    let running = false;
    let timer: number | null = null;
    const body = lifeCard(el, { title: str(c.title, "Pomodoro"), icon: "timer", type: "Hẹn giờ tập trung", sub: `Đồng hồ ${Math.round(total / 60)} phút — bấm để chạy thật`, cls: "pdw-lp-pomo" });
    const wrap = lh(body, "div", "display:flex;flex-direction:column;align-items:center;gap:16px");
    const C = 2 * Math.PI * 66;
    const svg = wrap.createSvg("svg", { attr: { viewBox: "0 0 160 160" } });
    svg.addClass("pd-u-svg-150");
    svg.createSvg("circle", { attr: { cx: 80, cy: 80, r: 66, fill: "none", stroke: "var(--pd-hair)", "stroke-width": 10 } });
    const arc = svg.createSvg("circle", { attr: { cx: 80, cy: 80, r: 66, fill: "none", stroke: "var(--pd-accent)", "stroke-width": 10, "stroke-linecap": "round", transform: "rotate(-90 80 80)", "stroke-dasharray": C.toFixed(1), "stroke-dashoffset": 0 } });
    const t = svg.createSvg("text", { attr: { x: 80, y: 86, "text-anchor": "middle", "font-size": 34, "font-weight": 800, "font-family": "var(--font-mono)", fill: "var(--pd-text)" } });
    svg.createSvg("text", { attr: { x: 80, y: 106, "text-anchor": "middle", "font-size": 10, fill: "var(--pd-muted)" } }).setText("tập trung");
    const row = lh(wrap, "div", "display:flex;gap:9px");
    const startBtn = lh(row, "button", "font:inherit;font-size:12.5px;font-weight:600;padding:9px 18px;border-radius:var(--pd-radius-sm);border:none;background:var(--pd-accent);color:#fff;cursor:pointer;height:auto", "Bắt đầu");
    const resetBtn = lh(row, "button", "font:inherit;font-size:12.5px;font-weight:600;padding:9px 16px;border-radius:var(--pd-radius-sm);border:1px solid var(--pd-card-border);background:transparent;color:var(--pd-muted);cursor:pointer;height:auto;box-shadow:none", "Đặt lại");

    const stopTimer = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };
    const paint = () => {
      t.setText(formatClock(remaining));
      arc.setAttribute("stroke-dashoffset", (C * (1 - remaining / total)).toFixed(1));
    };
    const tick = () => {
      remaining -= 1;
      if (remaining <= 0) {
        remaining = 0;
        running = false;
        stopTimer();
        startBtn.setText("Bắt đầu");
      }
      paint();
    };
    startBtn.onclick = () => {
      if (running) {
        running = false;
        stopTimer();
        startBtn.setText("Tiếp tục");
      } else {
        if (remaining <= 0) remaining = total; // hết giờ → bấm lần nữa = bắt đầu lại
        running = true;
        stopTimer();
        timer = window.setInterval(tick, 1000);
        startBtn.setText("Tạm dừng");
      }
      paint();
    };
    resetBtn.onclick = () => {
      stopTimer();
      running = false;
      remaining = total;
      startBtn.setText("Bắt đầu");
      paint();
    };
    paint();

    // Widget bị gỡ / dashboard re-render → dừng interval (AD: mọi timer/listener cleanup từ render()).
    return () => stopTimer();
  },
};

/** Lịch 4 chế độ xem (Tháng/Tuần/Ngày/Danh sách) — thân ở calendar-widget.ts. */
export const calendarWidget: WidgetDef = { ...fullCalendarWidget };

/** Lịch tuần — khối thời gian (Giờ × Thứ). */
export const timetableWidget: WidgetDef = {
  type: "timetable",
  // #48 — vẽ từng bản ghi của Entity đã Bind: nhóm Bản ghi của bộ đổi (như life-bills).
  switchGroup: "records",
  title: "Lịch tuần (khối thời gian)",
  icon: "calendar-range",
  defaultSize: { w: 12, h: 4 },
  category: "business",
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    // S27 — icon section + chip nhãn (đồng bộ collection/academic-calendar) — header tự render TRONG card.
    { key: "icon", label: "Icon (đầu tiêu đề)", type: "icon-pick" },
    { key: "sourceTag", label: "Chip nhãn (vd weekly)", type: "text" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    if (!c.collectionId) return timetable(el, c);
    // #40 — giờ × thứ đọc từ bảng markdown; thứ + màu ô vẫn ở widget.
    const days = Array.isArray(c.days) && c.days.length ? (c.days as string[]) : ["Hai", "Ba", "Tư", "Năm", "Sáu"];
    return loadBound(el, "timetable", c, ctx, (items) => {
      el.empty();
      timetable(el, { ...c, days, rows: timetableRowsFromItems(items, c) });
    }, { fallbackView: "table" });
  },
};

/** Dải hero gradient (eyebrow + tiêu đề + meta). */
export const heroWidget: WidgetDef = {
  type: "hero",
  title: "Hero",
  icon: "panel-top",
  defaultSize: { w: 12, h: 2 },
  category: "personal",
  bare: true,
  flush: true,
  render(el, inst) {
    const c = inst.config;
    el.addClass("pdw", "pdw-hero");
    if (c.eyebrow) el.createDiv({ cls: "pdw-hero-eyebrow", text: c.eyebrow as string });
    el.createEl("h1", { cls: "pdw-hero-title", text: (c.title as string) || "Xin chào" });
    const meta = el.createDiv({ cls: "pdw-hero-meta" });
    ((c.meta || []) as Array<Record<string, unknown>>).forEach((m) => {
      const s = meta.createSpan({ cls: "pdw-hero-metaitem" });
      s.appendText(((m.label as string) || "") + " ");
      s.createEl("b", { text: toText(m.value ?? "") });
    });
  },
};

/** Ô thao tác nhanh (icon + nhãn). */
export const quickActionWidget: WidgetDef = {
  type: "quick-action",
  title: "Thao tác nhanh",
  icon: "zap",
  desc: "Ô thao tác nhanh (mảng màu + icon)",
  defaultSize: { w: 3, h: 2 },
  category: "business",
  flush: true,
  fields: [
    { key: "label", label: "Nhãn", type: "text" },
    { key: "sub", label: "Mô tả phụ", type: "text" },
    { key: "icon", label: "Icon (vd plus)", type: "icon-pick" },
    { key: "hue", label: "Màu", type: "select", options: ["blue", "amber", "green", "red", "slate", "teal"], group: "style" },
  ],
  render(el, inst) {
    const c = inst.config;
    el.addClass("pdw", "pdw-qa");
    el.setAttribute("data-hue", (c.hue as string) || "blue");
    const top = el.createDiv({ cls: "pdw-qa-top" });
    const ic = top.createDiv({ cls: "pdw-qa-ic" });
    setIcon(ic, (c.icon as string) || "plus");
    const t = el.createDiv({ cls: "pdw-qa-txt" });
    t.createDiv({ cls: "pdw-qa-label", text: (c.label as string) || "Thao tác" });
    if (c.sub) t.createDiv({ cls: "pdw-qa-sub", text: c.sub as string });
  },
};

/** Radar N trục (SVG). Fill dùng màu chart riêng, chấm đỉnh, 4 ring, nhãn mono. */
export const radarWidget: WidgetDef = {
  type: "radar",
  title: "Radar",
  icon: "hexagon",
  defaultSize: { w: 4, h: 4 },
  hugContent: true,
  category: "data",
  switchGroup: "special",
  data: LIFE_DATA.radar.cap,
  fields: [
    { key: "title", label: "Tiêu đề (kiểu section)", type: "text", placeholder: "Wheel of Life" },
    // S14.20 — trước đây 2 ô JSON RIÊNG `axes`/`values` phải tự khớp độ dài, gõ lệch chart vẽ sai
    // lặng lẽ. Nay 1 field pair-items ghi ngược ra ĐÚNG 2 key `axes`/`values` mà render() bên dưới
    // đang đọc (render KHÔNG bị sửa). `key` ở đây chỉ là định danh field trên form — trình sửa
    // renderPairItemsField() đọc/ghi thẳng vào 2 key config "axes"/"values", không dùng field.key.
    {
      key: "axes",
      label: "Các trục",
      type: "pair-items",
      itemFields: [
        { key: "axis", label: "Tên trục", type: "text" },
        { key: "value", label: "Giá trị", type: "number" },
      ],
    },
    { key: "max", label: "Giá trị tối đa (để trống = tự suy: 0-10 → 10)", type: "number", placeholder: "10" },
    { key: "chartColor", label: "Màu chart (mặc định var(--pd-chart))", type: "text", group: "style" },
    { key: "footer", label: "Chân (vd Powered by ChartBase)", type: "text" },
    SOURCE_FIELD,
  ],
  render(el, inst, ctx) {
    // #48 — property giá trị nằm ở Ô dữ liệu (Chỉ số); lifeConfig đọc ra lại `valueProp` cho phần vẽ.
    const c = lifeConfig("radar", inst.config);
    const body = lifeCard(el, {
      title: c.title ? toText(c.title) : "Bản đồ kỹ năng",
      icon: "radar",
      type: "Skill radar",
      sub: c.title ? "" : "Tự đánh giá năng lực đa chiều theo thời gian",
      cls: "pdw-lp-radar",
    });
    // Mặc định accent (giữ nguyên radar dashboard cũ); template student truyền var(--pd-chart).
    const chartColor = (c.chartColor as string) || "var(--pd-accent)";
    const wrap = lh(body, "div", "display:flex;flex-direction:column");

    // S23.1 — phần vẽ SVG tách thành paint(axes, vals), KHÔNG đụng công thức chuẩn hoá thang gốc
    // (R * Math.max(0, Math.min(max, v)) / max) — đây là chỗ DUY NHẤT chia thang. Hình học + style
    // theo wSkillRadar (gallery Personal Life); `prev` = chuỗi "6 tháng trước" chỉ có ở số mẫu.
    const paint = (axes: string[], vals: number[], prev?: number[]) => {
      // S32 (#3) — `max` khai tay thắng; để trống thì tự suy TRẦN từ chính vals (0-10 → 10).
      const max = Number(c.max) > 0 ? Number(c.max) : autoRadarMax(vals);
      const n = axes.length;
      const cx = 140, cy = 125, R = 90;
      const pt = (i: number, r: number): [number, number] => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
      };
      const ring = (f: number) => axes.map((_, i) => pt(i, R * f).map((x) => x.toFixed(1)).join(",")).join(" ");
      const grid = [0.25, 0.5, 0.75, 1].map((f) => `<polygon points="${ring(f)}" fill="none" stroke="var(--pd-hair)" stroke-width="1"/>`).join("");
      const spokes = axes.map((_, i) => { const [x, y] = pt(i, R); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--pd-hair)" stroke-width="1"/>`; }).join("");
      const series = (values: number[], color: string) => {
        const p = values.map((v, i) => pt(i, (R * Math.max(0, Math.min(max, v))) / max));
        return `<polygon points="${p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" fill="${color}" fill-opacity="0.16" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>` +
          p.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="${color}"/>`).join("");
      };
      const labels = axes.map((a, i) => { const [x, y] = pt(i, R + 18); return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="10" fill="var(--pd-muted)">${escapeSvgText(String(a))}</text>`; }).join("");
      const safeColor = escapeSvgText(chartColor);
      setSvgMarkup(wrap, `<svg viewBox="0 0 280 250" aria-label="Radar" style="width:100%;height:236px;overflow:visible">${grid}${spokes}${prev ? series(prev, "var(--pd-t3)") : ""}${series(vals, safeColor)}${labels}</svg>`);
      if (prev) {
        const legend = lh(wrap, "div", "display:flex;gap:16px;justify-content:center;font-size:11px;color:var(--pd-muted);margin-top:2px");
        [["Hiện tại", safeColor], ["6 tháng trước", "var(--pd-t3)"]].forEach(([label, color]) => {
          const it = legend.createSpan();
          lh(it, "i", `display:inline-block;width:9px;height:9px;border-radius:calc(2 * var(--pd-ru));background:${color};margin-right:5px`);
          it.appendText(label);
        });
      }
    };

    if (c.footer) {
      const foot = body.createDiv({ cls: "pdw-radar-foot" });
      setIcon(foot.createSpan({ cls: "pdw-radar-foot-ic" }), "zap");
      foot.createSpan({ text: toText(c.footer) });
    }

    // Số mẫu = wSkillRadar của prototype (thang 0-100).
    const DEFAULT_AXES = ["Lập trình", "Thiết kế", "Giao tiếp", "Ngoại ngữ", "Lãnh đạo", "Phân tích"];
    const DEFAULT_VALS = [85, 60, 70, 55, 50, 75];
    const DEFAULT_PREV = [70, 45, 55, 40, 35, 60];

    // S23.1 (AC3) — 3 nhánh, ĐÚNG thứ tự reminder-events: JSON tĩnh có giá trị thắng trước
    // (back-compat) → chưa cấu hình nguồn → DEFAULT → mới tới bind (đảo thứ tự là widget cũ có
    // axes/values bị nguồn ghi đè, vỡ dashboard đang chạy).
    if (Array.isArray(c.axes) && c.axes.length) {
      paint(c.axes as string[], (Array.isArray(c.values) ? c.values : []) as number[]);
      return;
    }
    if (!ctx.data || !hasBinding(c)) {
      paint(DEFAULT_AXES, DEFAULT_VALS, DEFAULT_PREV);
      return;
    }
    const valueProp = toText(c.valueProp || "").trim() || "score";
    return loadBound(wrap, "radar", c, ctx, (items) => {
      // S23.1 (AC6, AD-12 R14): item thiếu valueProp → radarSeriesFromItems() đã bỏ qua.
      const series = radarSeriesFromItems(items, valueProp);
      // Đã gắn nguồn mà chưa có note nào có valueProp → trạng thái trống (không vẽ số mẫu giả).
      if (!series.axes.length) {
        lh(wrap, "div", "font-size:12px;color:var(--pd-muted);padding:18px 0;text-align:center", `Chưa có note nào có property "${valueProp}"`);
        return;
      }
      paint(series.axes, series.values);
    });
  },
};

/** Danh sách (mini to-do / nhắc / sự kiện); bật checkbox → giao diện wTodo (renderTodo). */
export const listWidget: WidgetDef = {
  type: "list",
  title: "Danh sách",
  icon: "list",
  defaultSize: { w: 4, h: 4 },
  // Chỉ giao diện todo (wTodo) co theo nội dung; danh sách thường giữ chiều cao người dùng kéo.
  hugContent: (c) => c.checkbox === true || c.checkbox === "true",
  category: "personal",
  render(el, inst) {
    const c = inst.config;
    if (c.checkbox === true || c.checkbox === "true") return renderTodo(el, c);
    return plainList(el, c);
  },
};

/** Bảng việc (rows + chip ưu tiên/trạng thái). */
export const taskTableWidget: WidgetDef = {
  type: "task-table",
  // #48 — vẽ từng bản ghi của Entity đã Bind: nhóm Bản ghi của bộ đổi (như life-bills).
  switchGroup: "records",
  title: "Bảng việc",
  icon: "table",
  defaultSize: { w: 8, h: 4 },
  category: "business",
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-tt");
    if (c.title) titleWithIcon(el, "pdw-tt-title", c.title as string, "table");
    const cols = (c.columns as string[] | undefined) || ["Việc", "Dự án", "Ưu tiên", "Trạng thái", "Hạn"];
    const wrap = el.createDiv({ cls: "pdw-tt-wrap" });
    // #40 — đã Bind (bảng markdown) thì đọc bản ghi; chưa thì vẽ `rows` nhập tay như cũ.
    if (c.collectionId) return loadBound(wrap, "task-table", c, ctx, (items) => paintTaskRows(wrap, cols, taskRowsFromItems(items)), { fallbackView: "table" });
    paintTaskRows(wrap, cols, (c.rows as Record<string, string>[] | undefined) || []);
  },
};

function paintTaskRows(wrap: HTMLElement, cols: string[], rows: Record<string, string>[]): void {
    wrap.empty();
    const tbl = wrap.createEl("table", { cls: "pdw-tt-table" });
    const trh = tbl.createEl("thead").createEl("tr");
    cols.forEach((col) => trh.createEl("th", { text: col }));
    const tb = tbl.createEl("tbody");
    rows.forEach((r) => {
      const tr = tb.createEl("tr");
      tr.createEl("td", { text: r.task || "", cls: "t" });
      tr.createEl("td", { text: r.project || "" });
      const pc = tr.createEl("td");
      if (r.priority) pc.createSpan({ cls: "pd-chip pd-chip-" + (r.priorityColor || "blue"), text: r.priority });
      const sc = tr.createEl("td");
      if (r.status) sc.createSpan({ cls: "pd-chip pd-chip-" + (r.statusColor || "blue"), text: r.status });
      tr.createEl("td", { text: r.due || "", cls: "num" });
    });
}

function collectionSamples(c: Record<string, unknown>, kind: DataSourceDef["kind"]): CollectionItem[] {
  const raw = asArr(c.sampleItems);
  const generatedHues = new Set(["blue", "amber", "green", "red", "slate", "teal", "pink"]);
  return raw.map((entry, i) => {
    const item = entry as Record<string, unknown>;
    const props: Record<string, unknown> = { ...((item.properties as Record<string, unknown> | undefined) || {}) };
    if (item.status !== undefined && props.status === undefined) props.status = item.status;
    const cover = generatedHues.has(item.cover as string) ? undefined : item.cover;
    if (cover !== undefined && props.cover === undefined) props.cover = cover;
    if (item.dueOffset !== undefined && props.due === undefined) props.due = sampleDate(Number(item.dueOffset));
    return {
      id: `sample-${i}-${(item.title as string) || "item"}`,
      sourceKind: kind,
      title: (item.title as string) || `Sample ${i + 1}`,
      properties: props,
      tags: (item.tags as string[] | undefined) || [],
      links: [],
      cover: (cover || props.cover) as string | undefined,
      date: (props.due || props.date) as string | undefined,
      status: (item.status || props.status) as string | undefined,
    };
  });
}

/** Chữ của giá trị property: mảng nối phẩy y String() cũ, còn lại qua toText(). */
const propText = (v: unknown): string => (Array.isArray(v) ? v.join(",") : toText(v));

function quickFilterValue(it: CollectionItem, prop: string | undefined): string {
  if (!prop || prop === "status") return String(it.status || "");
  if (prop === "title") return it.title;
  return propText(it.properties[prop] ?? "");
}

function applyCollectionQuickFilters(
  items: CollectionItem[],
  searchText: string,
  filterProp: string | undefined,
  filterValue: string
): CollectionItem[] {
  let out = items;
  const q = searchText.trim().toLowerCase();
  if (q) {
    out = out.filter((it) => {
      if (it.title.toLowerCase().includes(q)) return true;
      if ((it.status || "").toLowerCase().includes(q)) return true;
      return Object.values(it.properties).some((value) => propText(value ?? "").toLowerCase().includes(q));
    });
  }
  if (filterValue) {
    out = out.filter((it) => quickFilterValue(it, filterProp) === filterValue);
  }
  return out;
}

/** Collection — 1 nguồn vault → view reusable. Dữ liệu SỐNG. */
export const collectionWidget: WidgetDef = {
  type: "collection",
  title: "Collection (dữ liệu sống)",
  icon: "database",
  desc: "1 nguồn vault → list / table / gallery / board / timeline, cập nhật theo vault",
  defaultSize: { w: 4, h: 5 },
  category: "data",
  switchGroup: "records",
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    // S26 — render() ĐÃ đọc c.icon + c.sourceTag cho header (icon section + chip nguồn), nhưng
    // trước đây KHÔNG có ô config → chỉ template seed set được, user dựng tay không set được
    // (Nguyên hỏi 2026-07-24: "bảng em tạo course k có icon còn mẫu thì có?"). Thêm ô để set.
    { key: "icon", label: "Icon (đầu tiêu đề)", type: "icon-pick" },
    { key: "sourceTag", label: "Chip nguồn — để trống là tự lấy từ Entity", type: "text" },
    SOURCE_FIELD,
    { key: "titleProp", label: "Thuộc tính tiêu đề (tuỳ chọn)", type: "property-suggest" },
    { key: "visibleProps", label: "Thuộc tính hiển thị", type: "property-multi-suggest", placeholder: "status,due,owner" },
    { key: "propLabels", label: "Đặt tên cột (vd amount:Số tiền, phân cách phẩy)", type: "text", placeholder: "amount:Số tiền, kind:Loại" },
    { key: "propTypes", label: "Kiểu thuộc tính (JSON)", type: "textarea", hideWhenUnbound: true },
    { key: "statusProp", label: "Thuộc tính trạng thái (tuỳ chọn)", type: "property-suggest" },
    { key: "coverProp", label: "Ảnh cover", type: "property-suggest", forView: ["gallery"] },
    { key: "dateProp", label: "Ngày", type: "property-suggest", forView: ["calendar"] },
    { key: "groupProp", label: "Nhóm", type: "property-suggest", forView: ["board"] },
    { key: "cardSize", label: "Cỡ gallery card", type: "select", options: ["compact", "cozy", "large"], group: "style", forView: ["gallery"] },
    { key: "columns", label: "Số cột gallery cố định (opt-in)", type: "number", group: "style", forView: ["gallery"] },
    { key: "showProps", label: "Hiện thuộc tính trên card", type: "toggle" },
    { ...COND_RULES_FIELD, forView: ["table"] },
    { key: "limit", label: "Giới hạn số mục", type: "number", group: "sort" },
  ],
  render(el, inst, ctx) {
    el.addClass("pdw", "pdw-collection");
    const c = inst.config;
    if (!ctx.data) {
      el.createDiv({ cls: "pdw-empty", text: "Data service chưa sẵn sàng" });
      return;
    }
    // Entity không còn → khung lỗi ngay, trước khi dựng header/tabs. Khung UI dựng khi đã biết nguồn + View (onBound).
    let show: (items: CollectionItem[]) => void = () => {};
    return loadBound(el, "collection", c, ctx, (items) => show(items), {
      onBound: ({ source, view }) => {
      const viewType = view.view;
      const samples = collectionSamples(c, source.kind);
      // AD-3 — dữ liệu mẫu CHỈ cho widget chưa gắn nguồn. Đã gắn mà rỗng thì nói trống (xem renderFiltered).
      const bound = !!hasBinding(c);
      // ADR-0009 — Bản ghi mới là một note: cột đang hiện thành property để trống sẵn.
      const plan = planNewRecord(source, [view.statusProp, view.groupProp, view.dateProp, ...(view.visibleProps ?? [])].filter((x): x is string => !!x));
      const addRecord = plan
        ? () => new AddRecordModal(ctx.app, plan, (title) => void createRecordNoteSafe(ctx.app, plan, title)).open()
        : undefined;

      // Search/filter là transient state (AD-2): sống trong closure, không persist qua updateConfig.
      const statusProp = view.statusProp || view.groupProp || "status";
      let searchText = "";
      let filterValue = "";
      let lastItems: CollectionItem[] = [];

      // Header + toolbar + chân nguồn theo thiết kế Workspace (wCollTable…) — dựng ở coll-chrome.ts.
      const hideTools = c.hideTools === true || c.hideTools === "true";
      // Tiêu đề luôn kèm icon như card() prototype: chưa chọn icon → icon theo kiểu view.
      const VIEW_ICON: Record<string, string> = { list: "list", table: "table", gallery: "layout-grid", calendar: "calendar-days", board: "kanban", timeline: "git-commit-vertical" };
      const secIcon = (c.icon as string) || VIEW_ICON[viewType] || "database";
      // S26c — chip nguồn tự suy từ Entity qua deriveSourceTag() dùng chung; gõ tay là override.
      const secTag = (c.sourceTag as string) || deriveSourceTag(source);
      const ch = collChrome(el, {
        title: (c.title as string) || "",
        icon: secIcon,
        viewType,
        sourceTag: String(secTag || ""),
        sub: c.sub as string | undefined,
        hideTools,
        onSearch: (t) => {
          searchText = t;
          renderFiltered(lastItems);
        },
        onSwitchView: (v) => ctx.updateConfig?.({ view: v }),
        onAddRecord: bound ? addRecord : undefined,
      });
      const body = ch.body;

      // Tab bar giả lập (visual-only, KHÔNG có logic tab thật) — khớp mockup Task-Manager.
      const tabs = asArr(c.tabs);
      if (tabs.length) {
        const tabBar = createDiv({ cls: "pdw-coll-tabs" });
        tabs.forEach((tabItem, i) => {
          const t = tabItem as Record<string, unknown>;
          const tab = tabBar.createSpan({ cls: "pdw-coll-tab" + (i === 0 ? " on" : "") });
          if (t.icon) setIcon(tab.createSpan({ cls: "pdw-coll-tab-ic" }), toText(t.icon));
          tab.createSpan({ text: toText(t.label ?? t) });
        });
        body.parentElement?.insertBefore(tabBar, body);
      }

      body.createDiv({ cls: "pdw-empty", text: "Đang tải…" });

      const renderFiltered = (items: CollectionItem[]) => {
        lastItems = items;
        const filtered = applyCollectionQuickFilters(items, searchText, statusProp, filterValue);
        const values = Array.from(
          new Set(items.map((it) => quickFilterValue(it, statusProp)).filter((v) => v && v.trim()))
        ).sort((a, b) => a.localeCompare(b));
        const options = ["", ...values];
        const current = options.includes(filterValue) ? filterValue : "";
        const index = Math.max(0, options.indexOf(current));
        ch.setFilter(current || "Tất cả", () => {
          filterValue = options[(index + 1) % options.length] || "";
          renderFiltered(lastItems);
        });
        ch.setCount(items.length);
        body.empty();
        if (bound && !items.length) emptyRecords(body, whyNoNewRecord(source), addRecord);
        else renderView(body, filtered.length ? filtered : items.length ? [] : samples, view, ctx.app);
      };

        // Chưa gắn nguồn → mẫu của prototype; đã gắn mà rỗng → renderFiltered lo trạng thái trống.
        show = (items) => renderFiltered(items.length || bound ? items : samples);
        return body; // lỗi tải vẽ trong thân, giữ nguyên header (không rơi về samples)
      },
    });
  },
};

/** Placeholder giữ lại cho test/khung trống. */
export const placeholderWidget: WidgetDef = {
  type: "placeholder",
  title: "Ô mẫu",
  icon: "square-dashed",
  defaultSize: { w: 3, h: 2 },
  category: "personal",
  render(el, inst) {
    el.addClass("pdw", "pdw-placeholder");
    el.createDiv({ cls: "pdw-placeholder-label", text: (inst.config.label as string) || "Ô mẫu" });
    el.createDiv({ cls: "pdw-placeholder-sub", text: `${inst.w}×${inst.h}` });
  },
};

/** Tất cả widget mặc định. */
// #31 — Kiểu tĩnh trùng nhau gộp về một Kiểu mỗi nhóm (ô Kiểu dáng), xem widgets/kind-merge.ts.
export const builtinWidgets: WidgetDef[] = mergeStaticKinds([
  bannerWidget,
  navCardWidget,
  heroWidget,
  headingWidget,
  kpiWidget,
  imageWidget,
  collageWidget,
  stickerWidget,
  decorColumnWidget,
  linkListWidget,
  quoteWidget,
  routineWidget,
  clockWidget,
  coverCardWidget,
  quickActionWidget,
  radarWidget,
  listWidget,
  taskTableWidget,
  markdownWidget,
  customWidget,
  noteEmbedWidget,
  pomodoroWidget,
  timetableWidget,
  calendarWidget,
  collectionWidget,
  placeholderWidget,
  ...quotePackWidgets,
  ...photoPackWidgets,
  ...timePackWidgets,
  ...chartPackWidgets,
  ...controlPack,
  ...studentPackWidgets,
  ...lifeTrackerPackWidgets,
  ...lifeMorePackWidgets,
  ...dc3PackWidgets,
  ...metricChartWidgets,
  ...specialChartWidgets,
  ...progressChartWidgets,
  ...hierarchyChartWidgets,
  ...flowChartWidgets,
  ...restChartWidgets,
  ...statChartWidgets,
  ...dc6PackWidgets,
  ...lifeToolsPackWidgets, searchBarWidget, ...homePackWidgets, ...homeToolWidgets,
  ...lifeMediaPackWidgets,
  ...garminPackWidgets,
  ...integrationPackWidgets,
]);

