// #74 (spec #71, màn 15 + 17) — tab Dashboard của Mô hình dữ liệu: khối "Dashboard này chưa có Entity", hộp
// "+ Thêm Entity" (Gắn Entity có sẵn / Tạo Entity mới), panel "Entity của Dashboard" (đúng MỘT nhãn mỗi Entity),
// menu ⋮ của thẻ, gỡ Entity (bị chặn → hộp liệt kê widget; gỡ xong → thông báo kèm Hoàn tác).
// Gắn/gỡ đi qua store (#72); Entity và Quan hệ dùng chung, gỡ không bao giờ xoá Entity.
import { Menu, Notice } from "obsidian";
import type { DashboardDef } from "../types";
import { formatEn } from "../data/format-number";
import { DASH_TAB_PREFIX } from "../data/model-tabs";
import { dashboardsUsing, entityWidgetUse, type EntityWidgetUse } from "../data/dashboard-entity-use";
import { AddEntityModal } from "./add-entity-modal";
import { EditEntitySchemaModal } from "./edit-entity-schema-modal";
import { removeEntityWithUndo } from "./entity-delete-undo";
import type { DataModelModal } from "./data-model-modal";
import { shell } from "./data-model-dialogs";
import { button, icon, rich, section } from "./data-model-parts";
import { vt } from "../i18n";

/** Hộp nổi của tab Dashboard. */
export type DashDialog =
  | { kind: "dash-pick"; mode: "att" | "new"; picked: string[]; q: string }
  | { kind: "dash-block"; entityId: string; use: EntityWidgetUse };

/** Dashboard của tab đang mở (undefined khi không phải tab Dashboard). */
export function tabDashboard(m: DataModelModal): DashboardDef | undefined {
  const t = m.currentTab();
  if (t.kind !== "dashboard") return undefined;
  const id = t.id.slice(DASH_TAB_PREFIX.length);
  return m.store.getAll().find((d) => d.id === id);
}

const useOf = (m: DataModelModal, d: DashboardDef, id: string): EntityWidgetUse => entityWidgetUse(d, id, m.store.getRelations(), m.store.getViews(), m.nameOf);

/** Luật nhãn (#71): "Widget dùng: N" (chú thích tên widget, "qua Quan hệ …") hoặc "Chưa dùng". */
function entityTag(parent: HTMLElement, use: EntityWidgetUse): void {
  if (!use.widgets.length) {
    parent.createSpan({ cls: "pd-mdl-tag is-man", text: vt("Chưa dùng"), attr: { "aria-label": vt("Chưa có widget nào dùng") } });
    return;
  }
  const tip = `${use.widgets.join(", ")}${use.via.length ? vt(" · qua Quan hệ {v0}", { v0: use.via.join(", ") }) : ""}`;
  parent.createSpan({ cls: "pd-mdl-tag is-use", text: vt("Widget dùng: {v0}", { v0: formatEn(use.widgets.length) }), attr: { "aria-label": tip } });
}

/** Mở hộp + Thêm Entity ở chế độ Gắn Entity có sẵn. */
export function openAddEntity(m: DataModelModal): void {
  m.setDialog({ kind: "dash-pick", mode: "att", picked: [], q: "" });
}

/** Khối giữa canvas khi Dashboard chưa có Entity (Q9). */
export function renderDashEmpty(m: DataModelModal, canvas: HTMLElement): void {
  const box = canvas.createDiv({ cls: "pd-mdl-empty-dash" });
  icon(box, "database");
  box.createEl("b", { text: vt("Dashboard này chưa có Entity") });
  box.createSpan({ text: vt("Gắn Entity có sẵn hoặc tạo mới. Entity dùng chung giữa các Dashboard: gắn ở đây không sao chép dữ liệu.") });
  button(box, vt("+ Thêm Entity"), () => openAddEntity(m), "pd-cfgx-btn is-primary mod-cta");
}

