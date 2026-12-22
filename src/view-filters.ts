import type { SortSpec } from "./data/sort-rows";
import type { Zoom } from "./data/zoom";
import { setIcon } from "obsidian";
import { appliedFilterRows } from "./data/applied-filters";
import { dashboardParams, paramValues } from "./data/parameters";
import { effectiveDateInfo, readDateScope } from "./data/date-scope";
import { dateFieldOf } from "./data/aggregate";
import { drillState } from "./data/drill";
import { drawnIndices, measureName, optionalOn, sliderOn, type TempMetrics } from "./data/metric-options";
import { optionLabel } from "./option-labels";
import { chartSpecOf } from "./widgets/chart-contract";
import { renderAppliedFiltersPanel } from "./widgets/applied-filters-panel";
import { relationTasks } from "./data/cross-filter-scope";
import { FilterClause } from "./data/source-types";
import { effectiveFields } from "./data/effective-schema";
import type { DashboardView } from "./view";
import { fieldLabel, rerenderWidget } from "./view-widget-data";
import { vt } from "./i18n";

/* ============================================================
   E4 — Dashboard Context (cross-filter, AD-1/AD-2/AD-6)
   ============================================================ */

/**
 * Nhận 1 filter từ widget (chỉ từ tương tác người dùng — AD-6). Trùng property+value → toggle bỏ;
 * khác → thêm (AND). Sau đó broadcast top-down. State sống IN-MEMORY (AD-2), không persist.
 */
export function dispatchFilter(dv: DashboardView, clause: FilterClause, ownerId?: string): void {
  dv.filters.toggleCross(clause, ownerId);
  broadcastFilters(dv);
}

/** #49 — Đặt lại thao tác: gỡ Cross-filter do Widget này phát (Trạng thái tạm, không ghi file). */
export function resetInteractions(dv: DashboardView, widgetId: string): void {
  dv.filters.clearCrossFrom(widgetId);
  dv.tempSorts.delete(widgetId);
  dv.tempZooms.delete(widgetId);
  dv.tempDrills.delete(widgetId);
  dv.tempMetrics.delete(widgetId);
  broadcastFilters(dv);
}

/** #50 — đặt/bỏ sắp xếp tạm của một Widget rồi vẽ lại. */
export function setTempSort(dv: DashboardView, widgetId: string, sort: SortSpec | undefined): void {
  if (sort) dv.tempSorts.set(widgetId, sort);
  else dv.tempSorts.delete(widgetId);
  rerenderWidget(dv, widgetId);
}

/** #56 — đặt/bỏ đoạn Thu phóng tạm của một Widget rồi vẽ lại. */
export function setTempZoom(dv: DashboardView, widgetId: string, zoom: Zoom | undefined): void {
  if (zoom) dv.tempZooms.set(widgetId, zoom);
  else dv.tempZooms.delete(widgetId);
  rerenderWidget(dv, widgetId);
}

/** #52 — đặt/bỏ mức Xem chi tiết tạm của một Widget rồi vẽ lại (cả bảng Bộ lọc đang áp dụng nếu đang mở). */
export function setTempDrill(dv: DashboardView, widgetId: string, level: string | undefined): void {
  if (level) dv.tempDrills.set(widgetId, level);
  else dv.tempDrills.delete(widgetId);
  rerenderWidget(dv, widgetId);
  renderAppliedPanel(dv);
}

/** #55 — đặt/bỏ Chỉ số tuỳ chọn + khoảng Thanh trượt tạm rồi vẽ lại (cả bảng Bộ lọc đang áp dụng nếu đang mở). */
export function setTempMetrics(dv: DashboardView, widgetId: string, t: TempMetrics | undefined): void {
  if (t) dv.tempMetrics.set(widgetId, t);
  else dv.tempMetrics.delete(widgetId);
  rerenderWidget(dv, widgetId);
  renderAppliedPanel(dv);
}

/** Control đặt trọn nhóm clause của nó (S11.2). Mảng rỗng = gỡ nhóm. */
export function setFilterGroup(dv: DashboardView, ownerId: string, clauses: FilterClause[]): void {
  dv.filters.setGroup(ownerId, clauses);
  broadcastFilters(dv);
}

/** #62 — giá trị Parameter cho `[@tên]`: giá trị tạm còn hợp lệ, không thì mặc định đã lưu. */
export function currentParams(dv: DashboardView): ReturnType<typeof paramValues> {
  return paramValues(dashboardParams(dv.store.getActive()?.widgets ?? []), dv.tempParams);
}

/** #62 — control Parameter đặt giá trị tạm (đã kiểm ở control); mọi biểu đồ dùng `[@tên]` vẽ lại. */
export function setParam(dv: DashboardView, name: string, value: number | string | undefined): void {
  if (value === undefined) dv.tempParams.delete(name);
  else dv.tempParams.set(name, value);
  dv.renderAll();
}

