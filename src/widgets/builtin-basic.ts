// Widget nội dung cơ bản: tiêu đề, KPI, markdown, ghi chú nhúng, hero, nút nhanh, trích dẫn, ô mẫu — tách từ builtin-widgets.ts (thuần di chuyển).
import { MarkdownRenderer, setIcon } from "obsidian";
import type { WidgetDef } from "../registry";
import { h as lh, icon as lifeIcon, lifeCard, str } from "./life-kit";
import { str as toText } from "../data/json-read";
import { kpiTile } from "./workspace-render";
import { loadBound } from "./bound-rows";
import { contractKpi, isLegacyKpi, kpiAccent } from "./kpi-chart";
import { statusTag } from "../views/property-renderers";
import { statusLevel } from "../data/status-scale";
import { vt } from "../i18n";

/** Tiêu đề section — không bọc card. */
export const headingWidget: WidgetDef = {
  type: "heading",
  title: vt("Tiêu đề"),
  icon: "heading",
  desc: vt("Tiêu đề section (eyebrow + tựa)"),
  defaultSize: { w: 12, h: 1 },
  category: "personal",
  bare: true,
  fields: [
    { key: "eyebrow", label: vt("Eyebrow (nhãn nhỏ)"), type: "text" },
    { key: "text", label: vt("Tiêu đề"), type: "text" },
    { key: "icon", label: vt("Icon (kiểu section)"), type: "icon-pick" },
    { key: "sourceTag", label: vt("Chip nguồn (vd type: course)"), type: "text" },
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
      row.createSpan({ cls: "pdw-sec-title", text: (c.text as string) || vt("Tiêu đề") });
      if (sourceTag) {
        const src = row.createSpan({ cls: "pdw-sec-src mono" });
        setIcon(src.createSpan({ cls: "pdw-sec-src-ic" }), "database");
        src.createSpan({ text: String(sourceTag) });
      }
    } else {
      el.createEl("h2", { cls: "pdw-h2", text: (c.text as string) || vt("Tiêu đề") });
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
    const valueEl = kpiTile(el, { label: (c.label as string) || vt("Nhãn"), value: live ? "…" : toText(c.value || "0"), trend: c.trend as string | undefined, accent });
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
  title: vt("Ghi chú (Markdown)"),
  icon: "pencil",
  desc: vt("Ô ghi chú markdown"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  fields: [{ key: "content", label: vt("Nội dung (Markdown)"), type: "textarea" }],
  render(el, inst, ctx) {
    el.addClass("pdw", "pdw-md", "markdown-rendered");
    const md =
      (inst.config.content as string) ||
      vt("*Ô ghi chú — nhập nội dung ở config.content*");
    void MarkdownRenderer.render(ctx.app, md, el, "", ctx.component);
  },
};

/** Nhúng một note bất kỳ. */
export const noteEmbedWidget: WidgetDef = {
  type: "note-embed",
  title: vt("Nhúng note"),
  icon: "file-text",
  desc: vt("Nhúng một note bất kỳ"),
  defaultSize: { w: 5, h: 5 },
  category: "personal",
  fields: [{ key: "target", label: vt("Tên note (vd TASKS)"), type: "text" }],
  render(el, inst, ctx) {
    el.addClass("pdw", "pdw-embed", "markdown-rendered");
    const target = (inst.config.target as string) || "";
    if (!target) {
      el.createDiv({ cls: "pdw-empty", text: vt("Chưa chọn note (config.target)") });
      return;
    }
    void MarkdownRenderer.render(ctx.app, `![[${target}]]`, el, "", ctx.component);
  },
};

/** Resolve tên/đường dẫn ảnh trong vault → URL resource để nhét vào <img>. */

/** 5 câu mẫu của prototype (wQuote/QUOTES) — hiện khi chưa cấu hình câu riêng. */
const SAMPLE_QUOTES: Array<[string, string]> = [
  [vt("Bắt đầu từ đâu cũng được, miễn là bắt đầu hôm nay."), vt("Nhắc nhở")],
  [vt("Kỷ luật là chiếc cầu nối giữa mục tiêu và thành quả."), vt("Khẳng định")],
  [vt("Mỗi ngày một chút, rồi sẽ thành rất nhiều."), vt("Thói quen")],
  [vt("Bạn không cần hoàn hảo, chỉ cần đều đặn."), vt("Động lực")],
  [vt("Hãy tử tế với chính mình — tiến bộ cần thời gian."), vt("Chăm sóc")],
];

export const quoteWidget: WidgetDef = {
  type: "quote",
  title: "Quote",
  icon: "quote",
  desc: vt("Trích dẫn / affirmation"),
  defaultSize: { w: 4, h: 2 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "text", label: "Quote", type: "textarea" },
    { key: "by", label: vt("Nguồn"), type: "text" },
  ],
  render(el, inst) {
    const c = inst.config;
    const list: Array<[string, string]> = c.text ? [[toText(c.text), toText(c.by || "")]] : SAMPLE_QUOTES;
    const now = new Date();
    // "đổi mỗi ngày": câu khởi đầu theo ngày trong năm.
    let idx = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000) % list.length;
    const body = lifeCard(el, { title: str(c.title, vt("Trích dẫn động lực")), icon: "quote", type: vt("Trích dẫn"), sub: vt("Câu nói truyền cảm hứng, đổi mỗi ngày"), cls: "pdw-lp-quote" });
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
      const next = lh(body, "button", "font:inherit;font-size:12.5px;font-weight:600;padding:9px 16px;border-radius:var(--pd-radius-sm);border:1px solid var(--pd-card-border);background:transparent;color:var(--pd-muted);cursor:pointer;height:auto;box-shadow:none;margin-top:12px;width:100%", vt("↻ Câu khác"));
      next.onclick = () => {
        idx = (idx + 1) % list.length;
        paint();
      };
    }
  },
};

