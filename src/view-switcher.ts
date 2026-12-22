import { Menu, Notice, setIcon } from "obsidian";
import { openSetupWizard } from "./setup-wizard-run";
import { RenameDashboardModal } from "./modals/rename-dashboard-modal";
import { TemplatePickerModal } from "./modals/template-picker-modal";
import { confirmModal } from "./modals/confirm-modal";
import { normalizeDashboardName } from "./dashboard-name";
import { DashboardDef } from "./types";
import type { DashboardView } from "./view";
import { closeDataMenu, exportActiveDashboard, exportActiveTemplate, openImportDashboard, openImportTemplate } from "./view-data-menu";
import { closeAppearance } from "./view-appearance";
import { closePalette } from "./view-palette";
import { vt } from "./i18n";

/** Popover chuyển dashboard (S1.2): tìm kiếm + khu Ghim + toàn bộ + tạo mới. Neo cạnh nút rail. */
export function openDashboardSwitcher(dv: DashboardView, e: MouseEvent): void {
  if (dv.switcherEl) {
    closeSwitcher(dv);
    return;
  }
  closeAllPopovers(dv);
  const anchor = e.currentTarget as HTMLElement;
  const host = dv.bodyEl ?? dv.contentEl;
  const pop = host.createDiv({ cls: "pd-pop pd-dash-switcher" });
  positionPopoverNearAnchor(dv, pop, anchor);
  dv.switcherEl = pop;
  renderSwitcherContent(dv, pop, "");
  window.requestAnimationFrame(() => {
    pop.querySelector<HTMLInputElement>(".pd-pop-search input")?.focus();
  });
}

/** Neo popover trong `.pd-body`, bung ra phải rail (rail là sibling trái của body). */
export function positionPopoverNearAnchor(dv: DashboardView, pop: HTMLElement, anchor: HTMLElement): void {
  const host = dv.bodyEl ?? dv.contentEl;
  const hostRect = host.getBoundingClientRect();
  const a = anchor.getBoundingClientRect();
  pop.style.top = `${Math.max(8, a.top - hostRect.top)}px`;
  pop.addClass("pd-pop-anchored");
}

export function closeSwitcher(dv: DashboardView): void {
  if (!dv.switcherEl) return;
  dv.switcherEl.remove();
  dv.switcherEl = null;
}

/** Chỉ 1 popover/palette mở tại 1 thời điểm — gọi trước khi mở popover mới. */
export function closeAllPopovers(dv: DashboardView): void {
  closeSwitcher(dv);
  closePalette(dv);
  closeAppearance(dv);
  closeDataMenu(dv);
}

/** Render nội dung popover switcher: ô tìm kiếm + khu Ghim + Tất cả + footer. */
export function renderSwitcherContent(dv: DashboardView, pop: HTMLElement, query: string): void {
  pop.empty();
  pop.createDiv({ cls: "pd-pop-head", text: "Dashboard" });
  const activeId = dv.store.getActiveId();
  const all = dv.store.getAll();
  const q = query.trim().toLowerCase();
  const filtered = q ? all.filter((d) => d.name.toLowerCase().includes(q)) : all;
  const pinned = filtered.filter((d) => d.pinned);
  const rest = filtered.filter((d) => !d.pinned);

  const search = pop.createDiv({ cls: "pd-pop-search" });
  setIcon(search.createSpan({ cls: "pd-pop-search-ic" }), "search");
  const input = search.createEl("input", {
    attr: { type: "text", placeholder: vt("Tìm dashboard…"), spellcheck: "false" },
  });
  input.value = query;
  input.oninput = () => renderSwitcherContent(dv, pop, input.value);

  const list = pop.createDiv({ cls: "pd-pop-list" });
  if (pinned.length) {
    list.createDiv({ cls: "pd-pop-grouplabel", text: vt("Đã ghim") });
    pinned.forEach((d) => renderDashRow(dv, list, d, activeId));
  }
  if (rest.length || !pinned.length) {
    list.createDiv({ cls: "pd-pop-grouplabel", text: vt("Tất cả dashboard") });
    rest.forEach((d) => renderDashRow(dv, list, d, activeId));
  }
  if (!filtered.length) {
    list.createDiv({ cls: "pd-pop-empty", text: vt("Không tìm thấy dashboard") });
  }

  const foot = pop.createDiv({ cls: "pd-pop-foot" });
  const addItem = foot.createDiv({ cls: "pd-pop-footitem" });
  setIcon(addItem.createSpan(), "plus");
  addItem.createSpan({ text: vt("Dashboard mới") });
  addItem.onclick = () => {
    closeSwitcher(dv);
    openSetupWizard(dv.app, dv.store, dv.registry.list(), () => dv.renderAll());
  };
  const tplItem = foot.createDiv({ cls: "pd-pop-footitem" });
  setIcon(tplItem.createSpan(), "layout-template");
  tplItem.createSpan({ text: vt("Từ template…") });
  tplItem.onclick = () => {
    closeSwitcher(dv);
    openAddDashboard(dv);
  };
}

