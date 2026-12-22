// #73 (màn 16) — Quản lý dữ liệu mở theo một Dashboard: dòng Entity (đúng một nhãn), menu dòng, gắn/gỡ Entity tại chỗ.
// Tách khỏi data-manager-modal.ts để test qua đường render thật với phần tử giả. Mở modal khác (Sửa schema, Mô hình
// dữ liệu, xoá, cài đặt widget, hộp Thêm Entity) đi qua ctx — file này chỉ vẽ và gọi store gắn/gỡ (#72).
import { Menu, Notice, setIcon } from "obsidian";
import type { CollectionDef, DashboardDef, SavedViewDef, WidgetInstance } from "../types";
import type { RelationDef } from "../data/relations";
import { dashboardEntityIds } from "../data/dashboard-entities";
import { entityWidgetUse } from "../data/entity-widget-use";
import { inferFamily } from "../data/entity-schema";
import { describeCollectionSource } from "../data/source-summary";
import { formatEn } from "../data/format-number";
import { vt } from "../i18n";

/** Phần DashboardStore dùng ở đây (store thật thoả sẵn). */
export interface DashEntityStore {
  getAll(): DashboardDef[];
  getCollections(): CollectionDef[];
  getRelations(): RelationDef[];
  getViews(): SavedViewDef[];
  attachEntity(dashboardId: string, entityId: string): Promise<boolean>;
  detachEntity(dashboardId: string, entityId: string): Promise<{ ok: boolean; widgets: WidgetInstance[] }>;
}

export interface DashEntityUi {
  blocked: { id: string; widgets: WidgetInstance[]; via: string[] } | null;
  renaming: string | null;
}

export interface DashEntityCtx {
  store: DashEntityStore;
  dashboardId: string;
  dashboardName: string;
  showAll: boolean;
  ui: DashEntityUi;
  /** Vẽ lại danh sách (và số trên tab). */
  rerender(): void;
  editSchema?: (c: CollectionDef) => void;
  rename(c: CollectionDef, name: string): Promise<boolean>;
  openModel(c: CollectionDef): void;
  remove(c: CollectionDef): void;
  openWidget(w: WidgetInstance): void;
  openPicker(mode: "att" | "new"): void;
  countOf?: (c: CollectionDef) => Promise<number | undefined>;
  /** Thêm cảnh báo riêng vào mô tả dòng (placeholder chưa thay, #32). */
  decorate?(c: CollectionDef, descEl: HTMLElement): void;
}

/** Entity của Dashboard (#72) theo store hiện tại. */
export function dashMembers(store: DashEntityStore, dashboardId: string): Set<string> {
  const d = store.getAll().find((x) => x.id === dashboardId);
  return d ? dashboardEntityIds(d, store.getRelations(), store.getViews()) : new Set();
}

export function dashEntityList(ctx: Pick<DashEntityCtx, "store" | "dashboardId" | "showAll">): CollectionDef[] {
  const all = ctx.store.getCollections();
  if (ctx.showAll) return all;
  const m = dashMembers(ctx.store, ctx.dashboardId);
  return all.filter((c) => m.has(c.id));
}

/** "Bảng · Thư mục "x"" — loại + nguồn, như thẻ Mô hình dữ liệu. */
export function entityDesc(c: CollectionDef): string {
  const fam = (c.schema?.family ?? inferFamily(c.source)) === "document" ? "Note" : vt("Bảng");
  return `${fam} · ${describeCollectionSource(c)}`;
}

/** Thêm " · N bản ghi" khi đếm xong (đọc nguồn bất đồng bộ). */
export function appendCount(el: HTMLElement, c: CollectionDef, countOf?: (c: CollectionDef) => Promise<number | undefined>): void {
  void countOf?.(c).then((n) => n !== undefined && el.appendText(vt(" · {v0} bản ghi", { v0: formatEn(n) })), () => undefined);
}

/** Tên các Dashboard KHÁC có Entity này. */
export function usedElsewhere(store: DashEntityStore, dashboardId: string, entityId: string): string[] {
  const rels = store.getRelations();
  const views = store.getViews();
  return store.getAll().filter((d) => d.id !== dashboardId && dashboardEntityIds(d, rels, views).has(entityId)).map((d) => d.name);
}

function nameOf(store: DashEntityStore, id: string): string {
  return store.getCollections().find((c) => c.id === id)?.name ?? id;
}

function useOf(ctx: DashEntityCtx, entityId: string) {
  const d = ctx.store.getAll().find((x) => x.id === ctx.dashboardId);
  return entityWidgetUse(d ?? { widgets: [] }, entityId, ctx.store.getRelations(), ctx.store.getViews(), (id) => nameOf(ctx.store, id));
}

const widgetTitle = (w: WidgetInstance) => (typeof w.config?.title === "string" && w.config.title ? w.config.title : w.type);

