import { setIcon } from "obsidian";
import { decorateWidgetTitle } from "./views/title-edit";
import { renderSafely } from "./widgets/widget-error";
import { deferUntilBlur, isTypingIn } from "./widgets/typing-guard";
import { CollectionService } from "./data/collection-service";
import { dashboardColumnRefs, type ColumnRefs } from "./data/used-columns";
import { chartSpecOf, type ChartDef } from "./widgets/chart-contract";
import { renderCrossImpactPanel } from "./widgets/applied-filters-panel";
import { clausesFor, crossImpact } from "./data/cross-filter-scope";
import { splitRelRef } from "./data/relations";
import type { DataSourceDef } from "./data/source-types";
import { paintCrossRow } from "./widgets/cross-filter-row";
import { renderRowsNote } from "./widgets/rows-note";
import { renderRollupNote } from "./widgets/rollup-note";
import { dashboardRollupPlan } from "./data/rollup-plan";
import type { RollupPlan } from "./data/rollup";
import type { WidgetColumnKind } from "./data/used-columns";
import type { PartialEntitySchema } from "./data/entity-schema";
import { CHANGE_ENTITY_EVENT, LARGE_DATA_HELP_EVENT } from "./data/large-data";
import { LargeDataHelpModal } from "./modals/large-data-help-modal";
import { WidgetInstance } from "./types";
import { hasActiveField } from "./registry";
import { effectiveFields } from "./data/effective-schema";
import type { DashboardView } from "./view";
import { currentParams, dispatchFilter, openAppliedFilters, removeFilter, resetInteractions, setFilterGroup, setParam, setTempDrill, setTempMetrics, setTempSort, setTempZoom } from "./view-filters";
import { openConfig } from "./view-data-menu";
import { labelSlot } from "./view-appearance";
import { vt } from "./i18n";

/** Tiêu đề/icon người dùng đặt đè lên mặc định; ở chế độ Sửa thì gõ tiêu đề + đổi icon tại chỗ. */
/** #58 — dòng "Bị lọc: … · cùng Entity" / "Không bị lọc · khác Entity" dưới tiêu đề Widget có Bind. */
export function paintCrossRowOf(dv: DashboardView, body: HTMLElement, inst: WidgetInstance): void {
  const entity = dv.entityOfWidget(inst.id);
  const impact = entity && crossImpact(dv.filters.entries(), dv.entityOfWidget, entity, dv.store.getRelations());
  if (!impact) return;
  const stop = paintCrossRow(body, impact, fieldLabel(dv, entity));
  const prev = dv.widgetCleanups.get(inst.id);
  dv.widgetCleanups.set(inst.id, () => {
    stop();
    prev?.();
  });
}

export function dashData(dv: DashboardView): CollectionService {
  return (dv.dashDataCache ??= dv.data.forDashboard(
    (source) => columnRefsFor(dv, source),
    () => dashDateRange(dv),
    (source, published) => rollupPlanFor(dv, source, published),
    (source) => dv.store.getCollections().find((c) => JSON.stringify(c.source) === JSON.stringify(source))?.name
  ));
}

/** #80 — kế hoạch bảng tổng hợp của nguồn trên Dashboard này (chỉ dùng khi công tắc của nguồn bật). */
export function rollupPlanFor(dv: DashboardView, source: DataSourceDef, published: PartialEntitySchema | null): RollupPlan | undefined {
  return dashboardRollupPlan(source, published, {
    dashboard: dv.store.getActive() ?? undefined,
    collections: dv.store.getCollections(),
    views: dv.store.getViews(),
    relations: dv.store.getRelations(),
    kindOf: (type) => widgetColumnKind(dv, type),
    specOf: (w) => {
      const def = dv.registry.get(w.type);
      return def && "chart" in def ? chartSpecOf(w.config ?? {}, (def as { chart: ChartDef<unknown> }).chart.defaultSpec) : undefined;
    },
  });
}

export function widgetColumnKind(dv: DashboardView, type: string): WidgetColumnKind {
  const def = dv.registry.get(type);
  return def && "chart" in def ? "aggregate" : type === "collection" ? "records" : undefined;
}

/** #79 — khoảng ngày bộ lọc của Dashboard (cặp gte/lte của control ngày); nguồn API JSON bật Tham số ngày gửi nó lên API. */
export function dashDateRange(dv: DashboardView): { from: string; to: string } | undefined {
  const range = dv.globalFilters.filter((c) => c.range);
  const from = range.find((c) => c.op === "gte")?.value;
  const to = range.find((c) => c.op === "lte")?.value;
  return typeof from === "string" && typeof to === "string" ? { from, to } : undefined;
}

export function columnRefsFor(dv: DashboardView, source: DataSourceDef): ColumnRefs | undefined {
  return dashboardColumnRefs(source, {
    dashboard: dv.store.getActive() ?? undefined,
    collections: dv.store.getCollections(),
    views: dv.store.getViews(),
    relations: dv.store.getRelations(),
    // Biểu đồ/KPI theo hợp đồng chart chỉ đọc cột dataSpec nêu tên; Bộ sưu tập chỉ khi khai cột; kiểu khác → mọi cột.
    kindOf: (type) => widgetColumnKind(dv, type),
  });
}

