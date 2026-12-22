// #75 (spec #71, màn 19) — Xem Quan hệ của Entity trên tab Dashboard của Mô hình dữ liệu (prototype e19Panel):
// canvas làm sáng Entity đang xem + Entity nối với nó (phần còn lại mờ khi nó đã có Quan hệ), panel "Quan hệ của <Entity>"
// mỗi Quan hệ một khối (phía nhiều/một, lọc lan, khoá, % khớp, trạng thái, Dùng trong N widget, Sửa / Hiện trên canvas /
// Xoá có xác nhận + Hoàn tác), mục Gợi ý kèm Nối (gắn Entity bên kia vào Dashboard nếu chưa có), khối chưa có Quan hệ.
import { Menu, Notice } from "obsidian";
import { formatEn } from "../data/format-number";
import type { RelationDef } from "../data/relations";
import type { DataModelModal } from "./data-model-modal";
import { tabDashboard } from "./data-model-dashboard";
import { button, chip, fieldLabel, icon, REL_STATE, rich, section, type RelItem } from "./data-model-parts";
import { vt } from "../i18n";

/** Trạng thái canvas khi đang xem Quan hệ của một Entity. */
export interface FocusView {
  focus: string;
  /** Entity nối với Entity đang xem (cả qua Gợi ý). */
  near: Set<string>;
  /** Làm mờ phần không liên quan — chỉ khi Entity đã có Quan hệ (chưa có thì không mờ thẻ nào). */
  dim: boolean;
  /** `<entity>|<field>` của Field có thể làm khoá trên thẻ khác → chú thích. */
  cand: Map<string, string>;
}

const touches = (it: RelItem, f: string): boolean => it.rel.fromEntity === f || it.rel.toEntity === f;
const pctOf = (it: RelItem): string => (it.stats?.total ? `${formatEn(Math.round((it.stats.matched / it.stats.total) * 100))}%` : "");

/** null khi không xem Quan hệ (không ở tab Dashboard, hoặc Entity đã rời tab). */
export function focusView(m: DataModelModal): FocusView | null {
  const f = m.focus;
  if (!f || m.currentTab().kind !== "dashboard" || !m.shown().includes(f)) return null;
  const mine = m.items.filter((i) => touches(i, f) && (i.stored || i.state === "suggest"));
  const near = new Set(mine.flatMap((i) => [i.rel.fromEntity, i.rel.toEntity]));
  const cand = new Map<string, string>();
  for (const s of mine.filter((i) => !i.stored)) {
    const [oe, of, ff] = s.rel.fromEntity === f ? [s.rel.toEntity, s.rel.toField, s.rel.fromField] : [s.rel.fromEntity, s.rel.fromField, s.rel.toField];
    cand.set(`${oe}|${of}`, vt("Có thể nối với {v0}.{v1}", { v0: m.nameOf(f), v1: fieldLabel(ff) }));
  }
  return { focus: f, near, dim: mine.some((i) => i.stored), cand };
}

/** Lớp của thẻ khi đang xem Quan hệ. */
export function focusCardClass(v: FocusView | null, id: string): string {
  if (!v) return "";
  return id === v.focus ? "is-on" : v.near.has(id) ? "is-rel" : v.dim ? "pd-mdl-dim" : "";
}

/** Bấm đường Gợi ý khi đang xem Quan hệ → menu "Gợi ý · khớp N%": Nối… (hộp tạo điền sẵn) / Bỏ qua. */
export function suggestionMenu(m: DataModelModal, it: RelItem, e: MouseEvent): void {
  const menu = new Menu();
  menu.addItem((x) => x.setTitle(vt("Gợi ý · khớp {v0}", { v0: pctOf(it) })).setIsLabel(true));
  menu.addItem((x) => x.setTitle(vt("Nối…")).setIcon("link").onClick(() => m.openEdit(it.id)));
  menu.addItem((x) => x.setTitle(vt("Bỏ qua")).setIcon("x").onClick(() => void m.deleteRelation(it.id)));
  menu.showAtMouseEvent(e);
}

