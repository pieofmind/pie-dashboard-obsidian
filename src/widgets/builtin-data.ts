// Widget dữ liệu: radar, danh sách, bảng việc, collection (nguồn Entity) — tách từ builtin-widgets.ts (thuần di chuyển).
import { setSvgMarkup } from "../svg-markup";
import { LIFE_DATA, lifeConfig } from "../data/life-data-spec";
import { setIcon } from "obsidian";
import type { WidgetDef } from "../registry";
import { deriveSourceTag, sampleDate, SOURCE_FIELD, hasBinding } from "../registry";
import { planNewRecord, whyNoNewRecord } from "../data/new-record";
import { createRecordNoteSafe } from "../new-record-note";
import { AddRecordModal } from "../modals/add-record-modal";
import { h as lh, lifeCard } from "./life-kit";
import { renderTodo } from "./todo-view";
import { asArr, str as toText } from "../data/json-read";
import { collChrome, emptyRecords } from "./coll-chrome";
import { plainList } from "./workspace-render";
import { renderView } from "../views/render-view";
import { escapeSvgText } from "../views/cover-art";
import { CollectionItem, DataSourceDef } from "../data/source-types";
import { radarSeriesFromItems, autoRadarMax } from "../data/goal-radar-map";
import { loadBound } from "./bound-rows";
import { taskRowsFromItems } from "../data/manual-data-migration";
import { COND_RULES_FIELD } from "./chart-contract";
import { vt } from "../i18n";

/** Tiêu đề card kiểu .wc-t prototype: icon accent + chữ. */
function titleWithIcon(host: HTMLElement, cls: string, text: string, iconName: string): void {
  const t = host.createDiv({ cls });
  setIcon(t.createSpan({ cls: "pdw-sec-ic" }), iconName);
  t.createSpan({ text });
}

/** Thực thi hành động item — nơi DUY NHẤT chạm Obsidian API (logic phân giải ở link-action, đã test). */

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
    { key: "title", label: vt("Tiêu đề (kiểu section)"), type: "text", placeholder: "Wheel of Life" },
    // S14.20 — trước đây 2 ô JSON RIÊNG `axes`/`values` phải tự khớp độ dài, gõ lệch chart vẽ sai
    // lặng lẽ. Nay 1 field pair-items ghi ngược ra ĐÚNG 2 key `axes`/`values` mà render() bên dưới
    // đang đọc (render KHÔNG bị sửa). `key` ở đây chỉ là định danh field trên form — trình sửa
    // renderPairItemsField() đọc/ghi thẳng vào 2 key config "axes"/"values", không dùng field.key.
    {
      key: "axes",
      label: vt("Các trục"),
      type: "pair-items",
      itemFields: [
        { key: "axis", label: vt("Tên trục"), type: "text" },
        { key: "value", label: vt("Giá trị"), type: "number" },
      ],
    },
    { key: "max", label: vt("Giá trị tối đa (để trống = tự suy: 0-10 → 10)"), type: "number", placeholder: "10" },
    { key: "chartColor", label: vt("Màu chart (mặc định var(--pd-chart))"), type: "text", group: "style" },
    { key: "footer", label: vt("Chân (vd Powered by ChartBase)"), type: "text" },
    SOURCE_FIELD,
  ],
  render(el, inst, ctx) {
    // #48 — property giá trị nằm ở Ô dữ liệu (Chỉ số); lifeConfig đọc ra lại `valueProp` cho phần vẽ.
    const c = lifeConfig("radar", inst.config);
    const body = lifeCard(el, {
      title: c.title ? toText(c.title) : vt("Bản đồ kỹ năng"),
      icon: "radar",
      type: "Skill radar",
      sub: c.title ? "" : vt("Tự đánh giá năng lực đa chiều theo thời gian"),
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
        [[vt("Hiện tại"), safeColor], [vt("6 tháng trước"), "var(--pd-t3)"]].forEach(([label, color]) => {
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
    const DEFAULT_AXES = [vt("Lập trình"), vt("Thiết kế"), vt("Giao tiếp"), vt("Ngoại ngữ"), vt("Lãnh đạo"), vt("Phân tích")];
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
        lh(wrap, "div", "font-size:12px;color:var(--pd-muted);padding:18px 0;text-align:center", vt("Chưa có note nào có property \"{valueProp}\"", { valueProp }));
        return;
      }
      paint(series.axes, series.values);
    });
  },
};