/** Panel phải khi chưa chọn gì trên tab Dashboard: Entity của Dashboard, Gợi ý Quan hệ, + Thêm Entity. */
export function renderDashProps(m: DataModelModal, pp: HTMLElement, d: DashboardDef): void {
  pp.createDiv({ cls: "pd-mdp-hd" }).createSpan({ cls: "pd-mdp-kind", text: "Dashboard" });
  const t = pp.createDiv({ cls: "pd-mdp-title" });
  icon(t, "layout-dashboard", "pd-mdp-eic");
  t.createEl("b", { text: d.name });
  const ids = m.shown();
  const sec = section(pp, vt("Entity của Dashboard"), (h) => h.createEl("small", { cls: "pd-mdp-aside", text: formatEn(ids.length) }));
  if (!ids.length) rich(sec.createEl("p", { cls: "pd-mdp-note" }), [vt("Chưa có. Bấm "), [vt("+ Thêm Entity")], "."]);
  else {
    const ul = sec.createEl("ul", { cls: "pd-mdp-list" });
    for (const id of ids) {
      const li = ul.createEl("li");
      icon(li, m.iconOf(id));
      li.createSpan({ text: m.nameOf(id) });
      entityTag(li, useOf(m, d, id));
    }
  }
  const sugs = m.items.filter((i) => i.state === "suggest");
  if (sugs.length) {
    const ss = section(pp, vt("Gợi ý Quan hệ"), (h) => h.createEl("small", { cls: "pd-mdp-aside", text: formatEn(sugs.length) }));
    const ul = ss.createEl("ul", { cls: "pd-mdp-list is-link" });
    for (const s of sugs) {
      const li = ul.createEl("li");
      icon(li, "link");
      li.createSpan({ text: `${m.nameOf(s.rel.fromEntity)} → ${m.nameOf(s.rel.toEntity)}` });
      if (s.stats?.total) li.createEl("small", { text: `${formatEn(Math.round((s.stats.matched / s.stats.total) * 100))}%` });
      li.onclick = () => m.select({ k: "rel", id: s.id });
    }
  }
  const note = pp.createEl("p", { cls: "pd-mdp-note pd-mdp-pad" });
  icon(note, "alert-circle");
  note.createSpan({ text: vt("Entity của Dashboard = Entity anh tự thêm (Chưa dùng) + Entity widget đang dùng (kể cả qua Quan hệ). Gỡ chỉ bỏ khỏi danh sách này, không xoá Entity.") });
  button(pp.createDiv({ cls: "pd-mdp-ft" }), vt("Thêm Entity"), () => openAddEntity(m), "pd-cfgx-btn is-primary mod-cta", "plus");
}

/** Nút ⋮ trên tiêu đề thẻ (tab Dashboard). "Xem Quan hệ của Entity" mở màn 19 (#75). */
export function renderCardMenu(m: DataModelModal, hd: HTMLElement, id: string): void {
  const more = hd.createEl("button", { cls: "clickable-icon pd-mdl-cmore", attr: { "aria-label": vt("Thêm") } });
  icon(more, "more-vertical");
  more.addEventListener("pointerdown", (e) => e.stopPropagation()); // không bắt đầu kéo thẻ
  more.onclick = (e) => {
    e.stopPropagation();
    const c = m.store.getCollection(id);
    const menu = new Menu();
    menu.addItem((it) =>
      it.setTitle(vt("Sửa schema")).setIcon("sliders-horizontal").onClick(() => {
        if (c) new EditEntitySchemaModal(m.app, c, m.host.data, (cid, schema) => m.store.updateCollectionSchema(cid, schema), (cid, snap) => m.store.updatePublishedSnapshot(cid, snap)).open();
      })
    );
    menu.addItem((it) => it.setTitle(vt("Xem Quan hệ của Entity")).setIcon("workflow").onClick(() => m.focusEntity(id)));
    menu.addSeparator();
    menu.addItem((it) => it.setTitle(vt("Gỡ khỏi dashboard này")).setIcon("x").onClick(() => detachFromDashboard(m, id)));
    menu.addItem((it) => it.setTitle(vt("Xoá Entity…")).setIcon("trash-2").setWarning(true).onClick(() => deleteEntity(m, id)));
    menu.showAtMouseEvent(e);
  };
}

