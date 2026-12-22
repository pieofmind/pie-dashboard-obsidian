import { Component, setIcon } from "obsidian";
import { WIDGET_GROUPS, widgetGroup, needsSource, type WidgetGroup } from "./widgets/widget-groups";
import { integrationBadges, pluginState } from "./widgets/plugin-status";
import { GRID_CELL_HEIGHT, WidgetInstance } from "./types";
import { WidgetDef } from "./registry";
import type { DashboardView } from "./view";
import { closeAllPopovers } from "./view-switcher";
import { openSavedViewPicker } from "./view-data-menu";
import { addWidget } from "./view-layout";
import { vt } from "./i18n";

/** Preview palette: widget cần mục người dùng tự nhập thì cho mục mẫu (CHỈ trong preview, không ghi đâu). */
const PREVIEW_CONFIG: Record<string, Record<string, unknown>> = {
  kpi: { label: vt("Doanh thu tháng"), value: "1.24B", trend: "▲ 18%", accent: "blue" },
  "link-list": {
    title: vt("Lối tắt"),
    items: [
      { label: vt("Việc hôm nay"), icon: "check-square" },
      { label: vt("Ghi chú mới"), icon: "pencil" },
      { label: vt("Dự án"), icon: "folder" },
    ],
  },
};

/** Widget chỉ có nghĩa khi gắn nguồn/không có số mẫu → giữ hình gợi ý thay vì khung trống. */
const PREVIEW_MINI_ONLY = new Set(["collection", "task-table", "list", "timetable"]);

/** Nhóm phân loại widget trong palette (S1.3) — khớp WidgetDef.category. */
export type PaletteCategory = WidgetGroup | "all";

/** Kiểu mini-preview mộc cho từng loại widget trong palette (không render widget thật). */
type PalettePreviewKind = "num" | "spark" | "donut" | "cal" | "lines" | "block";

/** Map widget type → kiểu mini-preview mộc hiển thị trong palette. */
const PALETTE_PREVIEW_KIND: Record<string, PalettePreviewKind> = {
  banner: "block",
  heading: "lines",
  kpi: "num",
  image: "block",
  collage: "block",
  sticker: "block",
  "decor-column": "block",
  "link-list": "lines",
  quote: "lines",
  clock: "donut",
  "cover-card": "block",
  radar: "donut",
  list: "lines",
  "task-table": "lines",
  markdown: "lines",
  "note-embed": "lines",
  pomodoro: "donut",
  timetable: "cal",
  calendar: "cal",
  collection: "lines",
  placeholder: "block",
};

/** Panel Widget palette (S1.3): trượt từ mép phải, tìm kiếm + tab phân loại + lưới thẻ. */
export function openAddMenu(dv: DashboardView): void {
  if (dv.paletteEl) {
    closePalette(dv);
    return;
  }
  closeAllPopovers(dv);
  const host = dv.bodyEl ?? dv.contentEl;
  const panel = host.createDiv({ cls: "pd-widget-palette" });
  dv.paletteEl = panel;
  dv.paletteCat = "all";
  dv.paletteQuery = "";
  renderPaletteContent(dv, panel);
  window.requestAnimationFrame(() => panel.addClass("is-open"));
}

export function resetPalettePreviews(dv: DashboardView): void {
  dv.paletteIo?.disconnect();
  dv.paletteIo = null;
  dv.paletteCmp?.unload();
  dv.paletteCmp = null;
}

export function closePalette(dv: DashboardView): void {
  resetPalettePreviews(dv);
  if (!dv.paletteEl) return;
  dv.paletteEl.remove();
  dv.paletteEl = null;
}

/** Bảng Thêm widget (prototype/picker-popover-v1.html): cửa sổ giữa màn, ô tìm, cột 6 nhóm chức năng,
 *  lưới 2 cột; rê chuột vào widget → khung nổi vẽ widget thật bằng cấu hình mặc định. */
