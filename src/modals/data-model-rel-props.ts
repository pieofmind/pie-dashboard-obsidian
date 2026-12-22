// #63 màn 10 — panel Thuộc tính khi chọn một Quan hệ / Gợi ý (tách khỏi data-model-modal.ts).
// #74 màn 15 — trên tab Dashboard: Gợi ý ghi "Gợi ý Quan hệ" + lời khớp, mục Phạm vi, nút Bỏ qua gợi ý (prototype eProps).
import { formatEn } from "../data/format-number";
import type { DataModelModal } from "./data-model-modal";
import { button, chip, fieldLabel, icon, kv, REL_STATE, rich, section, type RelItem } from "./data-model-parts";
import { vt } from "../i18n";

function endRow(m: DataModelModal, parent: HTMLElement, e: string, key: string, mark: string): void {
  const end = parent.createDiv({ cls: "pd-mdp-end" });
  icon(end, m.iconOf(e), "pd-mdp-eic");
  const nm = end.createSpan({ cls: "pd-mdp-enm" });
  nm.createEl("b", { text: m.nameOf(e) });
  nm.createEl("code", { text: fieldLabel(key) });
  end.createSpan({ cls: "pd-mdp-mark", text: mark });
}

/** Mục "Phạm vi" (tab Dashboard): Quan hệ dùng chung — hiện ở Dashboard nào có cả hai Entity. */
function scope(m: DataModelModal, pp: HTMLElement, it: RelItem): void {
  const a = m.nameOf(it.rel.fromEntity);
  const b = m.nameOf(it.rel.toEntity);
  const cur = m.currentTab().id;
  const other = m.tabs().filter((t) => t.kind === "dashboard" && t.id !== cur && t.entityIds.includes(it.rel.fromEntity) && t.entityIds.includes(it.rel.toEntity)).map((t) => t.name);
  const p = section(pp, vt("Phạm vi")).createEl("p", { cls: "pd-mdp-note pd-mdp-note-flush" });
  rich(p, [vt("Dùng chung mọi Dashboard: hiện ở tab Dashboard nào có cả "), [a], vt(" và "), [b], `.${other.length ? vt(" Đang hiện ở: {v0}.", { v0: other.join(", ") }) : ""}`]);
}

