// #63 màn 10 — "Mô hình dữ liệu" kiểu Power BI (prototype chart-contract-v3, phương án D):
// khung vẽ thẻ Entity + đường Quan hệ nối đúng cột khoá (∗ và 1, mũi tên giữa đường = hướng lọc),
// panel Thuộc tính + Dữ liệu, Quản lý Quan hệ, hộp Tạo/Sửa Quan hệ kiểm sống, Gợi ý từ wikilink,
// trạng thái Lệch (Q16) / Không dùng được (Q8). Quan hệ dùng chung mọi Dashboard, lưu ở data.json.
import { Notice } from "obsidian";
import { PdModal } from "../pd-modal";
import type { CollectionDef } from "../types";
import type { CollectionItem } from "../data/source-types";
import { matchStats, oneSideIndex, type RelationDef, type ResolveLink } from "../data/relations";
import { defaultTabId, modelTabs, tabRelations, type ModelTab } from "../data/model-tabs";
import { ALL_LAYOUT_ID, manualPositions, placeCards, suggestionsToDraw, type CardRole, fieldKind, fieldsOf, relationHealth, suggestRelations, type FieldKind, type ModelLayout } from "../data/relation-model";
import { inferFamily } from "../data/entity-schema";
import { describeCollectionSource } from "../data/source-summary";
import { formatEn } from "../data/format-number";
import { DashboardStore } from "../store";
import type { DataModelHost } from "./data-model-host";
import { button, fieldLabel, icon, rich, type RelItem } from "./data-model-parts";
import { renderDataPane, renderEntityProps, renderFieldProps, renderTabBar } from "./data-model-props";
import { renderEditDialog, renderLayoutDialog, renderManageDialog, type EditDraft, type LayoutDialog } from "./data-model-dialogs";
import { renderRelProps } from "./data-model-rel-props";
import { openAddEntity, renderCardMenu, renderDashDialog, renderDashEmpty, renderDashProps, tabDashboard, type DashDialog } from "./data-model-dashboard";
import { focusCardClass, focusView, renderEntityRels, suggestionMenu } from "./data-model-entity-rels";
import { vt } from "../i18n";

const CARD_W = 190;
const HEAD_H = 30;
const ROW_H = 24;
/** Chờ mỗi Entity nạp tối đa chừng này trước khi vẽ màn; nguồn chậm hơn vẽ lại khi về. */
const LOAD_WAIT_MS = 6000;
/** Thẻ chỉ hiện vài Field đầu (như prototype); "+N Field" mở hết. Field khoá của Quan hệ luôn hiện. */
const CARD_ROWS = 6;
/** Lưu vị trí thẻ sau khi thả, gom lại (không ghi data.json liên tục khi kéo). */
const SAVE_DEBOUNCE_MS = 600;

export type Selection = { k: "rel" | "ent" | "fld"; id: string } | null;

/** Mở thẳng với một Entity / Quan hệ chọn sẵn (vd từ nút "Mở Quan hệ lệch"). */
export interface DataModelOpenOpts {
  select?: Selection;
  /** Dashboard đang mở màn này → tab của dashboard đó chọn sẵn. */
  dashboardId?: string;
}

export class DataModelModal extends PdModal {
  readonly store: DashboardStore;
  private rows = new Map<string, CollectionItem[] | undefined>();
  private loaded = false;
  /** Vị trí thẻ của bố cục đang mở. */
  pos: Record<string, [number, number]> = {};
  /** Bố cục đang mở (tab dưới); mặc định "Tất cả Entity". */
  layoutId = ALL_LAYOUT_ID;
  /** Thẻ đã bấm "+N Field". */
  private expanded = new Set<string>();
  private saveTimer: number | null = null;
  /** Thẻ do máy tự xếp trong bố cục đang mở (người dùng chưa kéo) — lần mở sau xếp lại. */
  private auto = new Set<string>();
  zoom = 1;
  pan = { x: 0, y: 56 };
  sel: Selection;
  hintOff = false;
  query = "";
  openEnt = new Set<string>();
  /** Đang hỏi xác nhận xoá Quan hệ ở panel Thuộc tính. */
  delAsk: string | null = null;
  dialog: { kind: "manage"; mdel?: string } | { kind: "edit"; draft: EditDraft; editId?: string } | LayoutDialog | DashDialog | null = null;
  /** Gợi ý đã bấm Bỏ qua (trong phiên mở hộp này). */
  private dismissed = new Set<string>();
  /** #75 màn 19 — Entity đang xem Quan hệ (tab Dashboard); null = không xem. */
  focus: string | null = null;
  /** Điểm giữa mỗi đường nối vừa vẽ (toạ độ khung vẽ) — để "Hiện trên canvas". */
  mids: Record<string, [number, number]> = {};
  items: RelItem[] = [];
  private innerEl!: HTMLElement;
  private stageEl?: HTMLElement;
  private svgEl?: SVGSVGElement;
  /** Bỏ qua cú bấm ngay sau khi kéo (kéo nền/thẻ không phải chọn). */
  private moved = false;
  private unsubscribe: (() => void) | null = null;
  private openedFrom?: string;

  constructor(readonly host: DataModelHost, opts: DataModelOpenOpts = {}) {
    super(host.app);
    this.store = host.store;
    this.sel = opts.select ?? null;
    this.openedFrom = opts.dashboardId;
    this.modalEl.addClass("pd-mdl");
  }

