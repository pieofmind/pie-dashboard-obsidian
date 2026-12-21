// #63 màn 10 — hai hộp nổi trên Mô hình dữ liệu: Quản lý Quan hệ, Tạo/Sửa Quan hệ (kiểm sống + xem trước khớp).
import { Notice } from "obsidian";
import { checkDraft, type RelationDraft } from "../data/relation-model";
import { matchStats, oneSideIndex } from "../data/relations";
import { formatEn } from "../data/format-number";
import { readProp } from "../data/derived-props";
import { DashboardStore } from "../store";
import type { DataModelModal } from "./data-model-modal";
import { button, chip, fieldLabel, icon, rich } from "./data-model-parts";

export type EditDraft = RelationDraft;

/** Trạng thái hộp bố cục (tab dưới): tên + tập Entity được chọn. */
export interface LayoutDialog {
  kind: "layout";
  editId?: string;
  name: string;
  ids: Set<string>;
  q: string;
}

/** Hộp "Bố cục mới" / sửa bố cục: tên, chọn Entity (có ô tìm), Lưu / Huỷ, Xoá khi sửa. */
export function renderLayoutDialog(m: DataModelModal, parent: HTMLElement): void {
  if (m.dialog?.kind !== "layout") return;
  const d = m.dialog;
  const dlg = shell(m, parent, d.editId ? "Sửa bố cục" : "Bố cục mới", "Một bố cục là một nhóm Entity cùng vị trí thẻ, để xem gọn khi có nhiều Entity.");
  const name = dlg.createEl("input", { cls: "pd-mdl-q", attr: { type: "text", placeholder: "Tên bố cục, vd Doanh thu & Ads" } });
  name.value = d.name;
  name.oninput = () => {
    d.name = name.value;
    save.disabled = !d.name.trim() || !d.ids.size;
  };
  const q = dlg.createEl("input", { cls: "pd-mdl-q", attr: { type: "text", placeholder: "Tìm Entity" } });
  q.value = d.q;
  const count = dlg.createDiv({ cls: "pd-mdl-dlgs" });
  const list = dlg.createDiv({ cls: "pd-mdl-lay-list" });
  const draw = () => {
    list.empty();
    count.setText(`Đã chọn ${d.ids.size} Entity`);
    const term = d.q.toLowerCase();
    for (const c of m.entities()) {
      if (term && !c.name.toLowerCase().includes(term)) continue;
      const row = list.createEl("label", { cls: "pd-mdl-lay-row" });
      const cb = row.createEl("input", { attr: { type: "checkbox" } });
      cb.checked = d.ids.has(c.id);
      cb.onchange = () => {
        if (cb.checked) d.ids.add(c.id);
        else d.ids.delete(c.id);
        count.setText(`Đã chọn ${d.ids.size} Entity`);
        save.disabled = !d.name.trim() || !d.ids.size;
      };
      icon(row, m.iconOf(c.id));
      row.createSpan({ text: c.name });
      row.createEl("small", { text: m.famOf(c.id) });
    }
  };
  q.oninput = () => {
    d.q = q.value;
    draw();
  };
  const ft = dlg.createDiv({ cls: "pd-mdl-acts pd-mdl-ft" });
  if (d.editId) {
    const id = d.editId;
    button(ft, "Xoá bố cục", () => void m.deleteLayout(id), "pd-cfgx-btn pd-mdl-danger");
  }
  ft.createDiv({ cls: "pd-cfgx-sp" });
  button(ft, "Huỷ", () => m.setDialog(null));
  const save = button(ft, d.editId ? "Lưu" : "Tạo bố cục", () => void m.saveLayout(d), "pd-cfgx-btn is-primary");
  save.disabled = !d.name.trim() || !d.ids.size;
  draw();
  window.setTimeout(() => name.focus());
}

/** Khung hộp nổi: nền mờ + tiêu đề + phụ đề + nút đóng; trả thân hộp. */
export function shell(m: DataModelModal, parent: HTMLElement, title: string, sub: string): HTMLElement {
  parent.createDiv({ cls: "pd-mdl-dlgbg" }).onclick = () => m.setDialog(null);
  const dlg = parent.createDiv({ cls: "pd-mdl-dlg" });
  const h = dlg.createDiv({ cls: "pd-mdl-dlgh" });
  const t = h.createDiv();
  t.createEl("b", { text: title });
  t.createDiv({ cls: "pd-mdl-dlgs", text: sub });
  const x = h.createEl("button", { cls: "clickable-icon pd-mdl-x", attr: { "aria-label": "Đóng" } });
  icon(x, "x");
  x.onclick = () => m.setDialog(null);
  return dlg;
}

