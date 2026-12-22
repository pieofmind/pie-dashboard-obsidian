// #49 (ADR-0012) — Thanh công cụ widget ở chế độ xem (kiểu Looker). Adapter chung (chart-contract.ts)
// gắn nó vào mọi Widget có Bind đang vẽ dữ liệu thật; CSS hiện nó khi rê chuột.
// Nút Xem chi tiết (#52), Sắp xếp (#50), Bộ lọc đang áp dụng (#51) đi vào `buttons` theo thứ tự đó;
// nút ⋮ luôn đứng cuối. Không có nút đổi loại trên thẻ (ADR-0012).
import { Menu, setIcon } from "obsidian";
import type { AggRow } from "../data/query";
import type { DataSpec } from "../data/source-types";
import type { FieldSpec } from "../types";
import type { SortSpec } from "../data/sort-rows";
import { optionLabel } from "../option-labels";
import type { DrillState } from "../data/drill";
import { vt } from "../i18n";

export interface ToolbarButton {
  act: string;
  icon: string;
  tooltip: string;
  /** Mờ, không bấm được (vd ↑ ↓ khi hết mức). */
  disabled?: boolean;
  run(evt: MouseEvent): void;
}

export interface ToolbarMenuItem {
  title: string;
  icon: string;
  run(): void;
}

/** Dựng thanh công cụ ở góc phải đầu thẻ: các nút riêng của Widget, rồi ⋮ mở menu thêm. */
export function renderWidgetToolbar(el: HTMLElement, buttons: ToolbarButton[], menu: ToolbarMenuItem[]): HTMLElement {
  el.addClass("pd-has-tb"); // thân thẻ làm gốc định vị cho thanh (CSS .pd-widget-body.pd-has-tb)
  const bar = el.createDiv({ cls: "pd-widget-tb" });
  const more: ToolbarButton = {
    act: "more",
    icon: "more-vertical",
    tooltip: vt("Thêm"),
    run(evt) {
      const m = new Menu();
      for (const it of menu) m.addItem((i) => i.setTitle(it.title).setIcon(it.icon).onClick(() => it.run()));
      m.showAtMouseEvent(evt);
    },
  };
  for (const b of [...buttons, more]) {
    const btn = bar.createEl("button", { cls: "clickable-icon", attr: { "data-act": b.act, "aria-label": b.tooltip } });
    if (b.disabled) btn.setAttribute("disabled", "");
    setIcon(btn, b.icon);
    btn.onclick = (evt) => {
      evt.stopPropagation();
      b.run(evt);
    };
  }
  return bar;
}

const csvCell = (v: string): string => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Hàng đã gộp → CSV; tên cột theo nhãn Field (thiếu thì khoá), Chỉ số theo nhãn tự đặt → nhãn Field. */
export function aggRowsToCsv(rows: AggRow[], spec: DataSpec, fields: FieldSpec[]): string {
  const label = (key: string) => fields.find((f) => f.key === key)?.label || key;
  const head = [
    ...(spec.dimension ? [label(spec.dimension.prop)] : []),
    ...(spec.breakdown ? [label(spec.breakdown.prop)] : []),
    ...spec.measures.map((m) => m.label || (m.prop ? label(m.prop) : vt("Số dòng"))),
  ];
  const lines = rows.map((r) => [
    ...(spec.dimension ? [r.dimension] : []),
    ...(spec.breakdown ? [r.breakdown ?? ""] : []),
    ...r.values.map((v) => (v === null ? "" : String(v))),
  ]);
  return [head, ...lines].map((cols) => cols.map(csvCell).join(",")).join("\r\n");
}

/** Tải CSV về máy (BOM để Excel đọc đúng tiếng Việt). */
export function downloadCsv(name: string, csv: string): void {
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = createEl("a");
  a.href = url;
  a.download = `${name.replace(/[\\/:*?"<>|]/g, "-")}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** #52 — hai nút Xem chi tiết ↑ ↓; về đúng mức mặc định thì bỏ mức tạm (undefined). */
export function drillButtons(st: DrillState, name: (level: string) => string, set: (level: string | undefined) => void): ToolbarButton[] {
  const go = (level: string) => set(level === st.def ? undefined : level);
  const btn = (act: string, icon: string, to: string | undefined, dir: string): ToolbarButton => ({
    act, icon, disabled: !to, tooltip: to ? `${dir}: ${name(to)}` : vt("Hết mức"), run: () => to && go(to),
  });
  return [btn("drill-up", "arrow-up", st.up, vt("Lên mức")), btn("drill-down", "arrow-down", st.down, vt("Xuống mức"))];
}

/** #52 — đầu thẻ khi đang ở mức khác mặc định: ↶ Đặt lại + tên mức. */
export function renderDrillReset(bar: HTMLElement, label: string, reset: () => void): void {
  bar.addClass("pd-widget-tb--reset"); // thanh luôn hiện khi đang ở mức khác mặc định
  const b = bar.createEl("button", { cls: "pd-drill-reset", text: vt("↶ Đặt lại · {label}", { label }), attr: { "aria-label": vt("Về mức chi tiết mặc định") } });
  b.onclick = (evt) => {
    evt.stopPropagation();
    reset();
  };
}

/** #50 — nút Sắp xếp: menu chọn Field (Phương diện / từng Chỉ số) × chiều; áp ngay thành sắp xếp tạm. */
export function sortButton(spec: DataSpec, fields: FieldSpec[], current: SortSpec | undefined, set: (s: SortSpec | undefined) => void): ToolbarButton {
  const label = (key: string) => fields.find((f) => f.key === key)?.label || key;
  const targets: Array<{ name: string; by: SortSpec["by"]; measureIndex?: number }> = [
    ...(spec.dimension ? [{ name: label(spec.dimension.prop), by: "dimension" as const }] : []),
    ...spec.measures.map((m, i) => ({ name: m.label || (m.prop ? label(m.prop) : vt("Số dòng")), by: "measure" as const, measureIndex: i })),
  ];
  return {
    act: "sort",
    icon: "arrow-down-a-z",
    tooltip: vt("Sắp xếp"),
    run(evt) {
      const m = new Menu();
      for (const t of targets)
        for (const dir of ["asc", "desc"] as const) {
          const next: SortSpec = t.by === "dimension" ? { by: "dimension", dir } : { by: "measure", measureIndex: t.measureIndex, dir };
          const on = !!current && current.by === next.by && current.dir === dir && (next.by === "dimension" || (current.measureIndex ?? 0) === t.measureIndex);
          m.addItem((i) => i.setTitle(`${t.name} · ${optionLabel(dir)}`).setChecked(on).onClick(() => set(next)));
        }
      if (current) {
        m.addSeparator();
        m.addItem((i) => i.setTitle(vt("Về sắp xếp mặc định")).setIcon("undo-2").onClick(() => set(undefined)));
      }
      m.showAtMouseEvent(evt);
    },
  };
}

/** #55 — nút Chỉ số tuỳ chọn: menu đánh dấu các Chỉ số đang vẽ; bỏ nốt Chỉ số cuối = về cấu hình đã lưu. */
export function metricsButton(names: string[], drawn: number[], set: (pick: number[]) => void): ToolbarButton {
  return {
    act: "metrics",
    icon: "list-checks",
    tooltip: vt("Chỉ số"),
    run(evt) {
      const m = new Menu();
      names.forEach((name, i) => {
        const on = drawn.includes(i);
        m.addItem((it) => it.setTitle(name).setChecked(on).onClick(() => set(on ? drawn.filter((x) => x !== i) : [...drawn, i])));
      });
      m.showAtMouseEvent(evt);
    },
  };
}