/** #77 — nguồn trả ít dòng hơn tổng → ghi chú "Đang dùng N/M dòng" cuối thẻ; không bao giờ cắt mà không báo. */
export function paintRowsNote(dv: DashboardView, body: HTMLElement, inst: WidgetInstance): void {
  const entity = dv.store.getCollection(dv.entityOfWidget(inst.id));
  if (!entity) return;
  let stop: (() => void) | undefined;
  let gone = false;
  Promise.all([dashData(dv).truncation(entity.source), dashData(dv).rollupInfo(entity.source)])
    .then(([t, rollup]) => {
      if (gone) return;
      if (t) stop = renderRowsNote(body, t, () => void clearEntityLimit(dv, entity.id));
      // #80 — widget tính từ bảng tổng hợp: ghi chú + gợi ý tạo bảng tổng hợp ở nguồn (Q7, lời khuyên phụ).
      else if (rollup) stop = renderRollupNote(body, rollup, () => new LargeDataHelpModal(dv.app).open());
    })
    .catch(() => undefined); // lỗi nạp do chính widget báo (renderWidgetError)
  const prev = dv.widgetCleanups.get(inst.id);
  dv.widgetCleanups.set(inst.id, () => {
    gone = true;
    stop?.();
    prev?.();
  });
}

/** #81 — hai nút của khối "Entity quá lớn để tải về" (widget-error.ts phát sự kiện, không giữ app/store). */
export function listenLargeData(dv: DashboardView): void {
  const el = dv.contentEl;
  const help = (): void => new LargeDataHelpModal(dv.app).open();
  const change = (e: Event): void => {
    const id = (e.target as HTMLElement | null)?.closest(".grid-stack-item")?.getAttribute("gs-id");
    const inst = id ? dv.store.getActive()?.widgets.find((w) => w.id === id) : undefined;
    if (inst) openConfig(dv, inst); // mục Nguồn dữ liệu nằm đầu hộp cài đặt widget
  };
  el.addEventListener(LARGE_DATA_HELP_EVENT, help);
  el.addEventListener(CHANGE_ENTITY_EVENT, change);
  dv.register(() => {
    el.removeEventListener(LARGE_DATA_HELP_EVENT, help);
    el.removeEventListener(CHANGE_ENTITY_EVENT, change);
  });
}

/** "Bỏ giới hạn" — xoá `limit` khỏi nguồn của Entity rồi vẽ lại (nguồn đổi → tải lại đủ dòng). */
export async function clearEntityLimit(dv: DashboardView, entityId: string): Promise<void> {
  const c = dv.store.getCollection(entityId);
  if (!c) return;
  const { limit: _limit, ...source } = c.source;
  await dv.store.addCollection({ ...c, source: source });
  dv.renderAll();
}

/** Nhãn Field của một Entity (khoá → nhãn schema). */
export function fieldLabel(dv: DashboardView, entity: string | undefined): (key: string) => string {
  const fields = effectiveFields(dv.data, entity ? dv.store.getCollection(entity) : undefined);
  return (k) => {
    const ref = splitRelRef(k);
    if (ref) return `${dv.store.getCollection(ref.entity)?.name ?? ref.entity} › ${fieldLabel(dv, ref.entity)(ref.field)}`;
    return fields.find((f) => f.key === k)?.label || (k === "title" ? vt("Tên note") : k);
  };
}

/** #58 — nút "N bộ lọc chéo · … | Xem tác động" góc phải dashboard; bấm mới mở bảng Tác động lên. */
export function renderCrossPill(dv: DashboardView, body: HTMLElement): void {
  const cross = dv.filters.entries().filter((e) => e.kind === "cross");
  if (!cross.length) {
    dv.crossPanelOpen = false;
    return;
  }
  const widgets = (dv.store.getActive()?.widgets ?? []).filter((w) => dv.entityOfWidget(w.id));
  const titleOf = (w: WidgetInstance | undefined) =>
    (w && ((typeof w.config.title === "string" && w.config.title.trim()) || dv.registry.get(w.type)?.title || w.type)) || vt("Widget đã gỡ");
  const iconOf = (w: WidgetInstance | undefined) => (w && dv.registry.get(w.type)?.icon) || "filter";
  if (!dv.crossPanelOpen) {
    const pill = body.createEl("button", { cls: "pd-cf-pill" });
    setIcon(pill.createSpan({ cls: "pd-cf-pill-ic" }), "filter");
    pill.createSpan({ text: vt("{length} bộ lọc chéo · {v1}", { length: cross.length, v1: cross.map((e) => `${(e.clause.value ?? "") as string}`).join(", ") }) });
    pill.createSpan({ cls: "pd-cf-pill-act", text: vt("Xem tác động") });
    pill.onclick = () => {
      dv.crossPanelOpen = true;
      dv.renderAll();
    };
    return;
  }
  const all = dv.store.getActive()?.widgets ?? [];
  renderCrossImpactPanel(body, {
    sources: cross.map((e) => {
      const w = all.find((x) => x.id === e.owner);
      return { icon: iconOf(w), title: titleOf(w), text: vt("{v0} là {v1}", { v0: fieldLabel(dv, dv.entityOfWidget(e.owner))(e.clause.property), v1: (e.clause.value ?? "") as string }), clause: e.clause };
    }),
    targets: widgets.map((w) => {
      const im = crossImpact(cross, dv.entityOfWidget, dv.entityOfWidget(w.id), dv.store.getRelations())!;
      return { title: titleOf(w), on: im.on, text: `${im.on ? vt("bị lọc") : vt("không bị lọc")} · ${im.why}` };
    }),
    onRemove: (clause) => removeFilter(dv, clause),
    onClose: () => {
      dv.crossPanelOpen = false;
      dv.renderAll();
    },
  });
}