/**
 * 1 dòng dashboard trong switcher: icon + tên + số widget + cụm nút (đổi tên / xoá / ghim).
 * S14.22 — bỏ nhãn phân loại CÁ NHÂN/KINH DOANH: nó chỉ suy ra từ theme id chứ không phải
 * thuộc tính thật của dashboard, mà lại chiếm chỗ làm tên và "n widget" bị bóp (Nguyên).
 */
export function renderDashRow(dv: DashboardView, container: HTMLElement, d: DashboardDef, activeId: string | null): void {
  const row = container.createDiv({ cls: "pd-dash-row" + (d.id === activeId ? " is-active" : "") });
  const ico = row.createDiv({ cls: "pd-dash-row-ico" });
  setIcon(ico, "layout-dashboard");
  const nm = row.createDiv({ cls: "pd-dash-row-nm" });
  nm.createEl("b", { text: d.name });
  nm.createSpan({ text: `${d.widgets.length} widget` });
  // Gom 3 nút vào một cụm để chúng dính sát nhau, không giãn theo gap của cả dòng.
  const tools = row.createDiv({ cls: "pd-dash-row-tools" });
  const ren = tools.createDiv({
    cls: "pd-dash-row-ren",
    attr: { "aria-label": vt("Đổi tên dashboard"), role: "button" },
  });
  setIcon(ren, "pencil");
  ren.onclick = (e) => {
    // Không chặn thì click nổi lên row.onclick và nhảy luôn sang dashboard đó.
    e.stopPropagation();
    openRenameDashboard(dv, d);
  };
  const del = tools.createDiv({
    cls: "pd-dash-row-del",
    attr: { "aria-label": vt("Xoá dashboard"), role: "button" },
  });
  setIcon(del, "trash-2");
  del.onclick = (e) => {
    e.stopPropagation();
    void deleteDashboardFromSwitcher(dv, d);
  };
  const pin = tools.createDiv({
    cls: "pd-dash-row-pin" + (d.pinned ? " is-pinned" : ""),
    attr: { "aria-label": d.pinned ? vt("Bỏ ghim dashboard") : vt("Ghim dashboard") },
  });
  setIcon(pin, "pin");
  pin.onclick = (e) => {
    e.stopPropagation();
    void toggleDashboardPinned(dv, d.id);
  };
  if (d.id === activeId) setIcon(row.createSpan({ cls: "pd-dash-row-chk" }), "check");
  row.onclick = () => {
    closeSwitcher(dv);
    void dv.store.setActive(d.id).then(() => dv.renderAll());
  };
}

/** S14.22 — đổi tên dashboard tại chỗ trong switcher. Ghi qua store, không tự đụng data.json. */
export function openRenameDashboard(dv: DashboardView, d: DashboardDef): void {
  closeSwitcher(dv);
  new RenameDashboardModal(dv.app, d.name, async (raw) => {
    const name = normalizeDashboardName(raw);
    if (!name) {
      new Notice(vt("Tên dashboard không được để trống"));
      return;
    }
    if (name === d.name) return;
    await dv.store.updateDashboardMeta(d.id, { name });
    dv.renderAll();
  }).open();
}

