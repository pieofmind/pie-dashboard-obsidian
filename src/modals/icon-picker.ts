// MS — control chọn icon dùng chung (panel picker + input tay).
import { setIcon } from "obsidian";
import { ICON_CATALOG, isKnownIcon, searchIcons } from "../widgets/icon-catalog";
import { scopePopupToTheme } from "../themes";
import { vt } from "../i18n";

/**
 * S14.19 — bộ chọn icon lucide DÙNG CHUNG cho 4 field cấp widget (registry.ts, type="icon-pick":
 * section header/tile header/sticker/radar-quick-action) VÀ ô icon con của media-items
 * (renderMediaItemsField, itf.type==="icon") — KHÔNG viết 2 bản. Trước đây phải gõ tay tên icon,
 * gõ sai không tự biết vì icon không tra được (Nguyên 2026-07-23).
 */
export interface IconPickerOpts {
  host: HTMLElement;
  value: string;
  onChange: (icon: string) => void;
  /** Dùng phần tử có sẵn làm nút mở (vd icon trên tiêu đề thẻ) thay vì vẽ nút chọn riêng. */
  trigger?: HTMLElement;
}

/** Kích thước/khoảng cách panel — dùng cả khi định vị (JS) lẫn làm mốc so khớp CSS max-height. */
const ICONPICK_PANEL_W = 300;

const ICONPICK_GAP = 4;

const ICONPICK_PAD = 8;

const ICONPICK_MAX_H = 320;