/** Gỡ 1 chip filter riêng (nút × trên chip). */
export function removeFilter(dv: DashboardView, clause: FilterClause): void {
  dv.filters.remove(clause);
  broadcastFilters(dv);
}

/** Broadcast filter state XUỐNG toàn bộ widget: dựng lại top-down (renderAll sẵn có). */
export function broadcastFilters(dv: DashboardView): void {
  if (!relationTasks(dv.filters.entries(), dv.entityOfWidget, dv.store.getRelations()).length) {
    dv.relationGen++;
    dv.relationFilters = new Map();
    dv.relationFailures = new Map();
    dv.renderAll();
    return;
  }
  void dv.prepareRelationFilters().then((fresh) => fresh && dv.renderAll());
}

/** #51 — mở (hoặc chuyển sang) bảng "Bộ lọc đang áp dụng" của một Widget. */
export function openAppliedFilters(dv: DashboardView, widgetId: string): void {
  dv.appliedPanel = { widgetId, el: dv.appliedPanel?.el ?? null };
  renderAppliedPanel(dv);
}

export function closeAppliedPanel(dv: DashboardView): void {
  dv.appliedPanel?.el?.remove();
  dv.appliedPanel = null;
}

/** Vẽ lại bảng theo trạng thái hiện tại (renderAll dựng lại cả cây nên bảng cũ đã mất khỏi DOM). */
export function renderAppliedPanel(dv: DashboardView): void {
  const st = dv.appliedPanel;
  if (!st) return;
  st.el?.remove();
  const inst = dv.store.getActive()?.widgets.find((w) => w.id === st.widgetId);
  const host = dv.bodyEl;
  if (!inst || !host) return closeAppliedPanel(dv);
  const cfg = inst.config;
  const fields = effectiveFields(dv.data, typeof cfg.collectionId === "string" ? dv.store.getCollection(cfg.collectionId) : undefined);
  const label = (k: string) => fields.find((f) => f.key === k)?.label || k;
  const title = (typeof cfg.title === "string" && cfg.title.trim()) || dv.registry.get(inst.type)?.title || inst.type;
  const drill = drillState(chartSpecOf(cfg), cfg, dv.tempDrills.get(inst.id));
  const drillRow = drill && { text: drill.isDate ? optionLabel(drill.current) : label(drill.current), removable: !drill.isDefault };
  const temp = dv.tempMetrics.get(inst.id);
  const saved = chartSpecOf(cfg);
  const metricRows: Array<{ key: "pick" | "range"; text: string }> = [
    ...(temp?.pick && optionalOn(cfg) ? [{ key: "pick" as const, text: drawnIndices(saved, cfg, temp).map((i) => measureName(saved.measures[i], label)).join(", ") }] : []),
    ...(temp?.range && sliderOn(cfg) ? [{ key: "range" as const, text: temp.range.map((n) => String(Math.round(n * 100) / 100)).join(" – ") }] : []),
  ];
  st.el = renderAppliedFiltersPanel(host, {
    title,
    rows: appliedFilterRows(cfg.filtersJson, dv.entriesFor(inst.id), label, drillRow, effectiveDateInfo(dv.filtersFor(inst.id), readDateScope(cfg), new Date(), dateFieldOf(typeof cfg.dateProp === "string" ? cfg.dateProp : undefined, fields)), metricRows),
    onRemove: (clause) => removeFilter(dv, clause),
    onResetDrill: () => setTempDrill(dv, inst.id, undefined),
    onResetMetric: (key) => {
      const cur: TempMetrics = dv.tempMetrics.get(inst.id) ?? {};
      const rest: TempMetrics = key === "pick" ? { range: cur.range } : { pick: cur.pick };
      setTempMetrics(dv, inst.id, rest.pick || rest.range ? rest : undefined);
    },
    onClose: () => closeAppliedPanel(dv),
  });
}

/** Thanh chip filter (S4.3): render trong flow content, CHỈ khi có filter — không chiếm chỗ khi rỗng. */
export function renderFilterBar(dv: DashboardView, scroll: HTMLElement): void {
  if (!dv.globalFilters.length) return;
  const bar = scroll.createDiv({ cls: "pd-filterbar" });
  dv.globalFilters.forEach((clause) => {
    const chip = bar.createDiv({ cls: "pd-filter-chip" });
    chip.createSpan({
      cls: "pd-filter-chip-key",
      text: `${fieldLabel(dv, undefined)(clause.property)}: ${(clause.value ?? "") as string}`,
    });
    const x = chip.createSpan({
      cls: "pd-filter-chip-x",
      attr: { "aria-label": vt("Gỡ lọc {property}", { property: clause.property }), role: "button" },
    });
    setIcon(x, "x");
    x.onclick = () => removeFilter(dv, clause);
  });
  const clear = bar.createDiv({ cls: "pd-filter-clear", attr: { role: "button" } });
  clear.setText(vt("Xoá hết"));
  clear.onclick = () => {
    dv.filters.clearAll();
    broadcastFilters(dv);
  };
}
