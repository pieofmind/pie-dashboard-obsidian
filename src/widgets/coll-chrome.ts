import { h, icon, mono } from "./life-kit";
import { vt } from "../i18n";

/* Khung card Collection theo thiết kế Workspace (collTools + srcFoot + card() của
   "Pie Dashboard - Widget Gallery (Workspace).html"): tiêu đề có icon, tag
   "COLLECTION · <VIEW>", dòng mô tả, hàng công cụ (tìm · lọc · 6 kiểu xem) và
   chân card ghi nguồn. Class cũ (pdw-coll-head/-tools/-switch/-swbtn/-search/
   -filterbtn, pdw-sec-*) giữ nguyên để CSS ẩn công cụ ở chế độ xem vẫn chạy. */

export type CollViewType = "list" | "table" | "gallery" | "calendar" | "board" | "timeline";

const VIEWS: Array<[CollViewType, string]> = [
  ["list", "list"],
  ["table", "table"],
  ["gallery", "layout-grid"],
  ["calendar", "calendar-days"],
  ["board", "kanban"],
  ["timeline", "git-commit-vertical"],
];
const VIEW_LABEL: Record<CollViewType, string> = { list: "List", table: "Table", gallery: "Gallery", calendar: "Calendar", board: "Board", timeline: "Timeline" };
const INSET = "var(--pd-card-2)";

export interface CollChromeOpts {
  title: string;
  icon: string;
  viewType: CollViewType;
  /** Chip nguồn (vd "type: project") — hiện ở chân card. */
  sourceTag: string;
  sub?: string;
  hideTools: boolean;
  onSearch: (text: string) => void;
  onSwitchView: (view: CollViewType) => void;
  /** ADR-0009 — có thì chân card hiện nút "Thêm bản ghi" (thấy cả ở chế độ xem, khác hàng công cụ). */
  onAddRecord?: () => void;
}

export interface CollChrome {
  /** Nơi renderView() vẽ nội dung. */
  body: HTMLElement;
  /** Đổi nhãn nút lọc + hành vi bấm (caller xoay vòng giá trị lọc). */
  setFilter: (label: string, onClick: () => void) => void;
  /** Cập nhật chân card: "<sourceTag> · <n> note". */
  setCount: (n: number) => void;
}

/** Nút "Thêm bản ghi" (ADR-0009) — dùng chung cho chân card và trạng thái trống. */
export function addRecordButton(parent: HTMLElement, onClick: () => void, style = ""): HTMLElement {
  const b = h(parent, "button", `display:inline-flex;align-items:center;gap:5px;height:auto;min-width:0;font:inherit;font-size:11px;font-weight:600;padding:4px 9px;border-radius:var(--pd-radius-ctl);border:1px solid var(--pd-card-border);background:none;box-shadow:none;color:var(--pd-muted);white-space:nowrap;cursor:pointer;${style}`);
  icon(b, "plus", 12);
  b.appendText(vt("Thêm bản ghi"));
  b.onclick = onClick;
  return b;
}

/**
 * AD-3 — đã gắn nguồn mà KHÔNG có bản ghi nào: nói thật là trống, CẤM rơi về dữ liệu mẫu
 * (mẫu chỉ dành cho widget chưa gắn nguồn). `onAdd` vắng mặt → `why` nói vì sao không tạo hộ được.
 */
export function emptyRecords(body: HTMLElement, why: string, onAdd?: () => void): void {
  const box = h(body, "div", "display:flex;flex-direction:column;align-items:center;gap:9px;padding:22px 0;text-align:center");
  h(box, "div", "font-size:12px;color:var(--pd-muted)", vt("Chưa có bản ghi nào"));
  if (onAdd) addRecordButton(box, onAdd);
  else h(box, "div", "font-size:11px;color:var(--pd-faint);max-width:280px", why);
}