export function renderPaletteContent(dv: DashboardView, panel: HTMLElement): void {
  panel.empty();
  panel.onclick = (e) => { if (e.target === panel) closePalette(dv); };
  const win = panel.createDiv({ cls: "pd-wp-win" });
  const head = win.createDiv({ cls: "pd-wp-head" });
  head.createEl("b", { text: vt("Thêm widget") });
  const close = head.createEl("button", { cls: "pd-wp-close", attr: { "aria-label": vt("Đóng") } });
  setIcon(close, "x");
  close.onclick = () => closePalette(dv);

  const search = win.createDiv({ cls: "pd-wp-search" });
  setIcon(search.createSpan({ cls: "pd-wp-search-ic" }), "search");
  const input = search.createEl("input", { attr: { type: "text", placeholder: vt("Tìm widget… (vd: lịch, KPI, ảnh)"), spellcheck: "false" } });
  input.value = dv.paletteQuery;

  const bodyEl = win.createDiv({ cls: "pd-wp-body" });
  const rail = bodyEl.createDiv({ cls: "pd-wp-rail" });
  const grid = bodyEl.createDiv({ cls: "pd-wp-list" });
  const pv = panel.createDiv({ cls: "pd-wp-pv" });
  const paint = () => { renderPaletteRail(dv, rail, grid, pv); renderPaletteGrid(dv, grid, pv); };
  paint();
  input.oninput = () => { dv.paletteQuery = input.value; paint(); };
  input.onkeydown = (e) => { if (e.key === "Escape") closePalette(dv); };
  grid.addEventListener("scroll", () => pv.removeClass("is-on"));

  const foot = rail.createDiv({ cls: "pd-wp-foot" });
  const packLink = foot.createEl("button", { cls: "pd-wp-footlink" });
  setIcon(packLink.createSpan(), "package");
  packLink.createSpan({ text: vt("Gói dựng sẵn…") });
  packLink.onclick = () => {
    closePalette(dv);
    (dv.app as unknown as { commands: { executeCommandById(id: string): boolean } }).commands.executeCommandById("pie-dashboard:install-pack");
  };
  const savedViewLink = foot.createEl("button", { cls: "pd-wp-footlink" });
  setIcon(savedViewLink.createSpan(), "database");
  savedViewLink.createSpan({ text: vt("Từ view đã lưu…") });
  savedViewLink.onclick = () => {
    closePalette(dv);
    openSavedViewPicker(dv);
  };

  window.requestAnimationFrame(() => input.focus());
}

export function paletteHits(dv: DashboardView): WidgetDef[] {
  const q = dv.paletteQuery.trim().toLowerCase();
  return dv.registry.list().filter((d) => !q || d.title.toLowerCase().includes(q) || (d.desc || "").toLowerCase().includes(q));
}

/** Cột nhóm: Tất cả + 6 nhóm, kèm số widget khớp ô tìm. */
export function renderPaletteRail(dv: DashboardView, rail: HTMLElement, grid: HTMLElement, pv: HTMLElement): void {
  rail.querySelectorAll(":scope > .pd-wp-cat").forEach((el) => el.remove());
  const hits = paletteHits(dv);
  const groups: ReadonlyArray<readonly [PaletteCategory, string, string]> = [["all", vt("Tất cả"), "layout-grid"], ...WIDGET_GROUPS];
  groups.slice().reverse().forEach(([k, label, icon]) => {
    const b = createEl("button", { cls: "pd-wp-cat" + (dv.paletteCat === k ? " is-on" : "") });
    setIcon(b.createSpan({ cls: "pd-wp-cat-ic" }), icon);
    b.createSpan({ text: label });
    b.createSpan({ cls: "pd-wp-cat-n", text: String(k === "all" ? hits.length : hits.filter((d) => widgetGroup(d) === k).length) });
    b.onclick = () => { dv.paletteCat = k; renderPaletteRail(dv, rail, grid, pv); renderPaletteGrid(dv, grid, pv); grid.scrollTop = 0; };
    rail.prepend(b);
  });
}

/** Lưới widget theo nhóm đang chọn (Tất cả = chia mục theo nhóm), lọc theo ô tìm. */
export function renderPaletteGrid(dv: DashboardView, grid: HTMLElement, pv: HTMLElement): void {
  resetPalettePreviews(dv);
  grid.empty();
  const hits = paletteHits(dv);
  let any = false;
  for (const [k, label, icon] of WIDGET_GROUPS) {
    if (dv.paletteCat !== "all" && dv.paletteCat !== k) continue;
    const defs = hits.filter((d) => widgetGroup(d) === k);
    if (!defs.length) continue;
    any = true;
    const h = grid.createDiv({ cls: "pd-wp-sec" });
    setIcon(h.createSpan(), icon);
    h.createSpan({ text: label });
    const rows = grid.createDiv({ cls: "pd-wp-grid" });
    defs.forEach((def) => renderPaletteCard(dv, rows, def, pv));
  }
  if (!any) grid.createDiv({ cls: "pd-wp-empty", text: vt("Không có widget nào khớp “{paletteQuery}”.", { paletteQuery: dv.paletteQuery }) });
}

export function renderPaletteCard(dv: DashboardView, grid: HTMLElement, def: WidgetDef, pv: HTMLElement): void {
  const card = grid.createEl("button", { cls: "pd-wp-card" });
  setIcon(card.createSpan({ cls: "pd-wp-ic" }), def.icon);
  const t = card.createSpan({ cls: "pd-wp-t" });
  t.createSpan({ cls: "pd-wp-nm", text: def.title });
  if (def.desc) t.createSpan({ cls: "pd-wp-desc", text: def.desc });
  const badges = integrationBadges(def.integrates, (id) => pluginState(dv.app, id));
  if (needsSource(def) || badges.length) {
    const row = t.createSpan({ cls: "pd-wp-badges" });
    if (needsSource(def)) {
      const b = row.createSpan({ cls: "pd-wp-badge" });
      setIcon(b.createSpan(), "plug");
      b.appendText(vt("Cần nguồn dữ liệu"));
    }
    badges.forEach((b) => row.createSpan({ cls: "pd-wp-badge" + (b.warn ? " is-warn" : ""), text: b.text }));
  }
  card.onclick = () => void addWidget(dv, def.type);
  let timer = 0;
  card.onmouseenter = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => showPalettePreview(dv, card, def, pv), 180);
  };
  card.onmouseleave = () => { window.clearTimeout(timer); pv.removeClass("is-on"); };
}