async function deleteEntity(m: DataModelModal, id: string): Promise<void> {
  const name = m.nameOf(id);
  try {
    const res = await removeEntityWithUndo(m.store, id, () => m.render());
    if (res.ok && !res.notified) new Notice(vt("Đã xoá Entity {name}", { name }));
    else if (!res.ok && !res.cancelled) new Notice(res.reason || vt("Không xoá được Entity {name}", { name }));
  } catch (err) {
    console.error(vt("[PieDashboard] xoá Entity lỗi"), err);
    new Notice(vt("Không xoá được Entity {name}", { name }));
  }
}

/** Gỡ Entity khỏi Dashboard (Q4): widget còn dùng (cả qua Quan hệ) → hộp chặn; gỡ xong → thông báo + Hoàn tác. */
export async function detachFromDashboard(m: DataModelModal, id: string): Promise<void> {
  const d = tabDashboard(m);
  if (!d) return;
  const use = useOf(m, d, id);
  if (use.widgets.length) return m.setDialog({ kind: "dash-block", entityId: id, use });
  const name = m.nameOf(id);
  const others = new Set(m.shown().filter((x) => x !== id));
  const rels = m.store.getRelations().filter((r) => (r.fromEntity === id && others.has(r.toEntity)) || (r.toEntity === id && others.has(r.fromEntity)));
  try {
    const res = await m.store.detachEntity(d.id, id);
    if (!res.ok) {
      const blocked = useOf(m, d, id);
      return m.setDialog({ kind: "dash-block", entityId: id, use: blocked.widgets.length ? blocked : { widgets: res.widgets.map((w) => w.type), via: [] } });
    }
  } catch (err) {
    console.error(vt("[PieDashboard] gỡ Entity khỏi Dashboard lỗi"), err);
    new Notice(vt("Không gỡ được {name}", { name }));
    return;
  }
  const relText = rels.map((r) => `${m.nameOf(r.fromEntity)} → ${m.nameOf(r.toEntity)}`).join(", ");
  const frag = createFragment((f) => {
    f.createSpan({ text: vt("Đã gỡ {name} khỏi {v1}. Entity{v2} vẫn còn, dùng chung. ", { name, v1: d.name, v2: relText ? vt(" và Quan hệ {relText}", { relText }) : "" }) });
    const undo = f.createEl("button", { text: vt("Hoàn tác") });
    undo.onclick = async () => {
      notice.hide();
      try {
        await m.store.attachEntity(d.id, id);
      } catch (err) {
        console.error(vt("[PieDashboard] Hoàn tác gỡ Entity lỗi"), err);
        new Notice(vt("Không gắn lại được {name}", { name }));
      }
    };
  });
  const notice = new Notice(frag, 10000);
}

/** Hộp nổi của tab Dashboard (gọi từ render của modal). */
export function renderDashDialog(m: DataModelModal, parent: HTMLElement): void {
  const dlg = m.dialog;
  if (dlg?.kind === "dash-pick") renderPicker(m, parent, dlg);
  if (dlg?.kind === "dash-block") renderBlock(m, parent, dlg);
}