export function decorateTitle(dv: DashboardView, body: HTMLElement, inst: WidgetInstance): void {
  const selfTitled = hasActiveField(dv.registry.get(inst.type), (inst.config ?? {}), "title");
  decorateWidgetTitle(body, (inst.config ?? {}), dv.editMode, (patch) => patchWidgetConfig(dv, inst.id, patch), selfTitled);
}

/** Widget tự cập nhật config (persist + rerender chính nó). */
export function patchWidgetConfig(dv: DashboardView, id: string, patch: Record<string, unknown>): void {
  const active = dv.store.getActive();
  if (!active) return;
  const cur = active.widgets.find((w) => w.id === id);
  void dv.store
    .updateWidgetConfig(active.id, id, { ...(cur?.config || {}), ...patch })
    .then(() => rerenderWidget(dv, id));
}

/** Render lại 1 widget tại chỗ (không rebuild cả dashboard). */
export function rerenderWidget(dv: DashboardView, id: string): void {
  const active = dv.store.getActive();
  if (!active || !dv.gridEl || !dv.renderCmp) return;
  const inst = active.widgets.find((w) => w.id === id);
  const item = dv.gridEl.querySelector<HTMLElement>(`.grid-stack-item[gs-id="${id}"]`);
  const body = item?.querySelector<HTMLElement>(".pd-widget-body");
  if (!inst || !body) {
    dv.renderAll();
    return;
  }
  // Đang gõ trong widget (ô tìm, ô nhập) → hoãn tới khi rời ô, không xoá mất chữ đang gõ.
  if (isTypingIn(body)) {
    deferUntilBlur(body, () => rerenderWidget(dv, id));
    return;
  }
  const prev = dv.widgetCleanups.get(id);
  if (prev) {
    prev();
    dv.widgetCleanups.delete(id);
  }
  body.empty();
  // Lớp đánh dấu nội dung (thay :has) do lần vẽ trước gắn lên thân thẻ — vẽ lại thì gắn lại nếu còn.
  body.removeClass("pd-cover-host", "pd-has-tb", "pd-has-sample");
  const def = dv.relationGuard(dv.registry.get(inst.type), inst);
  if (def) {
    const cleanup = renderSafely(inst.type, body, () => def.render(body, inst, {
      app: dv.app,
      editMode: dv.editMode,
      component: dv.renderCmp!,
      data: dashData(dv),
      store: dv.store,
      requestRerender: () => rerenderWidget(dv, id),
      updateConfig: (patch) => patchWidgetConfig(dv, id, patch),
      globalFilters: dv.filtersFor(inst.id),
      filtersForEntity: (id) => clausesFor(dv.filters.entries(), dv.entityOfWidget, id, dv.store.getRelations(), dv.relationFilters),
      labelSlot: (label) => labelSlot(dv, label),
      compareDefault: dv.tempCompare ?? dv.store.getActive()?.compare,
      copyStateLink: () => void dv.copyStateLink(),
      dispatchFilter: (clause) => dispatchFilter(dv, clause, id),
      setFilterGroup: (ownerId, clauses) => setFilterGroup(dv, ownerId, clauses),
      params: currentParams(dv),
      setParam: (name, value) => setParam(dv, name, value),
      resetInteractions: () => resetInteractions(dv, id),
      tempZoom: dv.tempZooms.get(id),
      setTempZoom: (zoom) => setTempZoom(dv, id, zoom),
      tempSort: dv.tempSorts.get(id),
      setTempSort: (sort) => setTempSort(dv, id, sort),
      tempDrill: dv.tempDrills.get(id),
      setTempDrill: (level) => setTempDrill(dv, id, level),
      tempMetrics: dv.tempMetrics.get(id),
      setTempMetrics: (t) => setTempMetrics(dv, id, t),
      openAppliedFilters: () => openAppliedFilters(dv, id),
      removeFilter: (clause) => removeFilter(dv, clause),
      openConfig: () => openConfig(dv, inst),
      widgetId: id,
      ownFilters: dv.filters.own(id),
      shouldAutoApplyFilter: dv.filters.shouldAutoApply(id),
    }));
    if (cleanup) dv.widgetCleanups.set(id, cleanup);
    decorateTitle(dv, body, inst);
    paintCrossRowOf(dv, body, inst);
    paintRowsNote(dv, body, inst);
  } else {
    body.setText(`? widget "${inst.type}"`);
  }
}
