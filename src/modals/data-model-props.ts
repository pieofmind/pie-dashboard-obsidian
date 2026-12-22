// #63 màn 10 — panel Thuộc tính của Mô hình dữ liệu khi chọn Entity hoặc Field.
import { Menu } from "obsidian";
import { formatEn } from "../data/format-number";
import { ALL_LAYOUT_ID } from "../data/relation-model";
import { DASH_TAB_PREFIX } from "../data/model-tabs";
import { EditEntitySchemaModal } from "./edit-entity-schema-modal";
import type { DataModelModal } from "./data-model-modal";
import { button, chip, fieldLabel, icon, kv, section } from "./data-model-parts";
import { vt } from "../i18n";

/** Panel Thuộc tính khi chọn một Entity. */
export function renderEntityProps(m: DataModelModal, pp: HTMLElement, id: string): void {
  const c = m.store.getCollection(id)!;
  pp.createDiv({ cls: "pd-mdp-hd" }).createSpan({ cls: "pd-mdp-kind", text: "Entity" });
  const t = pp.createDiv({ cls: "pd-mdp-title" });
  icon(t, m.iconOf(id), "pd-mdp-eic");
  t.createEl("b", { text: c.name });
  const rows = m.rowsOf(id);
  kv(section(pp, vt("Thông tin")), [
    ["Family", m.famOf(id)],
    [vt("Nguồn"), m.srcOf(id)],
    [vt("Bản ghi"), rows ? formatEn(rows.length) : vt("Không nạp được")],
    ["Field", formatEn(m.fieldsOfEntity(id).length)],
  ]);
  const rs = m.items.filter((i) => i.rel.fromEntity === id || i.rel.toEntity === id);
  const sec = section(pp, vt("Quan hệ"), (h) => h.createEl("small", { cls: "pd-mdp-aside", text: String(rs.length) }));
  if (!rs.length) sec.createEl("p", { cls: "pd-mdp-note", text: vt("Chưa nối với Entity nào.") });
  else {
    const ul = sec.createEl("ul", { cls: "pd-mdp-list is-link" });
    for (const r of rs) {
      const other = r.rel.fromEntity === id ? r.rel.toEntity : r.rel.fromEntity;
      const li = ul.createEl("li");
      icon(li, m.iconOf(other));
      li.createSpan({ text: `${r.rel.fromEntity === id ? "→" : "←"} ${m.nameOf(other)}` });
      chip(li, r.state);
      li.onclick = () => m.select({ k: "rel", id: r.id });
    }
  }
  const row = pp.createDiv({ cls: "pd-mdp-ft" }).createDiv({ cls: "pd-mdp-ftrow" });
  button(row, vt("Sửa schema"), () => {
    new EditEntitySchemaModal(m.app, c, m.host.data, (cid, schema) => m.store.updateCollectionSchema(cid, schema), (cid, snap) => m.store.updatePublishedSnapshot(cid, snap)).open();
  }, "pd-cfgx-btn", "pencil");
}

/** Panel Thuộc tính khi chọn một Field. */
export function renderFieldProps(m: DataModelModal, pp: HTMLElement, sid: string): void {
  const [eid, f] = sid.split("|");
  const k = m.kindOf(eid, f);
  pp.createDiv({ cls: "pd-mdp-hd" }).createSpan({ cls: "pd-mdp-kind", text: "Field" });
  const t = pp.createDiv({ cls: "pd-mdp-title" });
  icon(t, m.iconOf(eid), "pd-mdp-eic");
  t.createEl("b").createEl("code", { text: fieldLabel(f) });
  kv(section(pp, vt("Thông tin")), [
    ["Entity", m.nameOf(eid)],
    [vt("Vai trò"), k === "num" ? vt("Chỉ số") : vt("Phương diện")],
    [vt("Kiểu"), { num: vt("Số"), date: vt("Ngày"), link: "Link", text: vt("Chữ") }[k]],
    k === "num" && [vt("Gộp"), vt("Tổng")],
  ]);
  const note = pp.createEl("p", { cls: "pd-mdp-note pd-mdp-pad" });
  icon(note, "link");
  note.appendText(vt(" Kéo Field này thả lên Field của Entity khác để tạo Quan hệ."));
}