/** Khung nổi cạnh widget đang rê: vẽ widget thật thu nhỏ + cỡ mặc định. */
export function showPalettePreview(dv: DashboardView, card: HTMLElement, def: WidgetDef, pv: HTMLElement): void {
  resetPalettePreviews(dv);
  pv.empty();
  const cap = pv.createDiv({ cls: "pd-wp-pv-cap" });
  cap.createSpan({ text: vt("Xem trước · dữ liệu mẫu") });
  cap.createSpan({ text: vt("cỡ mặc định {w} × {h}", { w: def.defaultSize.w, h: def.defaultSize.h }) });
  const prev = pv.createDiv({ cls: "pd-wp-prev" });
  const r = card.getBoundingClientRect();
  const host = pv.parentElement!.getBoundingClientRect();
  const w = 320;
  const right = r.right + 12 + w < host.right;
  pv.style.left = `${(right ? r.right + 12 : r.left - w - 12) - host.left}px`;
  pv.style.top = `${Math.max(12, Math.min(host.height - 260, r.top - host.top - 20))}px`;
  pv.addClass("is-on");
  queuePaletteLivePreview(dv, prev, def);
}

/** Vẽ widget THẬT (cấu hình mặc định) thu nhỏ khi thẻ cuộn tới. Không store/data/filter →
 *  preview không ghi được gì; widget dữ liệu hiện trạng thái trống. Lỗi → hình gợi ý cũ. */
export function queuePaletteLivePreview(dv: DashboardView, prev: HTMLElement, def: WidgetDef): void {
  if (!dv.paletteCmp) {
    dv.paletteCmp = new Component();
    dv.paletteCmp.load();
  }
  if (PREVIEW_MINI_ONLY.has(def.type)) {
    renderPaletteMiniPreview(dv, prev, def.type);
    return;
  }
  const cmp = dv.paletteCmp;
  const draw = () => {
    prev.addClass("is-live");
    const fw = Math.min(def.defaultSize.w * 90, 400); // widget ngang 12 cột vẽ ở 400px cho rõ, widget tự co
    const fh = def.defaultSize.h * GRID_CELL_HEIGHT;
    const scale = Math.min(prev.clientWidth / fw, prev.clientHeight / fh);
    const frame = prev.createDiv({ cls: "pd-wp-live pd-widget" });
    frame.style.width = `${fw}px`;
    frame.style.height = `${fh}px`;
    frame.style.transform = `scale(${scale})`;
    const body = frame.createDiv({ cls: "pd-widget-body" });
    try {
      const inst: WidgetInstance = { id: `preview-${def.type}`, type: def.type, x: 0, y: 0, w: def.defaultSize.w, h: def.defaultSize.h, config: { ...(PREVIEW_CONFIG[def.type] ?? {}) } };
      const cleanup = def.render(body, inst, { app: dv.app, editMode: false, component: cmp });
      if (cleanup) cmp.register(cleanup);
    } catch {
      frame.remove();
      prev.removeClass("is-live");
      renderPaletteMiniPreview(dv, prev, def.type);
    }
  };
  if (!dv.paletteIo) {
    dv.paletteIo = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        dv.paletteIo?.unobserve(e.target);
        (e.target as HTMLElement & { pdDraw?: () => void }).pdDraw?.();
      }
    });
  }
  (prev as HTMLElement & { pdDraw?: () => void }).pdDraw = draw;
  dv.paletteIo.observe(prev);
}

/** Mini-preview mộc — vài div/span tĩnh gợi hình widget, KHÔNG render widget thật (nặng). */
export function renderPaletteMiniPreview(dv: DashboardView, el: HTMLElement, type: string): void {
  const kind = PALETTE_PREVIEW_KIND[type] || "block";
  if (kind === "num") {
    el.createDiv({ cls: "pd-wp-prev-num", text: "123" });
  } else if (kind === "spark") {
    const s = el.createDiv({ cls: "pd-wp-prev-spark" });
    [40, 60, 50, 75, 65, 90].forEach((h) => s.createEl("i", { attr: { style: `height:${h}%` } }));
  } else if (kind === "donut") {
    el.createDiv({ cls: "pd-wp-prev-donut" });
  } else if (kind === "cal") {
    const g = el.createDiv({ cls: "pd-wp-prev-cal" });
    for (let i = 0; i < 14; i++) g.createSpan({ cls: "pd-wp-prev-caldot" + (i % 4 === 0 ? " on" : "") });
  } else if (kind === "lines") {
    const w = el.createDiv({ cls: "pd-wp-prev-lines" });
    for (let i = 0; i < 3; i++) w.createDiv({ cls: "pd-wp-prev-line" });
  } else {
    el.createDiv({ cls: "pd-wp-prev-block" });
  }
}