  readonly resolve: ResolveLink = (lp) => this.app.metadataCache.getFirstLinkpathDest(lp, "")?.path;

  entities(): CollectionDef[] {
    return this.store.getCollections();
  }

  /** Dashboard mở màn này (hoặc đang hoạt động) — chip "Dashboard: <tên>" ghi "· đang mở". */
  openedDashboardId(): string | undefined {
    return this.openedFrom ?? this.store.getActiveId() ?? undefined;
  }

  rowsOf = (id: string): CollectionItem[] | undefined => this.rows.get(id);
  nameOf = (id: string): string => this.store.getCollection(id)?.name ?? id;

  famOf(id: string): string {
    const c = this.store.getCollection(id);
    return (c?.schema?.family ?? inferFamily(c?.source)) === "document" ? "Note" : vt("Bảng");
  }

  iconOf(id: string): string {
    return this.famOf(id) === "Note" ? "file-text" : "table";
  }

  srcOf(id: string): string {
    const c = this.store.getCollection(id);
    return c ? describeCollectionSource(c) : "";
  }

  /** Field của thẻ: Tên note trước, rồi property thật; Field khoá của Quan hệ luôn có mặt (kể cả khi lệch). */
  fieldsOfEntity(id: string): string[] {
    const rows = this.rows.get(id);
    const keys = rows ? [...fieldsOf(rows)].filter((k) => k !== "title") : [];
    const keyed = this.items.flatMap((i) => [i.rel.fromEntity === id ? i.rel.fromField : "", i.rel.toEntity === id ? i.rel.toField : ""]).filter((k) => k && k !== "title");
    return ["title", ...new Set([...keyed, ...keys])];
  }

  /** Field hiện trên thẻ: Tên note + Field khoá trước, cắt còn CARD_ROWS trừ khi đã mở "+N Field". */
  cardFields(id: string): { fields: string[]; hidden: number } {
    const all = this.fieldsOfEntity(id);
    if (this.expanded.has(id) || all.length <= CARD_ROWS) return { fields: all, hidden: 0 };
    return { fields: all.slice(0, CARD_ROWS), hidden: all.length - CARD_ROWS };
  }

  private cardHeight(id: string): number {
    const { fields, hidden } = this.cardFields(id);
    return HEAD_H + (fields.length + (hidden ? 1 : 0)) * ROW_H + 6;
  }

  /** Tab dưới: Tất cả Entity → mỗi Dashboard (suy từ widget, luôn mới) → bố cục "+". */
  tabs(): ModelTab[] {
    return modelTabs(this.store.getAll(), this.store.getModelLayouts(), this.store.getRelations(), this.entities().map((c) => c.id), this.store.getViews());
  }

  currentTab(): ModelTab {
    const tabs = this.tabs();
    return tabs.find((t) => t.id === this.layoutId) ?? tabs[0];
  }

  /** Vị trí thẻ đã lưu của tab đang mở (chưa lưu = rỗng; tab dashboard lưu theo id `dash:<id>`). */
  currentLayout(): ModelLayout {
    return this.store.getModelLayouts().find((l) => l.id === this.layoutId) ?? { id: this.layoutId, name: "", positions: {} };
  }

  /** Entity hiện trên khung vẽ của tab đang mở. */
  shown(): string[] {
    return this.currentTab().entityIds;
  }

  /** Entity giới hạn Quan hệ/Gợi ý; undefined = Tất cả Entity. */
  private tabScope(): string[] | undefined {
    return this.currentTab().kind === "all" ? undefined : this.shown();
  }

  /** Đổi tab: nạp vị trí đã lưu, tự xếp Entity chưa có vị trí. */
  switchLayout(id: string): void {
    this.flushSave();
    this.layoutId = id;
    this.focus = null;
    this.pos = manualPositions(this.currentLayout());
    this.auto = new Set();
    this.layout();
    this.render();
  }