/** Panel Dữ liệu: ô tìm + cây Entity › Field; bấm Field để chọn. */
export function renderDataPane(m: DataModelModal, pane: HTMLElement): void {
  pane.createDiv({ cls: "pd-mdl-ph", text: vt("Dữ liệu") });
  const q = pane.createEl("input", { cls: "pd-cfg-in pd-mdl-q", attr: { placeholder: vt("Tìm"), type: "text" } });
  q.value = m.query;
  const list = pane.createDiv();
  const draw = () => {
    list.empty();
    const term = m.query.toLowerCase();
    for (const c of m.entities()) {
      const fs = m.fieldsOfEntity(c.id).filter((f) => !term || fieldLabel(f).toLowerCase().includes(term) || c.name.toLowerCase().includes(term));
      if (!fs.length) continue;
      const open = m.openEnt.has(c.id) || !!term;
      const de = list.createDiv({ cls: "pd-mdl-de" });
      const head = de.createDiv({ cls: "pd-mdl-den" });
      head.appendText(open ? "▾ " : "▸ ");
      icon(head, m.iconOf(c.id));
      head.appendText(` ${c.name}`);
      head.onclick = () => {
        if (m.openEnt.has(c.id)) m.openEnt.delete(c.id);
        else m.openEnt.add(c.id);
        draw();
      };
      if (!open) continue;
      for (const f of fs) {
        const row = de.createDiv({ cls: "pd-mdl-def", text: `${m.kindOf(c.id, f) === "num" ? "Σ " : ""}${fieldLabel(f)}` });
        row.onclick = () => m.select({ k: "fld", id: `${c.id}|${f}` });
      }
    }
  };
  q.oninput = () => {
    m.query = q.value;
    draw();
  };
  draw();
}

/** Tab dưới: Tất cả Entity, chip "Dashboard: <tên> ▾" (danh sách mọi dashboard), bố cục "+", nút +, dòng mẹo. */
export function renderTabBar(m: DataModelModal, el: HTMLElement): void {
  const tabs = el.createDiv({ cls: "pd-mdl-tabs" });
  const tab = (id: string, name: string) => {
    const b = tabs.createEl("button", { cls: m.layoutId === id ? "pd-mdl-tab on" : "pd-mdl-tab", text: name });
    b.onclick = () => m.layoutId !== id && m.switchLayout(id);
    if (id !== ALL_LAYOUT_ID) {
      b.setAttr("aria-label", vt("Bấm đúp để đổi tên, chọn Entity hoặc xoá"));
      b.ondblclick = () => m.openLayoutDialog(id);
    }
  };
  const all = m.tabs();
  const cur = m.currentTab();
  tab(ALL_LAYOUT_ID, vt("Tất cả Entity"));
  // ~20 dashboard không đặt hết lên thanh tab: gom dưới một chip mở danh sách (prototype eChipMenu, #74).
  const dashTabs = all.filter((t) => t.kind === "dashboard");
  if (dashTabs.length) {
    const opened = m.openedDashboardId();
    const chipTab = cur.kind === "dashboard" ? cur : dashTabs.find((t) => t.id === DASH_TAB_PREFIX + opened) ?? dashTabs[0];
    const chipBtn = tabs.createEl("button", { cls: cur.kind === "dashboard" ? "pd-mdl-tab pd-mdl-dash on" : "pd-mdl-tab pd-mdl-dash", text: `Dashboard: ${chipTab.name} ` });
    chipBtn.createSpan({ cls: "pd-mdl-cnt", text: formatEn(chipTab.entityIds.length) });
    icon(chipBtn, "chevron-down");
    const row = (menu: Menu, name: string, n: number, on: boolean, go: () => void) =>
      menu.addItem((it) => {
        const title = createFragment((f) => {
          f.createSpan({ text: name });
          f.createSpan({ cls: "pd-mdl-mc", text: `${formatEn(n)} Entity` });
        });
        const mc = title.lastElementChild;
        it.setTitle(title).setChecked(on).onClick(go);
        mc?.parentElement?.addClass("pd-mdl-mc-host"); // setTitle đã đưa span vào .menu-item-title → flex để số đẩy sang phải
      });
    chipBtn.onclick = (e) => {
      const menu = new Menu();
      menu.addItem((it) => it.setTitle(vt("Xem theo Dashboard")).setIsLabel(true));
      for (const t of dashTabs) row(menu, t.id === DASH_TAB_PREFIX + opened ? vt("{name} · đang mở", { name: t.name }) : t.name, t.entityIds.length, t.id === cur.id, () => t.id !== m.layoutId && m.switchLayout(t.id));
      menu.addSeparator();
      const allTab = all[0];
      row(menu, vt("Tất cả Entity"), allTab.entityIds.length, cur.id === allTab.id, () => allTab.id !== m.layoutId && m.switchLayout(allTab.id));
      menu.showAtMouseEvent(e);
    };
  }
  for (const t of all) if (t.kind === "layout") tab(t.id, t.name);
  const plus = tabs.createEl("button", { cls: "pd-mdl-tab", text: "+", attr: { "aria-label": vt("Bố cục mới") } });
  plus.onclick = () => m.openLayoutDialog();
  tabs.createSpan({
    cls: "pd-mdl-tip",
    text: vt("Kéo nền để di chuyển · Ctrl/⌘ + cuộn để thu phóng · kéo tiêu đề thẻ để xếp · kéo một Field thả lên Field của Entity khác để nối · bấm đúp đường nối để sửa"),
  });
}