/** Danh sách (mini to-do / nhắc / sự kiện); bật checkbox → giao diện wTodo (renderTodo). */
export const listWidget: WidgetDef = {
  type: "list",
  title: vt("Danh sách"),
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
  title: vt("Bảng việc"),
  icon: "table",
  defaultSize: { w: 8, h: 4 },
  category: "business",
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-tt");
    if (c.title) titleWithIcon(el, "pdw-tt-title", c.title as string, "table");
    const cols = (c.columns as string[] | undefined) || [vt("Việc"), vt("Dự án"), vt("Ưu tiên"), vt("Trạng thái"), vt("Hạn")];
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
  title: vt("Collection (dữ liệu sống)"),
  icon: "database",
  desc: vt("1 nguồn vault → list / table / gallery / board / timeline, cập nhật theo vault"),
  defaultSize: { w: 4, h: 5 },
  category: "data",
  switchGroup: "records",
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    // S26 — render() ĐÃ đọc c.icon + c.sourceTag cho header (icon section + chip nguồn), nhưng
    // trước đây KHÔNG có ô config → chỉ template seed set được, user dựng tay không set được
    // (Nguyên hỏi 2026-07-24: "bảng em tạo course k có icon còn mẫu thì có?"). Thêm ô để set.
    { key: "icon", label: vt("Icon (đầu tiêu đề)"), type: "icon-pick" },
    { key: "sourceTag", label: vt("Chip nguồn — để trống là tự lấy từ Entity"), type: "text" },
    SOURCE_FIELD,
    { key: "titleProp", label: vt("Thuộc tính tiêu đề (tuỳ chọn)"), type: "property-suggest" },
    { key: "visibleProps", label: vt("Thuộc tính hiển thị"), type: "property-multi-suggest", placeholder: "status,due,owner" },
    { key: "propLabels", label: vt("Đặt tên cột (vd amount:Số tiền, phân cách phẩy)"), type: "text", placeholder: vt("amount:Số tiền, kind:Loại") },
    { key: "propTypes", label: vt("Kiểu thuộc tính (JSON)"), type: "textarea", hideWhenUnbound: true },
    { key: "statusProp", label: vt("Thuộc tính trạng thái (tuỳ chọn)"), type: "property-suggest" },
    { key: "coverProp", label: vt("Ảnh cover"), type: "property-suggest", forView: ["gallery"] },
    { key: "dateProp", label: vt("Ngày"), type: "property-suggest", forView: ["calendar"] },
    { key: "groupProp", label: vt("Nhóm"), type: "property-suggest", forView: ["board"] },
    { key: "cardSize", label: vt("Cỡ gallery card"), type: "select", options: ["compact", "cozy", "large"], group: "style", forView: ["gallery"] },
    { key: "columns", label: vt("Số cột gallery cố định (opt-in)"), type: "number", group: "style", forView: ["gallery"] },
    { key: "showProps", label: vt("Hiện thuộc tính trên card"), type: "toggle" },
    { ...COND_RULES_FIELD, forView: ["table"] },
    { key: "limit", label: vt("Giới hạn số mục"), type: "number", group: "sort" },
  ],
  render(el, inst, ctx) {
    el.addClass("pdw", "pdw-collection");
    const c = inst.config;
    if (!ctx.data) {
      el.createDiv({ cls: "pdw-empty", text: vt("Data service chưa sẵn sàng") });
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

      body.createDiv({ cls: "pdw-empty", text: vt("Đang tải…") });

      const renderFiltered = (items: CollectionItem[]) => {
        lastItems = items;
        const filtered = applyCollectionQuickFilters(items, searchText, statusProp, filterValue);
        const values = Array.from(
          new Set(items.map((it) => quickFilterValue(it, statusProp)).filter((v) => v && v.trim()))
        ).sort((a, b) => a.localeCompare(b));
        const options = ["", ...values];
        const current = options.includes(filterValue) ? filterValue : "";
        const index = Math.max(0, options.indexOf(current));
        ch.setFilter(current || vt("Tất cả"), () => {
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
