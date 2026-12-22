// Header thương hiệu kiểu Pie Study: breadcrumb, logo SVG, tên + tagline, các kênh cộng đồng.
import { POM_CHANNELS, POM_ICONS } from "../pom-header";
import { POM_LOGO_SVG } from "./pom-logo";
import { prependSvgMarkup } from "../svg-markup";
import { vt } from "../i18n";

export function renderBrand(host: HTMLElement): void {
  const h = host.createDiv({ cls: "pds-brand" });
  const crumb = h.createDiv({ cls: "pds-crumb" });
  ["Pie Of Mind", "Pie Dashboard"].forEach((t) => { crumb.createSpan({ text: t }); crumb.createSpan({ cls: "pds-sep", text: "›" }); });
  crumb.createEl("b", { text: vt("Cài đặt") });
  const row = h.createDiv({ cls: "pds-brand-row" });
  prependSvgMarkup(row.createDiv({ cls: "pds-av" }), POM_LOGO_SVG);
  const tx = row.createDiv();
  tx.createDiv({ cls: "pds-nm", text: "Pie Dashboard" });
  tx.createDiv({ cls: "pds-ds", text: vt("Xây dashboard kéo-thả tùy biến cho vault Obsidian của bạn") });
  const links = h.createDiv({ cls: "pds-links" });
  for (const c of POM_CHANNELS) {
    const b = links.createEl("button", { cls: "pds-link" });
    prependSvgMarkup(b, POM_ICONS[c.icon]);
    b.createSpan({ text: c.label });
    b.onclick = () => window.open(c.url, "_blank");
  }
}