/** Hộp "Quản lý Quan hệ": bảng mọi Quan hệ + Gợi ý; chọn dòng để Sửa / Xoá (Xoá qua bước xác nhận). */
export function renderManageDialog(m: DataModelModal, parent: HTMLElement): void {
  if (m.dialog?.kind !== "manage") return;
  const d = m.dialog;
  const dlg = shell(m, parent, "Quản lý Quan hệ", `${m.items.length} Quan hệ · dùng chung mọi Dashboard. Chọn một dòng để sửa hoặc xoá.`);
  const selId = m.sel?.k === "rel" && m.items.some((i) => i.id === m.sel!.id) ? m.sel.id : null;
  const wrap = dlg.createDiv({ cls: "pd-mdl-etw pd-mdl-etw-gap" });
  const tbl = wrap.createEl("table", { cls: "pd-mdl-et pd-mdl-mt" });
  const cg = tbl.createEl("colgroup");
  for (const w of ["30%", "29%", "10%", "7%", ""]) cg.createEl("col").style.width = w;
  const hr = tbl.createEl("thead").createEl("tr");
  for (const h of ["Từ · phía nhiều", "Tới · phía một", "Bản số", "Lọc", "Trạng thái"]) hr.createEl("th", { text: h });
  const tb = tbl.createEl("tbody");
  const side = (td: HTMLElement, e: string, k: string) => {
    const s = td.createSpan({ cls: "pd-mdl-mn" });
    icon(s, m.iconOf(e), "pd-mdl-ehi");
    s.createEl("b", { text: m.nameOf(e) });
    s.createEl("code", { text: fieldLabel(k) });
  };
  for (const it of m.items) {
    const tr = tb.createEl("tr");
    tr.toggleClass("is-on", selId === it.id);
    side(tr.createEl("td"), it.rel.fromEntity, it.rel.fromField);
    side(tr.createEl("td"), it.rel.toEntity, it.rel.toField);
    tr.createEl("td").createSpan({ cls: "pd-mdl-crd", text: "∗ : 1" });
    icon(tr.createEl("td").createSpan({ cls: "pd-mdl-dir", attr: { "aria-label": "Một chiều: phía một lọc phía nhiều" } }), "arrow-down");
    chip(tr.createEl("td"), it.state);
    tr.onclick = () => {
      m.sel = { k: "rel", id: it.id };
      m.render();
    };
  }
  if (d.mdel) {
    const it = m.items.find((i) => i.id === d.mdel);
    if (it) {
      const used = m.usedBy(it);
      const del = dlg.createDiv({ cls: "pd-mdl-del" });
      del.createEl("b", { text: `Xoá Quan hệ ${m.nameOf(it.rel.fromEntity)} → ${m.nameOf(it.rel.toEntity)}?` });
      del.createSpan({ text: `${used.length ? used.join(" · ") + " dùng Field qua Quan hệ này sẽ hiện khối lỗi tới khi sửa." : "Chưa widget nào dùng."} Dữ liệu trong vault không đổi.` });
      const row = del.createDiv();
      button(row, "Huỷ", () => m.setDialog({ kind: "manage" }));
      button(row, "Xoá Quan hệ", () => void m.deleteRelation(it.id), "pd-cfgx-btn pd-mdl-danger");
    }
  }
  const ft = dlg.createDiv({ cls: "pd-mdl-acts pd-mdl-ft" });
  button(ft, "Mới…", () => {
    const first = m.items.find((i) => !i.stored) ?? null;
    const ents = m.entities();
    const draft: EditDraft = first
      ? { fromEntity: first.rel.fromEntity, fromField: first.rel.fromField, toEntity: first.rel.toEntity, toField: first.rel.toField }
      : { fromEntity: ents[0]?.id ?? "", fromField: "title", toEntity: ents[1]?.id ?? ents[0]?.id ?? "", toField: "title" };
    m.setDialog({ kind: "edit", draft });
  }, "pd-cfgx-btn", "plus");
  const ed = button(ft, "Sửa…", () => selId && m.openEdit(selId));
  ed.disabled = !selId;
  const dl = button(ft, "Xoá", () => selId && m.setDialog({ kind: "manage", mdel: selId }), "pd-cfgx-btn pd-mdl-danger");
  dl.disabled = !selId;
  ft.createDiv({ cls: "pd-cfgx-sp" });
  button(ft, "Đóng", () => m.setDialog(null), "pd-cfgx-btn is-primary");
}