function renderBlock(m: DataModelModal, parent: HTMLElement, dlg: Extract<DashDialog, { kind: "dash-block" }>): void {
  const d = tabDashboard(m);
  const dn = d?.name ?? "";
  const via = dlg.use.via.length ? vt(" (qua Quan hệ {v0})", { v0: dlg.use.via.join(", ") }) : "";
  const box = shell(m, parent, vt("Chưa gỡ được {v0}", { v0: m.nameOf(dlg.entityId) }), vt("{v0} widget của {dn} đang dùng Entity này{via}. Đổi nguồn hoặc xoá các widget dưới đây rồi gỡ lại.", { v0: formatEn(dlg.use.widgets.length), dn, via }));
  box.addClass("is-sm");
  const wl = box.createDiv({ cls: "pd-mdl-wl" });
  for (const w of dlg.use.widgets) {
    const row = wl.createDiv({ cls: "pd-dm-row" });
    icon(row.createDiv({ cls: "pd-dm-row-ico" }), "bar-chart-2");
    const nm = row.createDiv({ cls: "pd-dm-row-nm" });
    nm.createEl("b", { text: w });
    nm.createSpan({ text: `Widget · ${dn}` });
  }
  const note = box.createDiv({ cls: "pd-mdl-note" });
  icon(note, "alert-circle");
  note.createSpan({ text: vt("Entity vẫn dùng chung, không bị xoá. Chỉ muốn đỡ rối sơ đồ thì tạo một bố cục ở thanh dưới.") });
  const ft = box.createDiv({ cls: "pd-mdl-acts pd-mdl-ft" });
  ft.createDiv({ cls: "pd-cfgx-sp" });
  button(ft, vt("Đóng"), () => m.setDialog(null), "pd-cfgx-btn is-primary mod-cta");
}

function renderPicker(m: DataModelModal, parent: HTMLElement, dlg: Extract<DashDialog, { kind: "dash-pick" }>): void {
  const d = tabDashboard(m);
  if (!d) return;
  const box = shell(m, parent, vt("Thêm Entity vào {name}", { name: d.name }), vt("Entity dùng chung mọi Dashboard. Gắn chỉ thêm vào danh sách của Dashboard này, không sao chép dữ liệu."));
  const all = m.entities();
  const choice = box.createDiv({ cls: "pd-mdl-choice" });
  const opt = (mode: "att" | "new", ic: string, title: string, sub: string) => {
    const b = choice.createEl("button", { cls: `pd-mdl-opt${dlg.mode === mode ? " is-on" : ""}` });
    icon(b, ic);
    const s = b.createSpan();
    s.createEl("b", { text: title });
    s.createEl("small", { text: sub });
    b.onclick = () => m.setDialog({ ...dlg, mode });
  };
  opt("att", "link", vt("Gắn Entity có sẵn"), vt("Chọn trong {v0} Entity đã có", { v0: formatEn(all.length) }));
  // Nguồn liệt kê đúng những gì AddEntityModal có (prototype ghi CSV/Sheets/NocoDB — trình đó chưa có).
  opt("new", "plus", vt("Tạo Entity mới"), vt("Từ note, thư mục, tag, task, Bases, Dataview…"));
  if (dlg.mode === "new") return renderNewMode(m, box, d);
  const members = new Set(m.shown());
  const q = box.createEl("input", { cls: "pd-cfg-in pd-mdl-q", attr: { type: "text", placeholder: vt("Tìm Entity theo tên hoặc nguồn") } });
  q.value = dlg.q;
  const list = box.createDiv({ cls: "pd-mdl-etw pd-mdl-elist" });
  const ft = box.createDiv({ cls: "pd-mdl-acts pd-mdl-ft" });
  const sel = ft.createSpan({ cls: "pd-mdl-esel" });
  ft.createDiv({ cls: "pd-cfgx-sp" });
  button(ft, vt("Huỷ"), () => m.setDialog(null));
  const go = button(ft, "", () => void attachPicked(m, d, dlg.picked), "pd-cfgx-btn is-primary mod-cta");
  const sync = () => {
    const k = dlg.picked.length;
    sel.setText(k ? vt("Đã chọn {v0}", { v0: formatEn(k) }) : vt("Chọn một hoặc nhiều Entity"));
    go.setText(vt("Gắn {v0}Entity", { v0: k ? formatEn(k) + " " : "" }));
    go.disabled = !k;
  };
  const draw = () => {
    list.empty();
    const term = dlg.q.trim().toLowerCase();
    const shownRows = all.filter((c) => !term || `${c.name} ${m.srcOf(c.id)}`.toLowerCase().includes(term));
    if (!shownRows.length) list.createDiv({ cls: "pd-mdp-empty", text: vt("Không có Entity khớp \"{q}\".", { q: dlg.q }) });
    for (const c of shownRows) {
      const inD = members.has(c.id);
      const on = dlg.picked.includes(c.id);
      const row = list.createDiv({ cls: `pd-mdl-erow${on ? " is-on" : ""}${inD ? " is-in" : ""}` });
      const cb = row.createEl("input", { attr: { type: "checkbox", tabindex: "-1" } });
      cb.checked = on || inD;
      cb.disabled = inD;
      icon(row.createSpan({ cls: "pd-mdl-ehi" }), m.iconOf(c.id));
      const nm = row.createSpan({ cls: "pd-mdl-rnm" });
      nm.createEl("b", { text: c.name });
      const rows = m.rowsOf(c.id);
      nm.createEl("small", { text: [m.famOf(c.id), m.srcOf(c.id), rows ? vt("{v0} bản ghi", { v0: formatEn(rows.length) }) : ""].filter(Boolean).join(" · ") });
      const used = dashboardsUsing(m.store.getAll(), c.id, d.id, m.store.getRelations(), m.store.getViews()).map((x) => x.name);
      row.createSpan({ cls: "pd-mdl-ruse", text: inD ? vt("Đã ở Dashboard này") : used.length ? vt("Dùng ở: {v0}", { v0: used.join(", ") }) : vt("Chưa Dashboard nào dùng") });
      if (inD) continue;
      row.onclick = () => {
        dlg.picked = on ? dlg.picked.filter((x) => x !== c.id) : [...dlg.picked, c.id];
        draw();
        sync();
      };
    }
  };
  q.oninput = () => {
    dlg.q = q.value;
    draw();
  };
  draw();
  sync();
}

