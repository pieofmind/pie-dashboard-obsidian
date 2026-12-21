// #64 — chú giải đường tham chiếu, cùng khuôn chú giải So sánh (#59 `.pdw-cmp-legend`): mẫu nét chấm / dải + chữ.
export interface RefLegendItem { text: string; color: string; band: boolean }

export function paintRefLegend(el: HTMLElement, items: RefLegendItem[]): void {
  if (!items.length) return;
  const lg = el.createDiv({ cls: "pdw-cmp-legend pdw-ref-legend" });
  for (const it of items) {
    const row = lg.createSpan();
    row.createEl("i", { cls: it.band ? "is-band" : "is-dot", attr: { style: `--pd-ref:${it.color}` } });
    row.appendText(it.text);
  }
}