/** Xoá 1 dashboard từ switcher (có xác nhận, chặn xoá dashboard cuối cùng). */
export async function deleteDashboardFromSwitcher(dv: DashboardView, d: DashboardDef): Promise<void> {
  if (dv.store.getAll().length <= 1) {
    new Notice(vt("Phải giữ lại ít nhất 1 dashboard"));
    return;
  }
  const ok = await confirmModal(dv.app, vt("Xoá dashboard \"{name}\"?", { name: d.name }));
  if (!ok) return;
  const wasActive = dv.store.getActiveId() === d.id;
  const removed = await dv.store.removeDashboard(d.id);
  if (!removed) {
    new Notice(vt("Không thể xoá dashboard này"));
    return;
  }
  new Notice(vt("Đã xoá dashboard: {name}", { name: d.name }));
  if (wasActive) {
    // Active đã đổi trong store → dựng lại toàn bộ (switcher đóng theo).
    dv.renderAll();
  } else if (dv.switcherEl) {
    // Giữ switcher mở, chỉ refresh danh sách.
    const input = dv.switcherEl.querySelector<HTMLInputElement>(".pd-pop-search input");
    renderSwitcherContent(dv, dv.switcherEl, input?.value || "");
  }
}

export async function toggleDashboardPinned(dv: DashboardView, id: string): Promise<void> {
  const d = dv.store.getAll().find((x) => x.id === id);
  if (!d) return;
  await dv.store.setDashboardPinned(id, !d.pinned);
  if (dv.switcherEl) {
    const input = dv.switcherEl.querySelector<HTMLInputElement>(".pd-pop-search input");
    renderSwitcherContent(dv, dv.switcherEl, input?.value || "");
  }
}

/** Menu "⋯": Dashboard mới, import/export dashboard, import/export template, xoá dashboard này. */
export function openOverflowMenu(dv: DashboardView, e: MouseEvent): void {
  closeAllPopovers(dv);
  const menu = new Menu();
  menu.addItem((it) => it.setTitle(vt("Dashboard mới")).setIcon("plus").onClick(() => openSetupWizard(dv.app, dv.store, dv.registry.list(), () => dv.renderAll())));
  menu.addSeparator();
  menu.addItem((it) =>
    it.setTitle("Import dashboard…").setIcon("file-input").onClick(() => openImportDashboard(dv))
  );
  menu.addItem((it) =>
    it.setTitle("Export dashboard").setIcon("file-output").onClick(() => void exportActiveDashboard(dv))
  );
  menu.addSeparator();
  menu.addItem((it) =>
    it.setTitle("Import template…").setIcon("upload").onClick(() => openImportTemplate(dv))
  );
  menu.addItem((it) =>
    it.setTitle("Export template").setIcon("download").onClick(() => void exportActiveTemplate(dv))
  );
  menu.addItem((it) => it.setTitle(vt("Sao chép link trạng thái")).setIcon("link").onClick(() => void dv.copyStateLink()));
  menu.addSeparator();
  menu.addItem((it) =>
    it.setTitle(vt("Xoá dashboard này")).setIcon("trash-2").onClick(() => void deleteActiveDashboard(dv))
  );
  menu.showAtMouseEvent(e);
}

/** Thêm dashboard mới (từ template hoặc rỗng) — tách từ toolbar cũ. */
export function openAddDashboard(dv: DashboardView): void {
  new TemplatePickerModal(dv.app, dv.store.getCustomTemplates(), async (tpl) => {
    const n = dv.store.getAll().length + 1;
    const name = tpl ? tpl.name : `Dashboard ${n}`;
    if (tpl) await dv.store.addDashboardFromTemplate(name, "bundle" in tpl ? tpl.bundle : tpl.build());
    else await dv.store.addDashboard(name, []);
    dv.renderAll();
  }).open();
}

/** Xoá dashboard đang hoạt động — tách từ toolbar cũ. */
export async function deleteActiveDashboard(dv: DashboardView): Promise<void> {
  const active = dv.store.getActive();
  if (!active) return;
  if (dv.store.getAll().length <= 1) {
    new Notice(vt("Phải giữ lại ít nhất 1 dashboard"));
    return;
  }
  const ok = await confirmModal(dv.app, vt("Xoá dashboard \"{name}\"?", { name: active.name }));
  if (!ok) return;
  const removed = await dv.store.removeDashboard(active.id);
  if (!removed) {
    new Notice(vt("Không thể xoá dashboard này"));
    return;
  }
  dv.renderAll();
}

/** Khoá/mở khoá layout — tách từ toolbar cũ. */
export async function toggleLock(dv: DashboardView): Promise<void> {
  const current = dv.store.getActive();
  if (!current) return;
  const nextLocked = !current.locked;
  await dv.store.setDashboardLocked(current.id, nextLocked);
  if (nextLocked && dv.editMode) dv.editMode = false;
  dv.renderAll();
}