/** Panel "Quan hệ của <Entity>". */
export function renderEntityRels(m: DataModelModal, pp: HTMLElement, f: string): void {
  const name = m.nameOf(f);
  const shown = new Set(m.shown());
  const mine = m.items.filter((i) => i.stored && touches(i, f) && shown.has(i.rel.fromEntity) && shown.has(i.rel.toEntity));
  // Gợi ý tính trên mọi Entity: Entity bên kia chưa ở Dashboard vẫn gợi ý được, Nối sẽ gắn nó vào.
  const sugs = m.suggestionItems().filter((i) => i.state === "suggest" && touches(i, f));
  const hd = pp.createDiv({ cls: "pd-mdp-hd" });
  hd.createSpan({ cls: "pd-mdp-kind", text: "Entity" });
  const x = hd.createEl("button", { cls: "clickable-icon pd-mdl-e19x", attr: { "aria-label": vt("Bỏ chọn") } });
  icon(x, "x");
  x.onclick = () => m.focusEntity(null);
  const t = pp.createDiv({ cls: "pd-mdp-title" });
  icon(t, m.iconOf(f), "pd-mdp-eic");
  t.createEl("b", { text: vt("Quan hệ của {name}", { name }) });
  t.createEl("small", { cls: "pd-mdp-aside", text: formatEn(mine.length) });
  if (mine.length) {
    for (const it of mine) relRow(m, pp, it, f);
    suggestions(m, pp, sugs, f, shown);
    return;
  }
  suggestions(m, pp, sugs, f, shown);
  const empty = pp.createDiv({ cls: "pd-mdl-e19empty" });
  icon(empty, "workflow");
  empty.createEl("b", { text: vt("Entity này chưa có Quan hệ nào") });
  const other = m.shown().find((id) => id !== f) ?? m.entities().find((c) => c.id !== f)?.id;
  const create = button(empty, vt("+ Tạo Quan hệ"), () => {
    if (!other) return;
    const key = m.fieldsOfEntity(other).find((k) => k !== "title" && ["link", "text"].includes(m.kindOf(other, k))) ?? "title";
    m.setDialog({ kind: "edit", draft: { fromEntity: other, fromField: key, toEntity: f, toField: "title" } });
  }, "pd-cfgx-btn is-primary mod-cta");
  create.disabled = !other;
  empty.createSpan({ text: vt("Hoặc kéo một Field của {name} thả lên Field của Entity khác trên canvas.", { name }) });
}

