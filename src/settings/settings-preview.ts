// Xem trước giao diện mặc định bằng chính CSS của dashboard (.pd-root + applyThemeSurface), nên thấy
// đúng kiểu thẻ / màu nhấn / ảnh nền sẽ ra. Nội dung là số thật trong vault, không bịa.
import { bgStyle } from "../data/dashboard-bg";
import { guardUrl } from "../data/net-gate";
import { applyThemeSurface } from "../themes";
import type { DashboardThemeConfig } from "../types";
import { vt } from "../i18n";

export interface PreviewFacts {
  stats: Array<[label: string, value: number]>;
  names: string[];
}

export function renderPreview(host: HTMLElement, theme: DashboardThemeConfig, facts: PreviewFacts, resolveImg: (src: string) => string, compact = false): void {
  host.empty();
  const root = host.createDiv({ cls: "pd-root pds-pv" + (compact ? " is-compact" : "") });
  applyThemeSurface(root, theme, activeDocument.body.classList.contains("theme-dark"));
  const main = root.createDiv({ cls: "pd-main" });
  const body = main.createDiv({ cls: "pd-body" });
  const bg = bgStyle(theme.background);
  const url = bg ? guardUrl(resolveImg(bg.src)) : "";
  if (bg && url) {
    const el = body.createDiv({ cls: "pd-bg" });
    el.style.backgroundImage = `url("${url.replace(/"/g, "%22")}")`;
    el.style.opacity = String(bg.opacity);
    if (bg.blur) el.style.filter = `blur(${bg.blur}px)`;
  }
  const g = body.createDiv({ cls: "pds-pv-grid" });
  const cardOf = (cls = "") => g.createDiv({ cls: "pd-widget " + cls }).createDiv({ cls: "pd-widget-body" });
  for (const [label, value] of facts.stats.slice(0, compact ? 2 : 4)) {
    const c = cardOf();
    c.createDiv({ cls: "pds-pv-k", text: label });
    c.createDiv({ cls: "pds-pv-n", text: String(value) });
  }
  if (compact) return;
  const list = cardOf("pds-pv-wide");
  list.createDiv({ cls: "pds-pv-k", text: "Dashboard" });
  for (const n of facts.names.slice(0, 3)) list.createDiv({ cls: "pds-pv-li", text: n });
  const ring = cardOf();
  ring.createDiv({ cls: "pds-pv-k", text: vt("Màu nhấn") });
  ring.createDiv({ cls: "pds-pv-donut" });
}
