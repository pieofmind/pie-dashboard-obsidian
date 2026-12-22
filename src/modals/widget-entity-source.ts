// #76 (spec #71 Q3/Q5, màn 18) — ô "Nguồn" trong cài đặt Widget: "Entity của dashboard này" xếp trước,
// "Entity khác · N" thu gọn. Chọn Entity khác → ghi chú; Entity chỉ được gắn vào Dashboard khi widget được LƯU.
import { setIcon } from "obsidian";
import { fieldHint, fieldShell } from "../config-field-kit";
import type { CollectionDef, DashboardDef, SavedViewDef, WidgetInstance } from "../types";
import type { RelationDef } from "../data/relations";
import { dashboardEntityIds } from "../data/dashboard-entities";
import { referencedEntityIds } from "../data/relation-model";
import { describeCollectionSource } from "../data/source-summary";
import { inferFamily } from "../data/entity-schema";
import { vt } from "../i18n";

/** Phần store ô Nguồn cần đọc (DashboardStore thật thoả). */
export interface EntitySourceStore {
  getActive(): DashboardDef | null;
  getAll(): DashboardDef[];
  getCollections(): CollectionDef[];
  getRelations(): RelationDef[];
  getViews(): SavedViewDef[];
  attachEntity(dashboardId: string, entityId: string): Promise<boolean>;
}

interface Row { c: CollectionDef; tag: string; tip: string; used: boolean }

export interface EntitySourceCtx {
  dashboardName: string;
  selected?: CollectionDef;
  isOther: boolean;
  members: Row[];
  others: Row[];
  /** Quan hệ có sẵn giữa Entity đang chọn (khác) và Entity của Dashboard, dạng "A → B". */
  rels: string[];
  onPick: (id: string) => void;
}

const famOf = (c: CollectionDef) => ((c.schema?.family ?? inferFamily(c.source)) === "document" ? "Note" : vt("Bảng"));
const iconOf = (c: CollectionDef) => (famOf(c) === "Note" ? "file-text" : "table");
const titleOf = (w: WidgetInstance) => (typeof w.config?.title === "string" && w.config.title ? w.config.title : w.type);

/** Nhãn "Widget dùng: N" / "Chưa dùng" của một Entity trong Dashboard (luật nhãn #71). */
function usageRow(c: CollectionDef, d: DashboardDef, rels: RelationDef[], views: SavedViewDef[], name: (id: string) => string): Row {
  const names: string[] = [];
  const via = new Set<string>();
  for (const w of d.widgets || []) {
    const cfg = w.config || {};
    const view = views.find((v) => v.id === cfg.viewId);
    const own = [cfg.collectionId, view?.collectionId].filter((x): x is string => typeof x === "string");
    if (own.includes(c.id)) { names.push(titleOf(w)); continue; }
    if (!referencedEntityIds([w], rels, own).has(c.id)) continue;
    names.push(titleOf(w));
    for (const r of rels) if (r.toEntity === c.id && own.includes(r.fromEntity)) via.add(`${name(r.fromEntity)} → ${name(r.toEntity)}`);
  }
  if (!names.length) return { c, tag: vt("Chưa dùng"), tip: vt("Chưa có widget nào dùng"), used: false };
  return { c, tag: vt("Widget dùng: {length}", { length: names.length }), tip: names.join(", ") + (via.size ? vt(" · qua Quan hệ {v0}", { v0: [...via].join(", ") }) : ""), used: true };
}

/** Dựng dữ liệu ô Nguồn từ store + cfg của widget. */
export function entitySourceCtx(store: EntitySourceStore, cfg: Record<string, unknown>, onPick: (id: string) => void): EntitySourceCtx {
  const d = store.getActive();
  const rels = store.getRelations();
  const views = store.getViews();
  const all = store.getCollections();
  const nameOf = (id: string) => all.find((c) => c.id === id)?.name ?? id;
  const ids = d ? dashboardEntityIds(d, rels, views) : new Set<string>();
  const members = d ? all.filter((c) => ids.has(c.id)).map((c) => usageRow(c, d, rels, views, nameOf)) : [];
  const others = all.filter((c) => !ids.has(c.id)).map((c): Row => {
    const used = store.getAll().filter((x) => x.id !== d?.id && dashboardEntityIds(x, rels, views).has(c.id)).map((x) => x.name);
    return { c, tag: used.length ? vt("Dùng ở: {v0}", { v0: used.join(", ") }) : vt("Chưa dashboard nào dùng"), tip: "", used: !!used.length };
  });
  const selected = all.find((c) => c.id === cfg.collectionId);
  const isOther = !!selected && !ids.has(selected.id);
  const relNames = isOther
    ? rels.filter((r) => (r.fromEntity === selected.id && ids.has(r.toEntity)) || (r.toEntity === selected.id && ids.has(r.fromEntity))).map((r) => `${nameOf(r.fromEntity)} → ${nameOf(r.toEntity)}`)
    : [];
  return { dashboardName: d?.name ?? "", selected, isOther, members, others, rels: relNames, onPick };
}

/** Entity vừa chọn nằm ngoài Dashboard đang mở → trả id để gắn khi lưu; đã là Entity của Dashboard → undefined. */
export function attachOnSaveId(store: EntitySourceStore, id: string): string | undefined {
  const d = store.getActive();
  return d && !dashboardEntityIds(d, store.getRelations(), store.getViews()).has(id) ? id : undefined;
}