function relRow(m: DataModelModal, pp: HTMLElement, it: RelItem, f: string): void {
  const r = it.rel;
  const a = m.nameOf(r.fromEntity);
  const b = m.nameOf(r.toEntity);
  const many = r.fromEntity === f;
  const o = many ? r.toEntity : r.fromEntity;
  const sec = pp.createEl("section", { cls: "pd-mdp-sec pd-mdl-e19r" });
  sec.toggleClass("is-on", m.sel?.k === "rel" && m.sel.id === it.id);
  const h = sec.createEl("header");
  const hs = h.createSpan();
  icon(hs, m.iconOf(o));
  hs.appendText(` ${m.nameOf(o)}`);
  chip(h, it.state);
  const dir = sec.createDiv({ cls: "pd-mdl-e19dir" });
  rich(dir, many ? [vt("{v0} là ", { v0: m.nameOf(f) }), [vt("phía nhiều ∗")], vt(", {v0} là phía một 1", { v0: m.nameOf(o) })] : [vt("{v0} là ", { v0: m.nameOf(f) }), [vt("phía một 1")], vt(", {v0} là phía nhiều ∗", { v0: m.nameOf(o) })]);
  dir.createEl("br");
  const em = dir.createEl("em");
  icon(em, "arrow-down");
  em.appendText(vt(" {b} lọc lan sang {a}", { b, a }));
  const key = sec.createDiv({ cls: "pd-mdl-e19key" });
  key.createEl("code", { text: fieldLabel(r.fromField) });
  key.appendText(" → ");
  key.createEl("code", { text: fieldLabel(r.toField) });
  const msg = m.stateMessage(it);
  if (msg) {
    const box = sec.createDiv({ cls: `pd-mdp-msg is-${REL_STATE[it.state][1]}` });
    icon(box, "alert-triangle");
    rich(box.createSpan(), msg);
    // Q16: không tự dò cột thay thế → người dùng tự chọn cột khoá khác.
    if (it.state === "drift") button(sec, vt("Chọn cột khác…"), () => m.openEdit(it.id), "pd-cfgx-btn is-primary mod-cta pd-mdl-e19fix");
  } else if (it.stats?.total) {
    const p = Math.round((it.stats.matched / it.stats.total) * 1000) / 10;
    const mt = sec.createDiv({ cls: "pd-mdl-e19m" });
    mt.createDiv({ cls: "pd-mdp-meter" }).createEl("i").style.width = `${p}%`;
    mt.createEl("b", { cls: "pd-mdl-e19p", text: `${formatEn(p, 0, 1)}%` });
    sec.createDiv({ cls: "pd-mdl-e19n", text: vt("{v0} / {v1} bản ghi", { v0: formatEn(it.stats.matched), v1: formatEn(it.stats.total) }) });
  }
  const widgets = m.store.widgetsUsingRelation(r);
  const use = sec.createDiv({ cls: "pd-mdl-e19use" });
  icon(use, "layout-dashboard");
  use.appendText(widgets.length ? vt(" Dùng trong {v0} widget", { v0: formatEn(widgets.length) }) : vt(" Chưa widget nào dùng"));
  if (widgets.length) use.setAttr("aria-label", widgets.map(widgetName).join(", "));
  const act = sec.createDiv({ cls: "pd-mdl-e19act" });
  button(act, vt("Sửa"), () => m.openEdit(it.id), "pd-cfgx-btn", "pencil");
  button(act, vt("Hiện trên canvas"), () => m.showOnCanvas(it.id));
  const trash = act.createEl("button", { cls: "clickable-icon pd-mdp-trash", attr: { "aria-label": vt("Xoá Quan hệ") } });
  icon(trash, "trash-2");
  trash.onclick = () => {
    m.delAsk = it.id;
    m.render();
  };
  if (m.delAsk === it.id) confirmDelete(m, sec, it);
}

const widgetName = (w: { type: string; config?: Record<string, unknown> }): string => (typeof w.config?.title === "string" && w.config.title ? w.config.title : w.type);

/** Xác nhận xoá: widget sẽ hỏng (theo Dashboard) + các Dashboard khác mất đường nối. */
function confirmDelete(m: DataModelModal, sec: HTMLElement, it: RelItem): void {
  const r = it.rel;
  const a = m.nameOf(r.fromEntity);
  const b = m.nameOf(r.toEntity);
  const broken = new Set(m.store.widgetsUsingRelation(r));
  const groups = m.store.getAll().map((d) => ({ name: d.name, ws: (d.widgets || []).filter((w) => broken.has(w)).map(widgetName) })).filter((g) => g.ws.length);
  const cur = m.currentTab().id;
  const other = m.tabs().filter((t) => t.kind === "dashboard" && t.id !== cur && t.entityIds.includes(r.fromEntity) && t.entityIds.includes(r.toEntity)).map((t) => t.name);
  const del = sec.createDiv({ cls: "pd-mdp-del pd-mdl-e19del" });
  del.createEl("b", { text: vt("Xoá Quan hệ {a} → {b}?", { a, b }) });
  const say = del.createSpan();
  if (groups.length) {
    say.appendText("Widget ");
    groups.forEach((g, i) => rich(say, [i ? "; " : "", [g.ws.join(", ")], ` (${g.name})`]));
    say.appendText(vt(" dùng Field qua Quan hệ này sẽ hiện khối lỗi tới khi sửa."));
  } else say.appendText(vt("Chưa widget nào dùng."));
  say.appendText(vt(" Quan hệ dùng chung{v0}. Dữ liệu trong vault không đổi.", { v0: other.length ? vt(": {v0} cũng mất đường nối này", { v0: other.join(", ") }) : "" }));
  const row = del.createDiv();
  button(row, vt("Huỷ"), () => {
    m.delAsk = null;
    m.render();
  });
  button(row, vt("Xoá Quan hệ"), () => void removeWithUndo(m, it.id, `${a} → ${b}`), "pd-cfgx-btn pd-mdl-danger");
}