/** Đúng MỘT nhãn mỗi dòng (spec #71). */
function renderTag(ctrl: HTMLElement, ctx: DashEntityCtx, c: CollectionDef, inDash: boolean): void {
  if (ctx.showAll) {
    const used = usedElsewhere(ctx.store, ctx.dashboardId, c.id);
    if (inDash) ctrl.createSpan({ cls: "pd-dm-tag is-man", text: vt("Dashboard này") });
    else ctrl.createSpan({ cls: "pd-dm-tag", text: used.length ? vt("Dùng ở: {v0}", { v0: used.join(", ") }) : vt("Chưa dashboard nào dùng") });
    return;
  }
  const u = useOf(ctx, c.id);
  if (!u.widgets.length) {
    ctrl.createSpan({ cls: "pd-dm-tag is-man", text: vt("Chưa dùng"), attr: { "aria-label": vt("Chưa có widget nào dùng") } });
    return;
  }
  const tip = u.widgets.map(widgetTitle).join(", ") + (u.via.length ? vt(" · qua Quan hệ {v0}", { v0: u.via.join(", ") }) : "");
  ctrl.createSpan({ cls: "pd-dm-tag is-use", text: vt("Widget dùng: {length}", { length: u.widgets.length }), attr: { "aria-label": tip } });
}

function iconBtn(parent: HTMLElement, cls: string, icon: string, label: string): HTMLElement {
  const b = parent.createDiv({ cls: `clickable-icon extra-setting-button ${cls}`, attr: { "aria-label": label } });
  setIcon(b, icon);
  return b;
}

export function renderDashEntityActions(el: HTMLElement, ctx: DashEntityCtx): void {
  const bar = el.createDiv({ cls: "pd-dm-acts" });
  bar.createEl("button", { cls: "mod-cta", text: vt("+ Thêm Entity") }).onclick = () => ctx.openPicker("new");
  bar.createEl("button", { text: vt("Gắn Entity có sẵn…") }).onclick = () => ctx.openPicker("att");
  bar.createSpan({ cls: "pd-config-hint", text: vt("Entity thêm từ đây tự gắn vào {dashboardName}.", { dashboardName: ctx.dashboardName }) });
}

export function renderDashEntityRows(container: HTMLElement, ctx: DashEntityCtx): void {
  const list = dashEntityList(ctx);
  if (!list.length) {
    container.createDiv({ cls: "pd-config-hint", text: vt("Chưa có entity nào.") });
    return;
  }
  const members = dashMembers(ctx.store, ctx.dashboardId);
  for (const c of list) {
    const row = container.createDiv({ cls: "setting-item pd-dm-ent" });
    const info = row.createDiv({ cls: "setting-item-info" });
    const nameEl = info.createDiv({ cls: "setting-item-name" });
    if (ctx.ui.renaming === c.id) renderRename(nameEl, ctx, c);
    else nameEl.setText(c.name);
    const desc = info.createDiv({ cls: "setting-item-description" });
    const descText = desc.createSpan({ text: entityDesc(c) });
    appendCount(descText, c, ctx.countOf);
    ctx.decorate?.(c, desc);
    const ctrl = row.createDiv({ cls: "setting-item-control" });
    renderTag(ctrl, ctx, c, members.has(c.id));
    if (ctx.editSchema) {
      const edit = ctx.editSchema;
      iconBtn(ctrl, "pd-dm-schema", "sliders-horizontal", vt("Sửa schema")).onclick = () => edit(c);
    }
    const more = iconBtn(ctrl, "pd-dm-more", "more-vertical", vt("Thêm"));
    more.onclick = (e: MouseEvent) => openRowMenu(e, ctx, c, members.has(c.id));
    if (ctx.ui.blocked?.id === c.id) renderBlock(container, ctx, c, ctx.ui.blocked);
  }
}

function openRowMenu(e: MouseEvent, ctx: DashEntityCtx, c: CollectionDef, inDash: boolean): void {
  const menu = new Menu();
  if (ctx.editSchema) {
    const edit = ctx.editSchema;
    menu.addItem((i) => i.setTitle(vt("Sửa schema")).setIcon("sliders-horizontal").onClick(() => edit(c)));
  }
  menu.addItem((i) =>
    i.setTitle(vt("Đổi tên")).setIcon("pencil").onClick(() => {
      ctx.ui.renaming = c.id;
      ctx.rerender();
    })
  );
  menu.addItem((i) => i.setTitle(vt("Mở trong Mô hình dữ liệu")).setIcon("network").onClick(() => ctx.openModel(c)));
  menu.addSeparator();
  if (inDash) menu.addItem((i) => i.setTitle(vt("Gỡ khỏi dashboard này")).setIcon("x").onClick(() => detach(ctx, c)));
  else menu.addItem((i) => i.setTitle(vt("Gắn vào dashboard này")).setIcon("link").onClick(() => attachOne(ctx, c)));
  menu.addItem((i) => i.setTitle(vt("Xoá Entity…")).setIcon("trash-2").setWarning(true).onClick(() => ctx.remove(c)));
  menu.showAtMouseEvent(e);
}