export function collChrome(el: HTMLElement, o: CollChromeOpts): CollChrome {
  el.addClass("pdw-lp"); // token --pd-text/--pd-muted/--font-mono sống trong phạm vi .pdw-lp

  if (o.title) {
    const head = h(el, "div", "align-items:flex-start;justify-content:space-between;gap:12px;padding-bottom:8px;margin-bottom:10px;border-bottom:1px solid var(--pd-hair)", undefined, "pdw-coll-head pdw-coll-head--section");
    const t = h(head, "div", "font-size:13.5px;font-weight:600;display:flex;align-items:center;gap:8px;min-width:0");
    icon(t, o.icon, 15, "color:var(--pd-accent)");
    h(t, "span", "flex:0 1 auto;font-size:inherit", o.title, "pdw-sec-title");
    h(head, "span", "font-size:9.5px;font-family:var(--font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--pd-faint);border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-chip);padding:2px 7px;white-space:nowrap", `Collection · ${VIEW_LABEL[o.viewType] ?? o.viewType}`, "pdw-lp-type");
    h(el, "div", `font-size:11px;color:var(--pd-muted);margin:1px 0 ${o.hideTools ? 14 : 12}px${o.sub ? "" : ";min-height:0"}`, o.sub || "", "pdw-coll-sub");
  }

  let filterBtn: HTMLButtonElement | null = null;
  if (!o.hideTools) {
    // Hàng công cụ: CSS sẵn có ẩn .pdw-coll-tools/.pdw-coll-switch ngoài chế độ sửa → không đặt display inline lên chúng.
    // flex-wrap + tools tối thiểu 200px: widget hẹp thì bộ đổi kiểu xem xuống hàng, ô Tìm không bị bóp về 0.
    const bar = h(el, "div", "flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:12px", undefined, "pdw-coll-toolbar");
    const tools = h(bar, "div", "flex:1 1 200px;gap:8px;margin:0;min-width:0", undefined, "pdw-coll-tools");
    const box = h(tools, "label", `flex:1;min-width:0;display:flex;align-items:center;gap:7px;font-size:11.5px;color:var(--pd-faint);padding:5px 10px;background:${INSET};border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-ctl)`);
    icon(box, "search", 13);
    let timer: number | null = null;
    const search = h(box, "input", "flex:1;min-width:0;width:auto;height:auto;padding:0;border:0;background:none;box-shadow:none;font-size:11.5px;color:var(--pd-text)", undefined, "pdw-coll-search");
    search.type = "search";
    search.placeholder = vt("Tìm…");
    search.oninput = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => o.onSearch(search.value), 180);
    };
    filterBtn = h(tools, "button", "min-width:0;max-width:none;display:inline-flex;align-items:center;gap:5px;height:auto;font-size:11px;font-weight:600;padding:5px 10px;border-radius:var(--pd-radius-ctl);border:1px solid var(--pd-card-border);background:none;box-shadow:none;color:var(--pd-muted);white-space:nowrap;cursor:pointer", undefined, "pdw-coll-filterbtn");
    const sw = h(bar, "div", `gap:2px;padding:2px;margin:0;border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-ctl);background:${INSET}`, undefined, "pdw-coll-switch");
    VIEWS.forEach(([v, ic]) => {
      const on = v === o.viewType;
      const b = h(sw, "div", `width:24px;height:22px;display:grid;place-items:center;border-radius:calc(var(--pd-radius-ctl) - 2px);cursor:pointer;${on ? "background:var(--pd-accent);color:#fff" : "background:none;color:var(--pd-muted)"}`, undefined, "pdw-coll-swbtn" + (on ? " on" : ""));
      b.setAttribute("aria-label", v);
      icon(b, ic, 14);
      b.onclick = () => o.onSwitchView(v);
    });
  }

  const body = h(el, "div", "", undefined, "pdw-collection-body");
  const foot = o.sourceTag || o.onAddRecord ? h(el, "div", "display:flex;align-items:center;gap:6px;margin-top:12px;font-size:10.5px;color:var(--pd-faint);flex:0 0 auto") : null;
  const footText = foot && o.sourceTag ? (icon(foot, "database", 13), mono(h(foot, "span", "", o.sourceTag))) : null;
  if (foot && o.onAddRecord) addRecordButton(foot, o.onAddRecord, "margin-left:auto");

  return {
    body,
    setFilter(label, onClick) {
      if (!filterBtn) return;
      filterBtn.empty();
      icon(filterBtn, "filter", 12);
      filterBtn.appendText(label);
      filterBtn.setAttribute("aria-label", vt("Lọc: {label}", { label }));
      filterBtn.onclick = onClick;
    },
    setCount(n) {
      footText?.setText(`${o.sourceTag} · ${vt("{n} note", { n })}`);
    },
  };
}