function renderNewMode(m: DataModelModal, box: HTMLElement, d: DashboardDef): void {
  const steps = box.createDiv({ cls: "pd-mdl-steps" });
  [vt("1 · Chọn nguồn"), vt("2 · Chọn Field"), vt("3 · Đặt tên")].forEach((s, i) => {
    if (i) icon(steps, "chevron-right");
    steps.createSpan({ text: s });
  });
  const note = box.createDiv({ cls: "pd-mdl-note" });
  icon(note, "link");
  rich(note.createSpan(), [vt("Mở trình "), [vt("Thêm Entity")], vt(" hiện có (note, thư mục, tag, task, Bases, Dataview…). Entity tạo xong "), [vt("tự gắn vào {name}", { name: d.name })], vt(" và hiện trên canvas.")]);
  const ft = box.createDiv({ cls: "pd-mdl-acts pd-mdl-ft" });
  ft.createDiv({ cls: "pd-cfgx-sp" });
  button(ft, vt("Huỷ"), () => m.setDialog(null));
  button(ft, vt("Mở trình Thêm Entity"), () => {
    m.setDialog(null);
    new AddEntityModal(m.app, (def) => {
      void (async () => {
        try {
          await m.store.addCollection(def);
          await m.loadEntity(def);
          await m.store.attachEntity(d.id, def.id);
          new Notice(vt("Đã tạo Entity {name} và gắn vào {v1}", { name: def.name, v1: d.name }));
        } catch (err) {
          console.error(vt("[PieDashboard] tạo Entity từ Mô hình dữ liệu lỗi"), err);
          new Notice(vt("Không tạo được Entity: {v0}", { v0: err instanceof Error ? err.message : String(err) }));
        }
      })();
    }).open();
  }, "pd-cfgx-btn is-primary mod-cta");
}

async function attachPicked(m: DataModelModal, d: DashboardDef, ids: string[]): Promise<void> {
  try {
    for (const id of ids) await m.store.attachEntity(d.id, id);
  } catch (err) {
    console.error(vt("[PieDashboard] gắn Entity lỗi"), err);
    new Notice(vt("Không gắn được Entity"));
  }
  m.setDialog(null);
}