/** Giá trị ô bảng xem trước: wikilink thành nhãn link, nhiều link đánh dấu đỏ kèm số link. */
function cell(td: HTMLElement, v: unknown, isKey: boolean): void {
  const s = Array.isArray(v) ? v.map(String).join(", ") : v === undefined || v === null ? "" : `${v as string}`;
  const links = [...s.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map((x) => x[1]);
  if (links.length) for (const l of links) td.createSpan({ cls: "pd-mdl-lk", text: l });
  else td.setText(s || "…");
  if (isKey && links.length > 1) {
    td.addClass("is-bad");
    td.createSpan({ cls: "pd-mdl-cnt", text: `${links.length} link` });
  }
}

/** Hộp Tạo/Sửa Quan hệ: mỗi phía có ô chọn Entity + cột khoá; đổi là kiểm lại ngay và khoá nút Lưu khi lỗi. */
export function renderEditDialog(m: DataModelModal, parent: HTMLElement): void {
  if (m.dialog?.kind !== "edit") return;
  const { editId } = m.dialog;
  const others = m.store.getRelations().filter((r) => r.id !== editId);
  const chk = checkDraft(m.dialog.draft, m.rowsOf, others);
  const n = chk.draft;
  const a = m.nameOf(n.fromEntity);
  const b = m.nameOf(n.toEntity);
  const dlg = shell(m, parent, editId ? "Chỉnh sửa Quan hệ" : "Tạo Quan hệ", "Chọn Entity và cột khoá cho hai phía. Cột khoá được tô.");
  const setSide = (patch: Partial<RelationDraft>) => {
    if (m.dialog?.kind !== "edit") return;
    m.dialog = { ...m.dialog, draft: { ...n, ...patch } };
    m.render();
  };
  const table = (eid: string, key: string, side: "n" | "1") => {
    const eh = dlg.createDiv({ cls: "pd-mdl-eh" });
    icon(eh, m.iconOf(eid), "pd-mdl-ehi");
    const es = eh.createEl("select", { cls: "pd-cfg-in pd-cfg-select pd-mdl-sel", attr: { "aria-label": "Entity" } });
    for (const c of m.entities()) es.createEl("option", { value: c.id, text: c.name }).selected = c.id === eid;
    es.onchange = () => {
      const fields = m.fieldsOfEntity(es.value);
      // phía nhiều: mặc định cột link/chữ đầu tiên; phía một: Tên note.
      const firstKey = fields.find((f) => f !== "title" && ["link", "text"].includes(m.kindOf(es.value, f))) ?? "title";
      setSide(side === "n" ? { fromEntity: es.value, fromField: firstKey } : { toEntity: es.value, toField: "title" });
    };
    icon(eh, "key-round", "pd-mdl-selk");
    const ks = eh.createEl("select", { cls: "pd-cfg-in pd-cfg-select pd-mdl-sel", attr: { "aria-label": "Cột khoá" } });
    for (const f of m.fieldsOfEntity(eid)) ks.createEl("option", { value: f, text: fieldLabel(f) }).selected = f === key;
    ks.onchange = () => setSide(side === "n" ? { fromField: ks.value } : { toField: ks.value });
    eh.createEl("small", { text: `${m.famOf(eid)} · ${m.srcOf(eid)}` });
    eh.createSpan({ cls: "pd-mdl-side", text: side === "n" ? "Phía nhiều · ∗" : "Phía một · 1" });
    const fields = m.fieldsOfEntity(eid);
    const cols = fields.filter((f, i) => i < 4 || f === key);
    const tw = dlg.createDiv({ cls: "pd-mdl-etw" });
    const t = tw.createEl("table", { cls: "pd-mdl-et" });
    const hr = t.createEl("thead").createEl("tr");
    for (const c of cols) {
      const th = hr.createEl("th", { cls: c === key ? "is-key" : "" });
      if (c === key) icon(th, "key-round");
      th.appendText(`${c === key ? " " : ""}${fieldLabel(c)}`);
    }
    const tb = t.createEl("tbody");
    for (const r of (m.rowsOf(eid) ?? []).slice(0, 3)) {
      const tr = tb.createEl("tr");
      for (const c of cols) cell(tr.createEl("td", { cls: c === key ? "is-key" : "" }), c === "title" ? r.title : readProp(r.properties, c), side === "n" && c === key);
    }
  };
  table(n.fromEntity, n.fromField, "n");
  const join = dlg.createDiv({ cls: "pd-mdl-join" });
  join.createSpan({ text: fieldLabel(n.fromField) });
  icon(join, "arrow-down");
  join.createSpan({ text: fieldLabel(n.toField) });
  join.createEl("em", { text: `mỗi bản ghi ${a} trỏ tới đúng một ${b}` });
  table(n.toEntity, n.toField, "1");
  const eg = dlg.createDiv({ cls: "pd-mdl-eg" });
  // Bản số, hướng lọc, cách so khớp chỉ hỗ trợ một giá trị (Q6) → chữ chỉ đọc, không ô chọn giả.
  const ro = (label: string, text: string, tip: string) => {
    const l = eg.createEl("label", { text: label });
    l.createDiv({ cls: "pd-mdl-ro", attr: { "aria-label": tip } }).createSpan({ text });
  };
  ro("Bản số", "Nhiều – một (∗:1)", "Một – một và nhiều – nhiều chưa hỗ trợ");
  ro("Hướng lọc chéo", `Một chiều · ${b} → ${a}`, `${b} lọc ${a}. Hai chiều chưa hỗ trợ`);
  ro("So khớp khoá chữ", "Bỏ qua hoa thường & khoảng trắng", "Không khớp mờ");
  if (chk.swapped) rich(dlg.createDiv({ cls: "pd-mdl-swap" }), ["Đã tự đảo chiều: ", [b], " có khoá duy nhất nên là phía một."]);
  if (chk.error) {
    const msg = dlg.createDiv({ cls: "pd-mdl-msg is-bad" });
    icon(msg, "alert-triangle");
    rich(msg.createSpan(), chk.error);
  } else {
    const many = m.rowsOf(n.fromEntity) ?? [];
    const st = matchStats(many, { id: "", ...n }, oneSideIndex(m.rowsOf(n.toEntity) ?? [], n.toField), m.resolve);
    const p = st.total ? Math.round((st.matched / st.total) * 1000) / 10 : 0;
    dlg.createDiv({ cls: "pd-mdl-bar" }).createEl("i").style.width = `${p}%`;
    dlg.createDiv({ cls: "pd-mdl-bartxt", text: `${formatEn(st.matched)} / ${formatEn(st.total)} bản ghi phía nhiều tìm được đúng một ${b}. Phần còn lại vào nhóm "Không khớp".` });
  }
  // #74 — Quan hệ dùng chung (ADR-0013): ghi rõ ngay trong hộp tạo/sửa.
  const share = dlg.createDiv({ cls: "pd-mdl-note" });
  icon(share, "workflow");
  rich(share.createSpan(), ["Quan hệ ", ["dùng chung mọi Dashboard"], `: Dashboard nào có cả ${a} và ${b} cũng thấy đường nối này.`]);
  const ft = dlg.createDiv({ cls: "pd-mdl-acts pd-mdl-ft" });
  ft.createDiv({ cls: "pd-cfgx-sp" });
  button(ft, "Huỷ", () => m.setDialog(null));
  const save = button(ft, editId ? "Lưu" : "Tạo Quan hệ", () => void doSave(), "pd-cfgx-btn is-primary");
  save.disabled = !!chk.error;
  const doSave = async () => {
    if (chk.error) return;
    const res = editId ? await m.store.updateRelation({ id: editId, ...n }) : await m.store.addRelation({ id: DashboardStore.newMetaId("rel_"), ...n });
    if (!res.ok) {
      new Notice(res.reason || "Không lưu được Quan hệ");
      return;
    }
    m.dialog = null;
    m.rebuildItems();
    const saved = m.items.find((i) => i.stored && i.rel.fromEntity === n.fromEntity && i.rel.toEntity === n.toEntity);
    m.select(saved ? { k: "rel", id: saved.id } : null);
  };
}