/** Panel Thuộc tính của một Quan hệ đã lưu hoặc Gợi ý. */
export function renderRelProps(m: DataModelModal, pp: HTMLElement, it: RelItem): void {
  const r = it.rel;
  const a = m.nameOf(r.fromEntity);
  const b = m.nameOf(r.toEntity);
  const onDash = m.currentTab().kind === "dashboard";
  const sug = it.state === "suggest";
  const hd = pp.createDiv({ cls: "pd-mdp-hd" });
  hd.createSpan({ cls: "pd-mdp-kind", text: onDash && sug ? vt("Gợi ý Quan hệ") : vt("Quan hệ") });
  chip(hd, it.state);
  const join = pp.createDiv({ cls: "pd-mdp-join" });
  endRow(m, join, r.fromEntity, r.fromField, "∗");
  const link = join.createDiv({ cls: "pd-mdp-link" });
  link.createSpan();
  const em = link.createEl("em");
  icon(em, "arrow-down");
  em.appendText(vt(" {b} lọc {a}", { b, a }));
  endRow(m, join, r.toEntity, r.toField, "1");
  const msg = m.stateMessage(it);
  if (msg) {
    const box = pp.createDiv({ cls: `pd-mdp-msg is-${REL_STATE[it.state][1]}` });
    icon(box, "alert-triangle");
    rich(box.createSpan(), msg);
  }
  if (onDash && sug) {
    const st = it.stats;
    const pct = st && st.total ? `${formatEn(Math.round((st.matched / st.total) * 100))}%` : "";
    const box = pp.createDiv({ cls: "pd-mdp-msg is-accent" });
    icon(box, "link");
    rich(box.createSpan(), [vt("Cột "), [fieldLabel(r.fromField)], vt(" khớp {pct} với ", { pct }), [fieldLabel(r.toField)], vt(" của {b}. Chưa nối: bấm Nối, hoặc kéo Field để chọn cột khác.", { b })]);
  }
  const linkKey = m.kindOf(r.fromEntity, r.fromField) === "link";
  kv(section(pp, vt("Thiết lập")), [[vt("Bản số"), vt("Nhiều – một")], [vt("Lọc chéo"), vt("Một chiều")], [vt("So khớp"), linkKey ? vt("Theo đường dẫn file") : vt("Bỏ qua hoa thường")]]);
  if (onDash) scope(m, pp, it);
  const used = m.usedBy(it);
  // Tab Dashboard theo prototype eProps: không mục Khớp khoá / Không khớp / Dùng trong (xem đủ ở tab Tất cả Entity).
  if (!onDash) statsAndUse(pp, it, used);
  if (m.delAsk === it.id) {
    const del = pp.createDiv({ cls: "pd-mdp-del" });
    del.createEl("b", { text: it.stored ? vt("Xoá Quan hệ {a} → {b}?", { a, b }) : vt("Bỏ qua gợi ý {a} → {b}?", { a, b }) });
    del.createSpan({ text: vt("{v0} Dữ liệu trong vault không đổi.", { v0: used.length ? used.join(" · ") + vt(" sẽ hiện khối lỗi tới khi sửa.") : vt("Chưa widget nào dùng.") }) });
    const row = del.createDiv();
    button(row, vt("Huỷ"), () => {
      m.delAsk = null;
      m.render();
    });
    button(row, it.stored ? vt("Xoá Quan hệ") : vt("Bỏ qua"), () => void m.deleteRelation(it.id), "pd-cfgx-btn pd-mdl-danger");
  }
  const ft = pp.createDiv({ cls: "pd-mdp-ft" });
  if (sug) button(ft, vt("Nối Quan hệ này"), () => void m.connect(it), "pd-cfgx-btn is-primary");
  if (it.state === "drift") button(ft, vt("Chọn cột khác…"), () => m.openEdit(it.id), "pd-cfgx-btn is-primary");
  const row = ft.createDiv({ cls: "pd-mdp-ftrow" });
  // Tab Dashboard (prototype eProps): Gợi ý chỉ có "Bỏ qua gợi ý", không Chỉnh sửa / thùng rác.
  if (onDash && sug) {
    button(row, vt("Bỏ qua gợi ý"), () => void m.deleteRelation(it.id));
    return;
  }
  button(row, vt("Chỉnh sửa"), () => m.openEdit(it.id), "pd-cfgx-btn", "pencil");
  const label = it.stored ? (onDash ? vt("Xoá Quan hệ (ở mọi Dashboard)") : vt("Xoá Quan hệ")) : vt("Bỏ qua gợi ý");
  const trash = row.createEl("button", { cls: "clickable-icon pd-mdp-trash", attr: { "aria-label": label } });
  icon(trash, "trash-2");
  trash.onclick = () => {
    m.delAsk = it.id;
    m.render();
  };
}

/** Mục Khớp khoá, Không khớp, Dùng trong (tab Tất cả Entity / bố cục). */
function statsAndUse(pp: HTMLElement, it: RelItem, used: string[]): void {
  const st = it.stats;
  if (st && st.total) {
    const p = Math.round((st.matched / st.total) * 1000) / 10;
    const sec = section(pp, vt("Khớp khoá"), (h) => h.createEl("b", { cls: "pd-mdp-big", text: `${formatEn(p, 0, 1)}%` }));
    sec.createDiv({ cls: "pd-mdp-meter" }).createEl("i").style.width = `${p}%`;
    sec.createDiv({ cls: "pd-mdp-mt" }).createSpan({ text: vt("{v0} / {v1} bản ghi", { v0: formatEn(st.matched), v1: formatEn(st.total) }) });
    const un = st.unmatched.reduce((n, u) => n + u[1], 0);
    if (un) {
      const us = section(pp, vt("Không khớp"), (h) => h.createEl("small", { cls: "pd-mdp-aside", text: vt("{v0} bản ghi", { v0: formatEn(un) }) }));
      const ul = us.createEl("ul", { cls: "pd-mdp-list" });
      for (const [v, n] of st.unmatched.slice(0, 8)) {
        const li = ul.createEl("li");
        li.createEl("i", { cls: "pd-mdp-sw" });
        li.createSpan({ text: v });
        li.createEl("small", { text: formatEn(n) });
      }
      us.createEl("p", { cls: "pd-mdp-note", text: vt("Gom vào nhóm \"Không khớp\" trên biểu đồ, không bị bỏ.") });
    }
  }
  const us = section(pp, vt("Dùng trong"));
  if (!used.length) us.createEl("p", { cls: "pd-mdp-note", text: vt("Chưa widget nào dùng.") });
  else {
    const ul = us.createEl("ul", { cls: "pd-mdp-list" });
    for (const u of used) {
      const li = ul.createEl("li");
      icon(li, "hash");
      li.createSpan({ text: u });
    }
  }
}