/* E5d — nhãn + phân số kỳ cho progressRows (gộp vào card đồng hồ, khớp mockup sb-clock-box). */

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
    el.createEl("h1", { cls: "pdw-hero-title", text: (c.title as string) || vt("Xin chào") });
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
  title: vt("Thao tác nhanh"),
  icon: "zap",
  desc: vt("Ô thao tác nhanh (mảng màu + icon)"),
  defaultSize: { w: 3, h: 2 },
  category: "business",
  flush: true,
  fields: [
    { key: "label", label: vt("Nhãn"), type: "text" },
    { key: "sub", label: vt("Mô tả phụ"), type: "text" },
    { key: "icon", label: vt("Icon (vd plus)"), type: "icon-pick" },
    { key: "hue", label: vt("Màu"), type: "select", options: ["blue", "amber", "green", "red", "slate", "teal"], group: "style" },
  ],
  render(el, inst) {
    const c = inst.config;
    el.addClass("pdw", "pdw-qa");
    el.setAttribute("data-hue", (c.hue as string) || "blue");
    const top = el.createDiv({ cls: "pdw-qa-top" });
    const ic = top.createDiv({ cls: "pdw-qa-ic" });
    setIcon(ic, (c.icon as string) || "plus");
    const t = el.createDiv({ cls: "pdw-qa-txt" });
    t.createDiv({ cls: "pdw-qa-label", text: (c.label as string) || vt("Thao tác") });
    if (c.sub) t.createDiv({ cls: "pdw-qa-sub", text: c.sub as string });
  },
};

/** Placeholder giữ lại cho test/khung trống. */
export const placeholderWidget: WidgetDef = {
  type: "placeholder",
  title: vt("Ô mẫu"),
  icon: "square-dashed",
  defaultSize: { w: 3, h: 2 },
  category: "personal",
  render(el, inst) {
    el.addClass("pdw", "pdw-placeholder");
    el.createDiv({ cls: "pdw-placeholder-label", text: (inst.config.label as string) || vt("Ô mẫu") });
    el.createDiv({ cls: "pdw-placeholder-sub", text: `${inst.w}×${inst.h}` });
  },
};