/** Vẽ ô hiện icon đang chọn (setIcon + tên) — bấm mở lưới chọn có ô tìm kiếm, gom theo nhóm. */
export function renderIconPickerControl(o: IconPickerOpts): void {
  let current = o.value || "";
  let wrap: HTMLElement;
  let trigger: HTMLElement;
  let paintTrigger = () => {};
  if (o.trigger) {
    wrap = trigger = o.trigger;
  } else {
    wrap = o.host.createDiv({ cls: "pd-iconpick" });
    trigger = wrap.createDiv({ cls: "pd-iconpick-trigger", attr: { role: "button", "aria-label": vt("Chọn icon") } });
    const preview = trigger.createDiv({ cls: "pd-iconpick-preview" });
    const nameEl = trigger.createSpan({ cls: "pd-iconpick-name" });
    setIcon(trigger.createDiv({ cls: "pd-iconpick-chev" }), "chevron-down");
    paintTrigger = () => {
      preview.empty();
      setIcon(preview, current || "circle-dashed");
      nameEl.setText(current || vt("— chọn icon —"));
      nameEl.toggleClass("is-empty", !current);
    };
    paintTrigger();
  }

  let panelEl: HTMLElement | null = null;
  let outsideHandler: ((ev: MouseEvent) => void) | null = null;
  let scrollHandler: (() => void) | null = null;

  const closePanel = () => {
    panelEl?.remove();
    panelEl = null;
    if (outsideHandler) window.document.removeEventListener("mousedown", outsideHandler, true);
    if (scrollHandler) window.document.removeEventListener("scroll", scrollHandler, true);
    outsideHandler = null;
    scrollHandler = null;
    wrap.removeClass("is-open");
  };

  const addCell = (cellsHost: HTMLElement, ic: string) => {
    const cell = cellsHost.createDiv({ cls: "pd-iconpick-cell", attr: { role: "button", "aria-label": ic } });
    if (ic === current) cell.addClass("is-active");
    setIcon(cell, ic);
    cell.onclick = () => {
      current = ic;
      paintTrigger();
      o.onChange(ic);
      closePanel();
    };
  };

  /**
   * Định vị panel theo toạ độ TRIGGER trên viewport (không phải theo `.pd-iconpick` — panel đã
   * mount rời khỏi nó, xem lý do ở openPanel()). LẬT LÊN TRÊN trigger khi không đủ chỗ bên dưới
   * (modal hay thấp hơn 320px cần cho panel — Nguyên đo thực tế modal "Thao tác nhanh" cao
   * 750px, panel tràn 200px khi ghim cứng phía dưới).
   */
  const positionPanel = (panel: HTMLElement) => {
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - ICONPICK_GAP - ICONPICK_PAD;
    const spaceAbove = rect.top - ICONPICK_GAP - ICONPICK_PAD;
    const openUp = spaceBelow < 160 && spaceAbove > spaceBelow;
    const maxH = Math.max(120, Math.min(ICONPICK_MAX_H, openUp ? spaceAbove : spaceBelow));
    panel.style.width = `${Math.min(ICONPICK_PANEL_W, window.innerWidth - ICONPICK_PAD * 2)}px`;
    panel.style.maxHeight = `${maxH}px`;
    panel.style.left = `${Math.max(ICONPICK_PAD, Math.min(rect.left, window.innerWidth - ICONPICK_PANEL_W - ICONPICK_PAD))}px`;
    if (openUp) {
      panel.style.bottom = `${window.innerHeight - rect.top + ICONPICK_GAP}px`;
      panel.style.removeProperty("top");
    } else {
      panel.style.top = `${rect.bottom + ICONPICK_GAP}px`;
      panel.style.removeProperty("bottom");
    }
  };

  const openPanel = () => {
    if (panelEl) return;
    wrap.addClass("is-open");
    // Mount THẲNG vào document.body (KHÔNG phải con của wrap/modal) — modal Obsidian cuộn
    // (overflow: auto), panel nằm trong modal sẽ bị cắt cụt dù CSS có position gì đi nữa
    // (Nguyên đo thực tế: panel cao 950px bị modal cao 750px cắt còn 750px, chỉ thấy ô tìm
    // kiếm + 1 nhãn nhóm). position: fixed + z-index: var(--layer-menu) trong CSS thoát hẳn
    // khỏi modal, tự định vị bằng positionPanel() ở trên.
    const panel = window.document.body.createDiv({ cls: "pd-iconpick-panel" });
    scopePopupToTheme(panel, wrap); // panel ngoài .pd-scope → copy theme để token --pd-* phân giải
    panelEl = panel;
    positionPanel(panel);

    const search = panel.createDiv({ cls: "pd-iconpick-search" });
    setIcon(search.createSpan({ cls: "pd-iconpick-search-ic" }), "search");
    const input = search.createEl("input", { attr: { type: "text", placeholder: vt("Tìm icon…") } });

    const grid = panel.createDiv({ cls: "pd-iconpick-grid" });
    const paintGrid = (query: string) => {
      grid.empty();
      const q = query.trim();
      // Icon lạ (dữ liệu cũ, không có trong catalog) — hiện riêng để không mất, vẫn chọn lại được.
      if (current && !isKnownIcon(current) && !q) {
        const custom = grid.createDiv({ cls: "pd-iconpick-group" });
        custom.createDiv({ cls: "pd-iconpick-grouplbl", text: vt("ĐANG DÙNG (tuỳ chỉnh)") });
        addCell(custom.createDiv({ cls: "pd-iconpick-cells" }), current);
      }
      if (q) {
        const matches = searchIcons(q);
        if (!matches.length) {
          grid.createDiv({ cls: "pd-iconpick-empty", text: vt("Không tìm thấy icon khớp \"{query}\"", { query }) });
          return;
        }
        const group = grid.createDiv({ cls: "pd-iconpick-group" });
        const cells = group.createDiv({ cls: "pd-iconpick-cells" });
        matches.forEach((ic) => addCell(cells, ic));
        return;
      }
      ICON_CATALOG.forEach((g) => {
        const group = grid.createDiv({ cls: "pd-iconpick-group" });
        group.createDiv({ cls: "pd-iconpick-grouplbl", text: g.group.toUpperCase() });
        const cells = group.createDiv({ cls: "pd-iconpick-cells" });
        g.icons.forEach((ic) => addCell(cells, ic));
      });
    };
    input.addEventListener("input", () => paintGrid(input.value));
    paintGrid("");
    input.focus();

    outsideHandler = (ev: MouseEvent) => {
      if (!wrap.contains(ev.target as Node) && !panel.contains(ev.target as Node)) closePanel();
    };
    window.document.addEventListener("mousedown", outsideHandler, true);
    // Panel mount ở body, định vị theo toạ độ trigger đo LÚC MỞ — cuộn modal/trang sau đó làm
    // toạ độ đó sai, đóng luôn cho chắc thay vì để panel trôi lệch khỏi trigger.
    scrollHandler = () => closePanel();
    window.document.addEventListener("scroll", scrollHandler, true);
  };

  trigger.onclick = (e) => {
    e.stopPropagation();
    if (panelEl) closePanel();
    else openPanel();
  };
}