/** Gọi NGAY SAU khi widget được lưu: cfg lưu đúng Entity đang chờ thì gắn nó vào Dashboard đang mở. */
export function attachPickedEntity(store: EntitySourceStore | undefined, cfg: Record<string, unknown>, pending: string | undefined): void {
  const d = store?.getActive();
  if (store && d && pending && cfg.collectionId === pending) void store.attachEntity(d.id, pending);
}

function row(list: HTMLElement, r: Row, ctx: EntitySourceCtx, other: boolean): void {
  const el = list.createDiv({ cls: `pd-dm-row${r.c.id === ctx.selected?.id ? " is-on" : ""}`, attr: { role: "option" } });
  setIcon(el.createDiv({ cls: "pd-dm-row-ico" }), iconOf(r.c));
  const nm = el.createDiv({ cls: "pd-dm-row-nm" });
  nm.createEl("b", { text: r.c.name });
  nm.createSpan({ text: `${famOf(r.c)} · ${describeCollectionSource(r.c)}` });
  const cls = other ? "" : r.used ? " is-use" : " is-man";
  el.createSpan({ cls: `pd-esrc-tag${cls}`, text: r.tag, attr: r.tip ? { "aria-label": r.tip } : {} });
  el.onclick = () => ctx.onPick(r.c.id);
}

function paintPop(pop: HTMLElement, ctx: EntitySourceCtx, st: { more: boolean; q: string }): void {
  pop.empty();
  const q = pop.createEl("input", { cls: "pd-cfg-in pd-esrc-q", attr: { type: "text", placeholder: vt("Tìm Entity…") } });
  q.value = st.q;
  const list = pop.createDiv();
  const match = (r: Row) => !st.q.trim() || r.c.name.toLowerCase().includes(st.q.trim().toLowerCase());
  const paintList = () => {
    list.empty();
    const head = list.createDiv({ cls: "pd-esrc-gh" });
    head.createSpan({ text: vt("Entity của dashboard này") });
    head.createSpan({ text: String(ctx.members.length) });
    ctx.members.filter(match).forEach((r) => row(list, r, ctx, false));
    // Dashboard chưa có Entity nào, hoặc đang tìm → Entity khác mở luôn.
    const open = st.more || !ctx.members.length || !!st.q.trim();
    const more = list.createEl("button", { cls: "pd-esrc-more", attr: { type: "button", "aria-expanded": String(open) } });
    more.createSpan({ text: open ? "▾" : "▸" });
    more.appendText(vt(" Entity khác · {length}", { length: ctx.others.length }));
    more.onclick = () => { st.more = !open; paintList(); };
    if (!open) return;
    ctx.others.filter(match).forEach((r) => row(list, r, ctx, true));
    list.createDiv({ cls: "pd-cfg-hint pd-esrc-hint2", text: vt("Chọn Entity khác sẽ gắn nó vào {dashboardName} khi lưu widget.", { dashboardName: ctx.dashboardName }) });
  };
  // bodyEl nghe `input` để tự lưu — gõ tìm không phải sửa widget.
  q.addEventListener("input", (e) => { e.stopPropagation(); st.q = q.value; paintList(); });
  paintList();
}

function note(field: HTMLElement, ctx: EntitySourceCtx): void {
  if (!ctx.isOther || !ctx.selected) return;
  const n = field.createDiv({ cls: "pd-esrc-note" });
  setIcon(n.createSpan({ cls: "pd-esrc-note-ic" }), "link");
  const t = n.createSpan();
  t.appendText(vt("Lưu widget sẽ gắn "));
  t.createEl("b", { text: ctx.selected.name });
  t.appendText(vt(" vào "));
  t.createEl("b", { text: ctx.dashboardName });
  t.appendText(vt(". Entity vẫn dùng chung, không sao chép."));
  if (!ctx.rels.length) return;
  t.appendText(vt(" Quan hệ có sẵn "));
  t.createEl("b", { text: ctx.rels.join(", ") });
  t.appendText(vt(" sẽ hiện ở tab Dashboard."));
}

/** Vẽ ô Nguồn; `before` có (thẻ tóm tắt nguồn) thì đặt ô ngay trước nó. Chưa có nguồn → bộ chọn mở sẵn. */
export function renderEntitySourceField(host: HTMLElement, before: HTMLElement | null, ctx: EntitySourceCtx): void {
  const { field } = fieldShell(host, vt("Nguồn"), "pd-esrc");
  before?.before(field);
  fieldHint(field, vt("Entity của dashboard này xếp trước."));
  const cur = field.createDiv({ cls: "pd-cfg-in pd-esrc-cur", attr: { role: "button", tabindex: "0" } });
  setIcon(cur.createSpan({ cls: "pd-esrc-ic" }), ctx.selected ? iconOf(ctx.selected) : "database");
  cur.createSpan({ cls: "pd-esrc-nm", text: ctx.selected?.name ?? vt("Chọn Entity…") });
  if (ctx.selected) cur.createSpan({ cls: "pd-wp-badge", text: ctx.isOther ? vt("Entity khác") : vt("Dashboard này") });
  setIcon(cur.createSpan({ cls: "pd-esrc-chev" }), "chevron-down");
  const st = { more: false, q: "" };
  let pop: HTMLElement | null = null;
  const toggle = (open: boolean) => {
    cur.setAttribute("aria-expanded", String(open));
    if (!open) { pop?.remove(); pop = null; return; }
    pop = field.createDiv({ cls: "pd-pop pd-esrc-pop" });
    cur.after(pop);
    paintPop(pop, ctx, st);
  };
  cur.onclick = () => toggle(!pop);
  cur.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(!pop); } });
  if (!ctx.selected) toggle(true);
  note(field, ctx);
}