function renderRename(nameEl: HTMLElement, ctx: DashEntityCtx, c: CollectionDef): void {
  const input = nameEl.createEl("input", { cls: "pd-dm-rename", attr: { type: "text" } });
  input.value = c.name;
  let done = false;
  const finish = async (save: boolean) => {
    if (done) return;
    done = true;
    if (save && input.value !== c.name && !(await ctx.rename(c, input.value))) new Notice(vt("Tên entity không hợp lệ"));
    ctx.ui.renaming = null;
    ctx.rerender();
  };
  input.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Enter") void finish(true);
    else if (e.key === "Escape") {
      e.preventDefault();
      void finish(false);
    }
  });
  input.addEventListener("blur", () => void finish(true));
  window.setTimeout(() => input.select(), 0);
}

async function attachOne(ctx: DashEntityCtx, c: CollectionDef): Promise<void> {
  if (!(await ctx.store.attachEntity(ctx.dashboardId, c.id))) {
    new Notice(vt("Không gắn được Entity"));
    return;
  }
  new Notice(vt("Đã gắn {name} vào {dashboardName}.", { name: c.name, dashboardName: ctx.dashboardName }));
  ctx.rerender();
}

async function detach(ctx: DashEntityCtx, c: CollectionDef): Promise<void> {
  const use = useOf(ctx, c.id);
  // Widget dùng qua Quan hệ phía một (#72 không chặn) vẫn giữ Entity trong danh sách → chặn luôn ở đây cho khớp nhãn.
  if (use.widgets.length) {
    ctx.ui.blocked = { id: c.id, widgets: use.widgets, via: use.via };
    ctx.rerender();
    return;
  }
  const res = await ctx.store.detachEntity(ctx.dashboardId, c.id);
  if (!res.ok) {
    if (res.widgets.length) ctx.ui.blocked = { id: c.id, widgets: res.widgets, via: [] };
    else new Notice(vt("Không gỡ được Entity"));
    ctx.rerender();
    return;
  }
  const members = dashMembers(ctx.store, ctx.dashboardId);
  const rels = ctx.store
    .getRelations()
    .filter((r) => (r.fromEntity === c.id && members.has(r.toEntity)) || (r.toEntity === c.id && members.has(r.fromEntity)))
    .map((r) => `${nameOf(ctx.store, r.fromEntity)} → ${nameOf(ctx.store, r.toEntity)}`);
  const frag = createFragment((f) => {
    f.createSpan({ text: vt("Đã gỡ {name} khỏi {dashboardName}. Entity{v2} vẫn còn, dùng chung.", { name: c.name, dashboardName: ctx.dashboardName, v2: rels.length ? vt(" và Quan hệ {v0}", { v0: rels.join(", ") }) : "" }) });
    f.createEl("button", { text: vt("Hoàn tác") }).onclick = async () => {
      notice.hide();
      await ctx.store.attachEntity(ctx.dashboardId, c.id);
      ctx.rerender();
    };
  });
  const notice = new Notice(frag, 10000);
  ctx.rerender();
}

function renderBlock(container: HTMLElement, ctx: DashEntityCtx, c: CollectionDef, b: NonNullable<DashEntityUi["blocked"]>): void {
  const el = container.createDiv({ cls: "pd-dm-block" });
  el.createEl("b", { text: vt("Chưa gỡ được {name} khỏi {dashboardName}", { name: c.name, dashboardName: ctx.dashboardName }) });
  const via = b.via.length ? vt(" (qua Quan hệ {v0})", { v0: b.via.join(", ") }) : "";
  el.createSpan({ text: vt("{length} widget đang dùng{via}. Đổi nguồn hoặc xoá widget rồi gỡ lại. Entity không bị xoá.", { length: b.widgets.length, via }) });
  for (const w of b.widgets) {
    const row = el.createDiv({ cls: "pd-dm-row" });
    setIcon(row.createDiv({ cls: "pd-dm-row-ico" }), "bar-chart-3");
    const nm = row.createDiv({ cls: "pd-dm-row-nm" });
    nm.createEl("b", { text: widgetTitle(w) });
    nm.createSpan({ text: `Widget · ${ctx.dashboardName}` });
    row.createEl("button", { text: vt("Mở widget") }).onclick = () => ctx.openWidget(w);
  }
  el.createDiv({ cls: "pd-dm-bft" }).createEl("button", { text: vt("Đóng") }).onclick = () => {
    ctx.ui.blocked = null;
    ctx.rerender();
  };
}
