// #59 — Mũi tên so kỳ: hướng theo dấu số; màu theo hướng tốt của Measure (Vai trò Trạng thái), không khai → trung tính.
import { setIcon } from "obsidian";
import type { Delta } from "../data/compare-period";

export function paintDelta(parent: HTMLElement, d: Delta): HTMLElement {
  const el = parent.createSpan({ cls: "pd-cmp" + (d.pct === null ? " is-na" : d.tone ? ` is-${d.tone}` : "") });
  if (d.pct === null) {
    el.setText(d.text === "—" ? `— ${d.note}` : `${d.text} · ${d.note}`);
    return el;
  }
  setIcon(el.createSpan({ cls: "pd-cmp-ic" }), d.pct >= 0 ? "trending-up" : "trending-down");
  el.createEl("b", { text: d.text });
  if (d.note) el.createEl("small", { text: d.note });
  return el;
}
