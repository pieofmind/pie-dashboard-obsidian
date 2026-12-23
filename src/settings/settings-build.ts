// Đầu trang Cài đặt: thẻ "Dựng dashboard mới" và mũi tên cho dải cuộn ngang.
import { setIcon } from "obsidian";
import type PieDashboardPlugin from "../main";
import { ImportDashboardModal } from "../modals/import-dashboard-modal";
import { openSetupWizard } from "../setup-wizard-run";
import { vt } from "../i18n";

export function renderBuildCard(host: HTMLElement, plugin: PieDashboardPlugin, closeSettings: () => void): void {
  const card = host.createDiv({ cls: "pds-build" });
  const art = card.createDiv({ cls: "pds-build-art" });
  for (let i = 0; i < 5; i++) art.createEl("i");
  const body = card.createDiv();
  body.createEl("b", { text: vt("Dựng dashboard mới") });
  body.createEl("p", { text: vt("Trả lời 3 câu, Pie chọn widget và nguồn cho bạn. Hoặc cài một Gói dựng sẵn.") });
  const acts = body.createDiv({ cls: "pds-build-acts" });
  const pill = (icon: string, text: string, fn: () => void | Promise<void>, pri = false) => {
    const b = acts.createEl("button", { cls: "pds-pill" + (pri ? " is-pri" : "") });
    setIcon(b.createSpan(), icon);
    b.createSpan({ text });
    b.onclick = fn;
  };
  const store = plugin.store;
  const done = () => { closeSettings(); (plugin.app as unknown as { commands: { executeCommandById(id: string): boolean } }).commands.executeCommandById("pie-dashboard:open-main"); };
  pill("wand-sparkles", vt("Bắt đầu"), () => openSetupWizard(plugin.app, store, plugin.widgetDefs(), done), true);
  pill("package", vt("Gói dựng sẵn…"), () => { closeSettings(); plugin.openInstallPack(); });
  pill("compass", vt("Xem hướng dẫn nhanh"), () => { closeSettings(); void plugin.openTour(); });
  pill("file-up", vt("Nhập dashboard…"), () => new ImportDashboardModal(plugin.app, async (d) => {
    await store.importDashboard(d);
    done();
  }).open());
}

/** Bọc dải cuộn ngang: ẩn thanh cuộn, thêm mũi tên trái/phải chỉ hiện khi còn chỗ cuộn. */
export function scrollArrows(row: HTMLElement): void {
  const wrap = createDiv({ cls: "pds-scroll" });
  row.replaceWith(wrap);
  wrap.appendChild(row);
  const arrow = (dir: -1 | 1) => {
    const b = wrap.createEl("button", { cls: "pds-arr " + (dir < 0 ? "is-l" : "is-r"), attr: { "aria-label": dir < 0 ? vt("Trước") : vt("Sau") } });
    setIcon(b, dir < 0 ? "chevron-left" : "chevron-right");
    b.onclick = () => row.scrollBy({ left: dir * row.clientWidth * 0.8 });
    return b;
  };
  const l = arrow(-1), r = arrow(1);
  const sync = () => {
    l.toggle(row.scrollLeft > 4);
    r.toggle(row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
  };
  row.addEventListener("scroll", sync);
  window.requestAnimationFrame(sync);
}
