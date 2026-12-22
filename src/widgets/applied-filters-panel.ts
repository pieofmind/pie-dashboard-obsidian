// #51 — Bảng trượt bên phải dashboard liệt kê điều kiện đang tác động lên một Widget (khung .pd-pop sẵn có).
import { setIcon } from "obsidian";
import type { AppliedRow } from "../data/applied-filters";
import type { FilterClause } from "../data/source-types";
import { vt } from "../i18n";

const GROUPS: Array<{ kind: AppliedRow["kind"]; label: string }> = [
  { kind: "own", label: vt("Bộ lọc riêng của Widget (sửa trong chế độ sửa)") },
  { kind: "control", label: vt("Bộ lọc trên Dashboard") },
  { kind: "cross", label: vt("Cross-filter từ Widget khác") },
  { kind: "drill", label: vt("Mức Xem chi tiết") },
  { kind: "metric", label: vt("Chỉ số tuỳ chọn · Thanh trượt") },
];

export function renderAppliedFiltersPanel(
  host: HTMLElement,
  opts: { title: string; rows: AppliedRow[]; onRemove(clause: FilterClause): void; onResetDrill?(): void; onResetMetric?(key: "pick" | "range"): void; onClose(): void }
): HTMLElement {
  const pop = host.createDiv({ cls: "pd-pop pd-applied-panel" });
  const head = pop.createDiv({ cls: "pd-pop-head pd-applied-head" });
  head.createSpan({ text: vt("Bộ lọc đang áp dụng · {title}", { title: opts.title }) });
  const close = head.createEl("button", { cls: "clickable-icon pd-applied-close", attr: { "aria-label": vt("Đóng") } });
  setIcon(close, "x");
  close.onclick = () => opts.onClose();
  const list = pop.createDiv({ cls: "pd-pop-list" });
  if (!opts.rows.length) list.createDiv({ cls: "pd-pop-empty", text: vt("Không có điều kiện nào đang áp dụng lên Widget này.") });
  for (const g of GROUPS) {
    const rows = opts.rows.filter((r) => r.kind === g.kind);
    if (!rows.length) continue;
    list.createDiv({ cls: "pd-pop-grouplabel", text: g.label });
    for (const r of rows) {
      const row = list.createDiv({ cls: "pd-dm-row pd-applied-row" });
      row.createDiv({ cls: "pd-dm-row-nm" }).createEl("b", { text: r.text });
      if (!r.removable) continue;
      const x = row.createEl("button", { cls: "clickable-icon pd-applied-x", attr: { "aria-label": vt("Bỏ {text}", { text: r.text }) } });
      setIcon(x, "x");
      x.onclick = () => (r.clause ? opts.onRemove(r.clause) : r.key ? opts.onResetMetric?.(r.key) : opts.onResetDrill?.());
    }
  }
  return pop;
}

/** #58 — Bảng cấp dashboard mở từ nút "Xem tác động": Cross-filter đang có + Widget nào bị/không bị lọc (màn 12). */
export function renderCrossImpactPanel(
  host: HTMLElement,
  opts: {
    sources: Array<{ icon: string; title: string; text: string; clause: FilterClause }>;
    targets: Array<{ title: string; on: boolean; text: string }>;
    onRemove(clause: FilterClause): void;
    onClose(): void;
  }
): HTMLElement {
  const pop = host.createDiv({ cls: "pd-pop pd-applied-panel pd-cf-panel" });
  const head = pop.createDiv({ cls: "pd-pop-head pd-applied-head" });
  head.createSpan({ text: vt("Các bộ lọc đang áp dụng") });
  const close = head.createEl("button", { cls: "clickable-icon pd-applied-close", attr: { "aria-label": vt("Đóng") } });
  setIcon(close, "x");
  close.onclick = () => opts.onClose();
  const row = (sec: HTMLElement, icon: string, title: string, text: string) => {
    const r = sec.createDiv({ cls: "pd-dm-row pd-applied-row" });
    setIcon(r.createDiv({ cls: "pd-dm-row-ico" }), icon);
    const nm = r.createDiv({ cls: "pd-dm-row-nm" });
    nm.createEl("b", { text: title });
    nm.createSpan({ text });
    return r;
  };
  const src = pop.createDiv({ cls: "pd-ap-sec" });
  src.createDiv({ cls: "pd-ap-lbl", text: vt("Lọc chéo") });
  for (const s of opts.sources) {
    const x = row(src, s.icon, s.title, s.text).createEl("button", { cls: "clickable-icon pd-applied-x", attr: { "aria-label": vt("Bỏ") } });
    setIcon(x, "x");
    x.onclick = () => opts.onRemove(s.clause);
  }
  const tgt = pop.createDiv({ cls: "pd-ap-sec" });
  tgt.createDiv({ cls: "pd-ap-lbl", text: vt("Tác động lên") });
  for (const t of opts.targets) row(tgt, t.on ? "filter" : "filter-x", t.title, t.text);
  return pop;
}