  /** Ghi vị trí thẻ của bố cục đang mở (gom SAVE_DEBOUNCE_MS). */
  private scheduleSave(): void {
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.flushSave(), SAVE_DEBOUNCE_MS);
  }

  private flushSave(): void {
    if (this.saveTimer === null) return;
    window.clearTimeout(this.saveTimer);
    this.saveTimer = null;
    const cur = this.currentLayout();
    const keep = new Set(this.shown());
    const positions = Object.fromEntries(Object.entries(this.pos).filter(([k]) => keep.has(k)));
    this.store.saveModelLayout({ ...cur, positions, auto: [...this.auto].filter((k) => keep.has(k)) }).catch((err) => console.error(vt("[PieDashboard] lưu bố cục Mô hình dữ liệu lỗi"), err));
  }

  kindOf(id: string, f: string): FieldKind {
    return f === "title" ? "text" : fieldKind(this.rows.get(id) ?? [], f);
  }

  /** Nạp bản ghi một Entity (cả Entity vừa tạo từ hộp Thêm Entity); đã vẽ màn thì vẽ lại khi về. */
  loadEntity(c: CollectionDef): Promise<void> {
    return this.host.data.load(c.source, undefined, { view: "table" }).then(
      (rows) => {
        this.rows.set(c.id, rows);
        if (this.loaded) this.render();
      },
      (err) => {
        console.error(vt("[PieDashboard] Mô hình dữ liệu: nạp Entity {name} lỗi", { name: c.name }), err);
        this.rows.set(c.id, undefined);
      }
    );
  }

  async onOpen(): Promise<void> {
    this.innerEl = this.contentEl.createDiv({ cls: "pd-mdl-inner" });
    this.innerEl.createDiv({ cls: "pd-mdp-empty", text: vt("Đang nạp dữ liệu các Entity…") });
    // Một nguồn từ xa treo (NocoDB bảng lớn) không được giữ cả màn ở "Đang nạp": quá LOAD_WAIT_MS thì vẽ trước, nguồn đó về sau vẽ lại.
    await Promise.all(this.entities().map((c) => Promise.race([this.loadEntity(c), new Promise<void>((r) => window.setTimeout(r, LOAD_WAIT_MS))])));
    this.loaded = true;
    this.layoutId = defaultTabId(this.tabs(), this.openedFrom, this.store.getActiveId());
    // Widget / Quan hệ đổi khi màn đang mở → tab dashboard và đường nối cập nhật theo.
    this.unsubscribe = this.store.onChange(() => {
      this.layout();
      this.render();
    });
    this.pos = manualPositions(this.currentLayout());
    this.auto = new Set();
    this.layout();
    // Tab Dashboard mở với panel "Entity của Dashboard" (prototype màn 15), không chọn sẵn Quan hệ.
    if (!this.sel && this.currentTab().kind !== "dashboard") this.sel = this.items[0] ? { k: "rel", id: this.items[0].id } : this.entities()[0] ? { k: "ent", id: this.entities()[0].id } : null;
    this.render();
  }

  /** Dựng lại danh sách Quan hệ + Gợi ý từ store và dữ liệu đã nạp. */
  rebuildItems(): void {
    const scope = this.tabScope();
    const inScope = scope ? new Set(scope) : null;
    const stored: RelItem[] = tabRelations(this.store.getRelations(), scope).map((rel) => {
      const from = this.rows.get(rel.fromEntity);
      const to = this.rows.get(rel.toEntity);
      const health = relationHealth(rel, from && fieldsOf(from), to && fieldsOf(to), from, to);
      const stats = health.state === "ok" && from && to ? matchStats(from, rel, oneSideIndex(to, rel.toField), this.resolve) : undefined;
      return { id: rel.id, rel, stored: true, state: health.state, health, stats };
    });
    this.items = [...stored, ...this.suggestionItems(inScope)];
  }

  /** Gợi ý từ wikilink giữa các Entity đã nạp (trong `scope`, mặc định mọi Entity), bỏ Gợi ý đã Bỏ qua. */
  suggestionItems(scope?: Set<string> | null): RelItem[] {
    const loaded = this.entities().filter((c) => this.rows.get(c.id) && (!scope || scope.has(c.id))).map((c) => ({ id: c.id, rows: this.rows.get(c.id)! }));
    return suggestRelations(loaded, this.store.getRelations(), this.resolve)
      .map((s) => {
        const id = `sug:${s.fromEntity}:${s.fromField}:${s.toEntity}`;
        const rel: RelationDef = { id, fromEntity: s.fromEntity, fromField: s.fromField, toEntity: s.toEntity, toField: s.toField };
        const to = this.rows.get(s.toEntity) ?? [];
        const stats = s.multi ? undefined : matchStats(this.rows.get(s.fromEntity) ?? [], rel, oneSideIndex(to, "title"), this.resolve);
        return { id, rel, stored: false, state: s.multi ? ("multi" as const) : ("suggest" as const), suggestion: s, stats };
      })
      .filter((i) => !this.dismissed.has(i.id));
  }

  /** Xếp Entity chưa có vị trí đã lưu: phía nhiều cột trái, phía một cột giữa, Entity chưa nối xếp lưới bên phải. */
  private layout(): void {
    this.rebuildItems();
    const missing = this.shown().filter((id) => !this.pos[id]);
    if (!missing.length) return;
    const placed = Object.entries(this.pos);
    // Thẻ người dùng đã kéo giữ nguyên; thẻ tự xếp đặt bên dưới chúng.
    const top = placed.length ? Math.max(...placed.map(([id, p]) => p[1] + this.cardHeight(id))) + 60 : 24;
    const many = new Set(this.items.filter((i) => i.stored).map((i) => i.rel.fromEntity));
    const one = new Set(this.items.filter((i) => i.stored).map((i) => i.rel.toEntity));
    const role = (id: string): CardRole => (one.has(id) ? "one" : many.has(id) ? "many" : "rest");
    const next = placeCards(missing, role, (id) => this.cardHeight(id), top);
    this.pos = { ...this.pos, ...next };
    for (const id of Object.keys(next)) this.auto.add(id);
    this.scheduleSave();
  }

  render(): void {
    if (!this.loaded) return;
    this.rebuildItems();
    const el = this.innerEl;
    el.empty();
    this.renderTop(el);
    const body = el.createDiv({ cls: "pd-mdl-body" });
    this.renderCanvas(body);
    this.renderProps(body.createDiv({ cls: "pd-mdl-pane" }));
    renderDataPane(this, body.createDiv({ cls: "pd-mdl-pane pd-mdl-data" }));
    renderTabBar(this, el);
    if (this.dialog?.kind === "manage") renderManageDialog(this, el);
    if (this.dialog?.kind === "edit") renderEditDialog(this, el);
    if (this.dialog?.kind === "layout") renderLayoutDialog(this, el);
    renderDashDialog(this, el);
  }

  private renderTop(el: HTMLElement): void {
    const top = el.createDiv({ cls: "pd-mdl-top" });
    const title = top.createDiv({ cls: "pd-mdl-title" });
    icon(title, "workflow");
    title.createEl("b", { text: vt("Mô hình dữ liệu") });
    const nRel = this.items.filter((i) => i.stored).length;
    const dash = this.currentTab().kind === "dashboard";
    const nSug = this.items.filter((i) => i.state === "suggest").length;
    title.createEl("small", {
      text: dash
        ? vt("{name}{v1} · {length} Entity · {nRel} Quan hệ{v4} · Quan hệ dùng chung mọi Dashboard", { name: this.currentTab().name, v1: focusView(this) ? vt(" · đang xem Quan hệ của {v0}", { v0: this.nameOf(this.focus!) }) : "", length: this.shown().length, nRel, v4: nSug ? vt(" · {nSug} gợi ý", { nSug }) : "" })
        : vt("{length} Entity · {nRel} Quan hệ · dùng chung mọi Dashboard", { length: this.shown().length, nRel }),
    });
    const tools = top.createDiv({ cls: "pd-mdl-tools" });
    if (dash) button(tools, vt("Thêm Entity"), () => openAddEntity(this), "pd-mdl-tb", "plus");
    button(tools, vt("Quản lý Quan hệ"), () => this.setDialog({ kind: "manage" }), "pd-mdl-tb", "table");
    const sugs = this.items.filter((i) => !i.stored);
    const detect = button(tools, vt("Tự phát hiện "), () => {
      if (sugs[0]) this.select({ k: "rel", id: sugs[0].id });
      else new Notice(vt("Không tìm thấy Quan hệ nào từ wikilink"));
    }, "pd-mdl-tb", "search");
    detect.createSpan({ cls: "pd-mdl-badge", text: String(sugs.length) });
    tools.createSpan({ cls: "pd-mdl-sep" });
    button(tools, "−", () => this.zoomBy(-0.1), "pd-mdl-tb");
    tools.createSpan({ cls: "pd-mdl-zv", text: `${Math.round(this.zoom * 100)}%` });
    button(tools, "+", () => this.zoomBy(0.1), "pd-mdl-tb");
    button(tools, vt("Vừa khung"), () => this.fit(), "pd-mdl-tb");
    tools.createSpan({ cls: "pd-mdl-sep" });
    button(tools, vt("Xong"), () => this.close(), "pd-cfgx-btn is-primary");
  }

  /* ---------------- Khung vẽ ---------------- */

  private canvasEl?: HTMLElement;

  private renderCanvas(body: HTMLElement): void {
    const canvas = body.createDiv({ cls: "pd-mdl-canvas" });
    this.canvasEl = canvas;
    const dash = this.currentTab().kind === "dashboard";
    if (dash && !this.shown().length) return renderDashEmpty(this, canvas);
    if (!this.hintOff && (!dash || this.shown().length > 1)) {
      const hint = canvas.createDiv({ cls: "pd-mdl-hint" });
      icon(hint, "link");
      const t = hint.createSpan();
      rich(t, [[vt("Tạo Quan hệ:")], vt(" kéo một Field rồi thả lên Field của Entity khác.{v0}", { v0: dash ? "" : vt(" Bấm đúp đường nối để sửa.") })]);
      if (dash && this.items.some((i) => i.state === "suggest")) t.appendText(vt(" Đường chấm có dấu + là Gợi ý, bấm để xem."));
      const x = hint.createEl("button", { cls: "clickable-icon", attr: { "aria-label": vt("Ẩn gợi ý") } });
      icon(x, "x");
      x.onclick = () => {
        this.hintOff = true;
        this.render();
      };
    }
    const stage = canvas.createDiv({ cls: "pd-mdl-stage" });
    this.stageEl = stage;
    this.applyTransform();
    this.svgEl = stage.createSvg("svg");
    this.renderLines();
    for (const id of this.shown()) this.renderCard(stage, id);
    this.bindCanvas(canvas);
  }

  private applyTransform(): void {
    if (this.stageEl) this.stageEl.style.transform = `translate(${this.pan.x}px,${this.pan.y}px) scale(${this.zoom})`;
  }

  private anchor(e: string, f: string, side: "l" | "r"): [number, number] {
    const [x, y] = this.pos[e] ?? [0, 0];
    const i = this.cardFields(e).fields.indexOf(f);
    return [side === "r" ? x + CARD_W : x, i < 0 ? y + HEAD_H / 2 : y + HEAD_H + i * ROW_H + ROW_H / 2];
  }

  /** Đường nối (prototype pbLine): tách ngang → nối cạnh đối diện; chồng ngang → cùng ra cạnh phải rồi vòng. */
  renderLines(): void {
    const svg = this.svgEl;
    if (!svg) return;
    svg.empty();
    const ns = "http://www.w3.org/2000/svg";
    const mk = <K extends keyof SVGElementTagNameMap>(p: Element, tag: K, attrs: Record<string, string>): SVGElementTagNameMap[K] => {
      const n = window.document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      p.appendChild(n);
      return n;
    };
    const shown = new Set(this.shown());
    // Gợi ý chưa nối: chỉ vẽ Gợi ý đang chọn, hoặc vài Gợi ý đầu khi không chọn Gợi ý nào (prototype).
    const fv = focusView(this);
    // Đang xem Quan hệ của một Entity: vẽ mọi Gợi ý của Entity đó (đường chấm), không giới hạn vài Gợi ý đầu.
    const drawSug = fv
      ? new Set(this.items.filter((i) => !i.stored && (i.rel.fromEntity === fv.focus || i.rel.toEntity === fv.focus)).map((i) => i.id))
      : suggestionsToDraw(this.items.filter((i) => !i.stored).map((i) => i.id), this.sel?.k === "rel" ? this.sel.id : undefined);
    this.mids = {};
    for (const it of this.items) {
      if (!it.stored && !drawSug.has(it.id)) continue;
      const r = it.rel;
      if (!shown.has(r.fromEntity) || !shown.has(r.toEntity) || !this.pos[r.fromEntity] || !this.pos[r.toEntity]) continue;
      const fx = this.pos[r.fromEntity][0];
      const tx = this.pos[r.toEntity][0];
      const sideF = fx + CARD_W < tx ? "r" : tx + CARD_W < fx ? "l" : "r";
      const sideT = fx + CARD_W < tx ? "l" : tx + CARD_W < fx ? "r" : "r";
      const [x1, y1] = this.anchor(r.fromEntity, r.fromField, sideF);
      const [x2, y2] = this.anchor(r.toEntity, r.toField, sideT);
      const loop = sideF === sideT;
      const vx = loop ? Math.max(x1, x2) + 36 : (x1 + x2) / 2;
      const d = `M${x1} ${y1} H${vx} V${y2} H${x2}`;
      const on = this.sel?.k === "rel" && this.sel.id === it.id;
      const dim = !!fv?.dim && r.fromEntity !== fv.focus && r.toEntity !== fv.focus;
      const g = mk(svg, "g", { class: `pd-mdl-ln is-${it.state}${on ? " is-on" : ""}${dim ? " pd-mdl-dim" : ""}`, "data-rel": it.id });
      this.mids[it.id] = [vx, (y1 + y2) / 2];
      mk(g, "path", { d });
      mk(g, "path", { d, class: "hit" });
      const lab = (x: number, y: number, sd: string, t: string) => {
        const out = x + (sd === "r" ? 18 : -18) - (sd === "r" ? 6 : -6);
        mk(g, "text", { class: "card", x: String(out), y: String(y - 5), "text-anchor": "middle" }).textContent = t;
      };
      lab(x1, y1, sideF, "∗");
      lab(x2, y2, sideT, it.state === "multi" ? "∗" : "1");
      const mid = mk(g, "g", { transform: `translate(${vx} ${(y1 + y2) / 2})` });
      mk(mid, "circle", { r: "8", class: "mid" });
      if (it.state === "multi" || it.state === "drift") mk(mid, "text", { class: "midt", y: "4", "text-anchor": "middle" }).textContent = "!";
      else if (it.state === "suggest" && this.currentTab().kind === "dashboard") mk(mid, "text", { class: "pd-mdl-plus", y: "4", "text-anchor": "middle" }).textContent = "+";
      else {
        // lọc chảy về phía nhiều (một chiều, phía một → phía nhiều)
        const dir = sideF === "r" ? (loop ? "down" : "left") : "right";
        mk(mid, "path", { class: "arr", d: dir === "left" ? "M3 -4 L-3 0 L3 4 Z" : dir === "right" ? "M-3 -4 L3 0 L-3 4 Z" : "M-4 -3 L0 3 L4 -3 Z" });
      }
      g.addEventListener("click", (e) => {
        e.stopPropagation();
        if (this.moved) return;
        if (fv && it.state === "suggest") suggestionMenu(this, it, e);
        else this.select({ k: "rel", id: it.id });
      });
      g.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        this.openEdit(it.id);
      });
      g.addEventListener("mouseenter", () => g.addClass("is-hot"));
      g.addEventListener("mouseleave", () => g.removeClass("is-hot"));
    }
  }

  private renderCard(stage: HTMLElement, id: string): void {
    const [x, y] = this.pos[id] ?? [0, 0];
    const rel = this.sel?.k === "rel" ? this.items.find((i) => i.id === this.sel!.id)?.rel : undefined;
    const fv = focusView(this);
    const fc = focusCardClass(fv, id);
    const card = stage.createDiv({ cls: "pd-mdl-card" });
    card.toggleClass("is-on", (this.sel?.k === "ent" && this.sel.id === id) || fc === "is-on");
    card.toggleClass("is-rel", (!!rel && (rel.fromEntity === id || rel.toEntity === id)) || fc === "is-rel");
    card.toggleClass("pd-mdl-dim", fc === "pd-mdl-dim");
    card.style.left = `${x}px`;
    card.style.top = `${y}px`;
    card.style.width = `${CARD_W}px`;
    const hd = card.createDiv({ cls: "pd-mdl-hd" });
    icon(hd, this.iconOf(id));
    hd.createSpan({ cls: "pd-mdl-hn", text: this.nameOf(id), attr: { "aria-label": this.nameOf(id) } });
    hd.createEl("small", { text: this.famOf(id) });
    const dash = this.currentTab().kind === "dashboard";
    if (dash) renderCardMenu(this, hd, id);
    // Tab Dashboard: bấm tiêu đề thẻ = Xem Quan hệ của Entity (màn 19).
    hd.onclick = () => !this.moved && (dash ? this.focusEntity(id) : this.select({ k: "ent", id }));
    this.dragCard(hd, card, id);
    const drift = this.items.filter((i) => i.state === "drift" && i.health?.field && ((i.health.side === "from" && i.rel.fromEntity === id) || (i.health.side === "to" && i.rel.toEntity === id)));
    const { fields, hidden } = this.cardFields(id);
    for (const f of fields) {
      const hi = !!rel && ((rel.fromEntity === id && rel.fromField === f) || (rel.toEntity === id && rel.toField === f));
      const row = card.createDiv({ cls: "pd-mdl-f" });
      row.toggleClass("is-hi", hi);
      row.toggleClass("is-on", this.sel?.k === "fld" && this.sel.id === `${id}|${f}`);
      const cand = fv?.cand.get(`${id}|${f}`);
      if (cand) {
        row.addClass("pd-mdl-cand");
        row.setAttr("aria-label", cand);
      }
      this.typeIcon(row, this.kindOf(id, f));
      row.createSpan({ text: fieldLabel(f) });
      if (drift.some((d) => d.health?.field === f)) row.createSpan({ cls: "pd-mdl-warn", text: "!", attr: { "aria-label": vt("Cột không còn trong nguồn") } });
      row.dataset.pdf = `${id}|${f}`;
      row.onclick = () => !this.moved && this.select({ k: "fld", id: `${id}|${f}` });
      this.dragLink(row, id, f);
    }
    if (hidden || this.expanded.has(id)) {
      const more = card.createDiv({ cls: "pd-mdl-more", text: hidden ? `+${hidden} Field` : vt("Thu gọn") });
      more.onclick = (e) => {
        e.stopPropagation();
        if (hidden) this.expanded.add(id);
        else this.expanded.delete(id);
        this.render();
      };
    }
  }

  typeIcon(parent: HTMLElement, k: FieldKind): void {
    if (k === "num") parent.createSpan({ cls: "pd-mdl-t", text: "Σ" });
    else if (k === "date") icon(parent, "calendar", "pd-mdl-t");
    else if (k === "link") icon(parent, "link", "pd-mdl-t");
    else parent.createSpan({ cls: "pd-mdl-t pd-mdl-tx", text: "Aa" });
  }

  private stagePoint(e: PointerEvent): [number, number] {
    const rc = this.stageEl!.getBoundingClientRect();
    return [(e.clientX - rc.left) / this.zoom, (e.clientY - rc.top) / this.zoom];
  }

  /** Kéo tiêu đề thẻ để xếp (chỉ đổi vị trí thẻ + vẽ lại đường, không dựng lại cả khung). */
  private dragCard(handle: HTMLElement, card: HTMLElement, id: string): void {
    handle.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.stopPropagation();
      const [sx, sy] = this.stagePoint(ev);
      const [ox, oy] = this.pos[id];
      this.moved = false;
      handle.setPointerCapture(ev.pointerId);
      const move = (e: PointerEvent) => {
        const [x, y] = this.stagePoint(e);
        if (Math.abs(x - sx) + Math.abs(y - sy) > 3) this.moved = true;
        this.pos = { ...this.pos, [id]: [Math.max(0, ox + x - sx), Math.max(0, oy + y - sy)] };
        card.style.left = `${this.pos[id][0]}px`;
        card.style.top = `${this.pos[id][1]}px`;
        this.renderLines();
      };
      const up = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", up);
        if (this.moved) {
          this.auto.delete(id);
          this.scheduleSave();
        }
        window.setTimeout(() => (this.moved = false));
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", up);
    });
  }

  /** Kéo một Field thả lên Field của Entity khác → hộp Tạo Quan hệ (cặp đã có → mở Sửa). */
  private dragLink(row: HTMLElement, eid: string, f: string): void {
    row.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.stopPropagation();
      const [sx, sy] = this.stagePoint(ev);
      this.moved = false;
      row.setPointerCapture(ev.pointerId);
      const ns = "http://www.w3.org/2000/svg";
      let ghost: SVGLineElement | null = null;
      const move = (e: PointerEvent) => {
        const [x, y] = this.stagePoint(e);
        if (Math.abs(x - sx) + Math.abs(y - sy) > 4) this.moved = true;
        if (!this.moved || !this.svgEl) return;
        if (!ghost) {
          ghost = window.document.createElementNS(ns, "line");
          ghost.setAttribute("class", "pd-mdl-ghost");
          this.svgEl.appendChild(ghost);
        }
        ghost.setAttribute("x1", String(sx));
        ghost.setAttribute("y1", String(sy));
        ghost.setAttribute("x2", String(x));
        ghost.setAttribute("y2", String(y));
      };
      const up = (e: PointerEvent) => {
        row.removeEventListener("pointermove", move);
        row.removeEventListener("pointerup", up);
        ghost?.remove();
        const wasMoved = this.moved;
        window.setTimeout(() => (this.moved = false));
        if (!wasMoved) return;
        const t = window.document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-pdf]");
        const [te, tf] = (t?.dataset.pdf ?? "").split("|");
        if (!te || te === eid) return;
        const ex = this.items.find((i) => i.stored && ((i.rel.fromEntity === eid && i.rel.toEntity === te) || (i.rel.fromEntity === te && i.rel.toEntity === eid)));
        if (ex) this.openEdit(ex.id);
        else this.setDialog({ kind: "edit", draft: { fromEntity: eid, fromField: f, toEntity: te, toField: tf } });
      };
      row.addEventListener("pointermove", move);
      row.addEventListener("pointerup", up);
    });
  }

  /** Kéo nền để di chuyển; cuộn để di chuyển; Ctrl/⌘ + cuộn để thu phóng quanh con trỏ. */
  private bindCanvas(canvas: HTMLElement): void {
    canvas.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 || (ev.target as HTMLElement).closest(".pd-mdl-card, .pd-mdl-hint, .pd-mdl-ln")) return;
      const sx = ev.clientX;
      const sy = ev.clientY;
      const p0 = { ...this.pan };
      this.moved = false;
      canvas.setPointerCapture(ev.pointerId);
      canvas.addClass("is-panning");
      const move = (e: PointerEvent) => {
        if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 3) this.moved = true;
        this.pan = { x: p0.x + e.clientX - sx, y: p0.y + e.clientY - sy };
        this.applyTransform();
      };
      const up = () => {
        canvas.removeEventListener("pointermove", move);
        canvas.removeEventListener("pointerup", up);
        canvas.removeClass("is-panning");
        window.setTimeout(() => (this.moved = false));
      };
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", up);
    });
    canvas.addEventListener(
      "wheel",
      (ev) => {
        ev.preventDefault();
        const r = canvas.getBoundingClientRect();
        if (ev.ctrlKey || ev.metaKey) {
          this.zoomAt(this.zoom * Math.exp(-ev.deltaY * 0.002), ev.clientX - r.left, ev.clientY - r.top);
          this.innerEl.querySelector(".pd-mdl-zv")?.setText(`${Math.round(this.zoom * 100)}%`);
        } else this.pan = { x: this.pan.x - ev.deltaX, y: this.pan.y - ev.deltaY };
        this.applyTransform();
      },
      { passive: false }
    );
  }

  private zoomAt(z1: number, mx: number, my: number): void {
    const z0 = this.zoom;
    const z = Math.max(0.3, Math.min(2, z1));
    this.pan = { x: mx - ((mx - this.pan.x) * z) / z0, y: my - ((my - this.pan.y) * z) / z0 };
    this.zoom = z;
  }

  private zoomBy(dz: number): void {
    const c = this.canvasEl;
    this.zoomAt(this.zoom + dz, (c?.clientWidth ?? 0) / 2, (c?.clientHeight ?? 0) / 2);
    this.render();
  }

  private fit(): void {
    const c = this.canvasEl;
    const ids = this.shown().filter((id) => this.pos[id]);
    if (!c || !ids.length) return;
    const bx = ids.map((id) => {
      const [x, y] = this.pos[id];
      return [x, y, x + CARD_W, y + this.cardHeight(id)];
    });
    const x0 = Math.min(...bx.map((b) => b[0]));
    const y0 = Math.min(...bx.map((b) => b[1]));
    const x1 = Math.max(...bx.map((b) => b[2]));
    const y1 = Math.max(...bx.map((b) => b[3]));
    const pad = 48;
    const z = Math.max(0.3, Math.min(1.2, (c.clientWidth - pad * 2) / (x1 - x0), (c.clientHeight - pad * 2) / (y1 - y0)));
    this.zoom = z;
    this.pan = { x: (c.clientWidth - (x1 - x0) * z) / 2 - x0 * z, y: (c.clientHeight - (y1 - y0) * z) / 2 - y0 * z };
    this.render();
  }

  /* ---------------- Panel Thuộc tính ---------------- */

  select(s: Selection): void {
    this.sel = s;
    this.delAsk = null;
    this.render();
  }

  /** #75 — Xem Quan hệ của Entity (null = bỏ chọn). */
  focusEntity(id: string | null): void {
    this.focus = id;
    this.sel = null;
    this.delAsk = null;
    this.render();
  }

  /** Chọn Quan hệ và cuộn khung vẽ để điểm giữa đường nối nằm giữa canvas. */
  showOnCanvas(id: string): void {
    this.select({ k: "rel", id });
    const mid = this.mids[id];
    const c = this.canvasEl;
    if (!mid || !c) return;
    this.pan = { x: c.clientWidth / 2 - mid[0] * this.zoom, y: c.clientHeight / 2 - mid[1] * this.zoom };
    this.applyTransform();
  }

  setDialog(d: DataModelModal["dialog"]): void {
    this.dialog = d;
    this.render();
  }

  /** Hộp bố cục: "+" tạo mới (chọn sẵn Entity đang chọn và Entity nối với nó), bấm đúp tab để sửa / xoá. */
  openLayoutDialog(editId?: string): void {
    const l = editId ? this.store.getModelLayouts().find((x) => x.id === editId) : undefined;
    let ids = l?.entityIds ?? [];
    if (!l) {
      const s = this.sel;
      const ent = s?.k === "ent" ? s.id : s?.k === "fld" ? s.id.split("|")[0] : undefined;
      const rel = s?.k === "rel" ? this.items.find((i) => i.id === s.id)?.rel : undefined;
      const seed = ent ? [ent] : rel ? [rel.fromEntity, rel.toEntity] : [];
      const linked = this.items.filter((i) => i.stored && seed.some((e) => i.rel.fromEntity === e || i.rel.toEntity === e)).flatMap((i) => [i.rel.fromEntity, i.rel.toEntity]);
      ids = [...new Set([...seed, ...linked])];
    }
    this.setDialog({ kind: "layout", editId, name: l?.name ?? "", ids: new Set(ids), q: "" });
  }

  /** Lưu bố cục từ hộp: giữ vị trí đang có của các Entity được chọn. */
  async saveLayout(d: LayoutDialog): Promise<void> {
    const name = d.name.trim();
    if (!name || !d.ids.size) return;
    const id = d.editId ?? DashboardStore.newMetaId("lay_");
    const old = this.store.getModelLayouts().find((x) => x.id === id);
    // Bố cục mới chỉ mang theo vị trí người dùng đã kéo; phần còn lại tự xếp gọn cho tập Entity mới.
    const src = old ? old.positions : Object.fromEntries(Object.entries(this.pos).filter(([k]) => !this.auto.has(k)));
    const positions = Object.fromEntries([...d.ids].filter((e) => src[e]).map((e) => [e, src[e]]));
    await this.store.saveModelLayout({ id, name, entityIds: [...d.ids], positions, auto: old?.auto?.filter((e) => d.ids.has(e)) ?? [] });
    this.dialog = null;
    this.switchLayout(id);
  }

  async deleteLayout(id: string): Promise<void> {
    // Bỏ lần lưu vị trí đang chờ của bố cục sắp xoá, không thì nó ghi đè sang "Tất cả Entity".
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = null;
    await this.store.removeModelLayout(id);
    this.dialog = null;
    this.switchLayout(ALL_LAYOUT_ID);
  }

  openEdit(id: string): void {
    const it = this.items.find((i) => i.id === id);
    if (!it) return;
    const { fromEntity, fromField, toEntity, toField } = it.rel;
    this.setDialog({ kind: "edit", draft: { fromEntity, fromField, toEntity, toField }, editId: it.stored ? id : undefined });
  }

  /** Widget/trường tính toán dùng Quan hệ này: hiện chỉ đếm được trường tính toán tham chiếu `[Entity phía một › Field]` trên phía nhiều. */
  usedBy(it: RelItem): string[] {
    if (!it.stored) return [];
    const fromName = this.nameOf(it.rel.fromEntity);
    const widgets = this.store.widgetsUsingRelation(it.rel).map((w) => `Widget ${typeof w.config?.title === "string" && w.config.title ? w.config.title : w.type}`);
    return [...widgets, ...this.store.deleteImpact(it.rel.toEntity).calculated.filter((c) => c.entityName === fromName).map((c) => vt("Trường tính toán {label}", { label: c.label }))];
  }

  async connect(it: RelItem): Promise<boolean> {
    const id = DashboardStore.newMetaId("rel_");
    const res = await this.store.addRelation({ ...it.rel, id });
    if (!res.ok) new Notice(res.reason || vt("Không tạo được Quan hệ"));
    else this.sel = { k: "rel", id };
    this.render();
    return res.ok;
  }

  async deleteRelation(id: string): Promise<void> {
    const it = this.items.find((i) => i.id === id);
    if (it && !it.stored) this.dismissed.add(id);
    else await this.store.removeRelation(id);
    this.delAsk = null;
    if (this.dialog?.kind === "manage") this.dialog = { kind: "manage" };
    this.rebuildItems();
    this.sel = this.currentTab().kind === "dashboard" ? null : this.items[0] ? { k: "rel", id: this.items[0].id } : this.entities()[0] ? { k: "ent", id: this.entities()[0].id } : null;
    this.render();
  }

  /** Lời báo của trạng thái Lệch / Không dùng được. */
  stateMessage(it: RelItem): Array<string | [string]> | null {
    if (it.state === "drift" && it.health) {
      const ent = it.health.side === "from" ? it.rel.fromEntity : it.rel.toEntity;
      return [vt("Cột "), [fieldLabel(it.health.field ?? "")], vt(" không còn trong nguồn của {v0}. Chọn cột khoá khác; không tự đổi để tránh nối sai.", { v0: this.nameOf(ent) })];
    }
    if (it.state === "multi") {
      const n = it.health?.multi ?? it.suggestion?.multi ?? 0;
      return [[vt("{v0} bản ghi", { v0: formatEn(n) })], vt(" có nhiều link trong "), [it.rel.fromField], vt(". Đây là nhiều–nhiều, chưa hỗ trợ.")];
    }
    return null;
  }

  private renderProps(pane: HTMLElement): void {
    const s = this.sel;
    const pp = pane.createDiv({ cls: "pd-mdp" });
    const fv = focusView(this);
    if (fv) return renderEntityRels(this, pp, fv.focus);
    if (s?.k === "rel") {
      const it = this.items.find((i) => i.id === s.id);
      if (it) return renderRelProps(this, pp, it);
    }
    if (s?.k === "ent" && this.store.getCollection(s.id)) return renderEntityProps(this, pp, s.id);
    if (s?.k === "fld") return renderFieldProps(this, pp, s.id);
    const d = tabDashboard(this);
    if (d) return renderDashProps(this, pp, d);
    pp.createDiv({ cls: "pd-mdp-empty", text: vt("Chọn một Quan hệ, Entity hoặc Field trên sơ đồ.") });
  }

  onClose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.flushSave();
    this.contentEl.empty();
  }
}