/** Xoá Quan hệ ở mọi Dashboard; thông báo kèm Hoàn tác (thêm lại đúng Quan hệ cũ, cùng id). */
async function removeWithUndo(m: DataModelModal, id: string, label: string): Promise<void> {
  let hit: RelationDef | undefined;
  try {
    hit = await m.store.removeRelation(id);
  } catch (err) {
    console.error(vt("[PieDashboard] xoá Quan hệ lỗi"), err);
    new Notice(vt("Không xoá được Quan hệ {label}", { label }));
    return;
  }
  m.delAsk = null;
  m.sel = null;
  m.render();
  if (!hit) return;
  const rel = hit;
  const frag = createFragment((fr) => {
    fr.createSpan({ text: vt("Đã xoá Quan hệ {label} ở mọi Dashboard. ", { label }) });
    const undo = fr.createEl("button", { text: vt("Hoàn tác") });
    undo.onclick = async () => {
      notice.hide();
      const res = await m.store.addRelation(rel).catch((err) => {
        console.error(vt("[PieDashboard] Hoàn tác xoá Quan hệ lỗi"), err);
        return { ok: false, reason: undefined };
      });
      if (!res.ok) new Notice(res.reason || vt("Không khôi phục được Quan hệ {label}", { label }));
    };
  });
  const notice = new Notice(frag, 10000);
}

/** Mục Gợi ý: Entity › Field → Field, % khớp, phía; Entity chưa ở Dashboard thì Nối gắn nó vào. */
function suggestions(m: DataModelModal, pp: HTMLElement, sugs: RelItem[], f: string, shown: Set<string>): void {
  if (!sugs.length) return;
  const d = tabDashboard(m);
  const sec = section(pp, vt("Gợi ý"), (h) => h.createEl("small", { cls: "pd-mdp-aside", text: formatEn(sugs.length) }));
  const ul = sec.createEl("ul", { cls: "pd-mdp-list pd-mdl-e19sl" });
  for (const s of sugs) {
    const fromMe = s.rel.fromEntity === f;
    const o = fromMe ? s.rel.toEntity : s.rel.fromEntity;
    const [of, ff] = fromMe ? [s.rel.toField, s.rel.fromField] : [s.rel.fromField, s.rel.toField];
    const li = ul.createEl("li", { cls: "pd-mdl-e19s" });
    li.toggleClass("is-on", m.sel?.k === "rel" && m.sel.id === s.id);
    const box = li.createDiv();
    icon(box, "link");
    const sp = box.createSpan();
    const nm = sp.createEl("b", { text: `${m.nameOf(o)} › ` });
    nm.createEl("code", { text: fieldLabel(of) });
    nm.appendText(" → ");
    nm.createEl("code", { text: fieldLabel(ff) });
    sp.createEl("small", { text: vt("khớp {v0} · {v1} phía {v2}", { v0: pctOf(s), v1: m.nameOf(o), v2: fromMe ? vt("một") : vt("nhiều") }) });
    const out = !shown.has(o);
    if (out && d) sp.createEl("small", { text: vt("{v0} chưa ở Dashboard này: Nối sẽ gắn vào {name}.", { v0: m.nameOf(o), name: d.name }) });
    button(li, vt("Nối"), () => void connectAndAttach(m, s, out ? o : undefined), "pd-cfgx-btn is-primary mod-cta");
  }
}

async function connectAndAttach(m: DataModelModal, s: RelItem, attach: string | undefined): Promise<void> {
  if (!(await m.connect(s))) return;
  const d = tabDashboard(m);
  if (!attach || !d) return;
  try {
    await m.store.attachEntity(d.id, attach);
  } catch (err) {
    console.error(vt("[PieDashboard] gắn Entity khi Nối Gợi ý lỗi"), err);
    new Notice(vt("Không gắn được {v0} vào {name}", { v0: m.nameOf(attach), name: d.name }));
  }
}
