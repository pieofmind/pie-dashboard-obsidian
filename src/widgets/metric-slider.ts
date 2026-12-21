// #55 (ADR-0012) — Thanh trượt chỉ số: hai tay kéo khoảng giá trị của Chỉ số chính, dải dưới thân thẻ.
// Chỉ gửi khoảng khi buông tay (change), kéo thì chỉ đổi chữ — tránh vẽ lại thẻ giữa lúc kéo.
export function renderMetricSlider(
  el: HTMLElement,
  bounds: [number, number],
  range: [number, number] | undefined,
  format: (n: number) => string,
  set: (r: [number, number] | undefined) => void
): void {
  const bar = el.createDiv({ cls: "pd-metric-slider" });
  const text = bar.createSpan({ cls: "pd-metric-slider-text" });
  const [lo, hi] = range ?? bounds;
  const mk = (v: number) =>
    bar.createEl("input", { cls: "pd-metric-range", attr: { type: "range", min: String(bounds[0]), max: String(bounds[1]), step: "any", value: String(v) } });
  const a = mk(lo);
  const b = mk(hi);
  const cur = (): [number, number] => {
    const x = Math.max(bounds[0], Math.min(Number(a.value), Number(b.value)));
    const y = Math.min(bounds[1], Math.max(Number(a.value), Number(b.value)));
    return [x, y];
  };
  const label = () => text.setText(`${format(cur()[0])} – ${format(cur()[1])}`);
  label();
  for (const i of [a, b]) {
    i.oninput = label;
    i.onchange = () => {
      const [x, y] = cur();
      set(x <= bounds[0] && y >= bounds[1] ? undefined : [x, y]);
    };
  }
}
