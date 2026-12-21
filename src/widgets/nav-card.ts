import { setIcon } from "obsidian";
import type { WidgetDef } from "../registry";
import { linkAction, type LinkItem } from "./link-action";
import { asArr } from "../data/json-read";
import { renderAssetBackground, runLinkAction } from "./builtin-widgets";

/** Thẻ điều hướng: ảnh bìa có tiêu đề đè lên + danh sách link sát bên dưới, không khung thẻ
 *  (kiểu cột "Daily / Planners / Personal / Goals" của template Notion). Link dùng chung linkAction. */
export const navCardWidget: WidgetDef = {
  type: "nav-card",
  title: "Thẻ điều hướng",
  icon: "panels-top-left",
  desc: "Ảnh bìa + tiêu đề, link ngay bên dưới, không khung thẻ",
  defaultSize: { w: 3, h: 4 },
  category: "personal",
  shell: "bare",
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    { key: "kind", label: "Kiểu", type: "select", options: ["gradient", "image", "url"] },
    { key: "src", label: "Ảnh (vault / URL)", type: "vault-image" },
    { key: "position", label: "Vị trí ảnh", type: "select", options: ["center", "top", "bottom"] },
    { key: "items", label: "Các link", type: "link-items" },
    { key: "tone", label: "Tông màu", type: "select", options: ["blue", "amber", "green", "red", "slate", "teal", "pink"], group: "style" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-navcard");
    const cover = el.createDiv({ cls: "pdw-navcard-cover" });
    renderAssetBackground(cover.createDiv({ cls: "pdw-banner-media" }), ctx.app, c, "pdw-banner-img", (c.tone || "blue") as string);
    cover.createDiv({ cls: "pdw-navcard-title", text: (c.title || "Thẻ") as string });
    const items = asArr(c.items) as LinkItem[];
    const list = el.createDiv({ cls: "pdw-navcard-links" });
    for (const it of items) {
      const act = linkAction(it);
      const row = list.createDiv({ cls: "pdw-navcard-link" + (act.kind === "none" ? "" : " is-link") });
      setIcon(row.createSpan({ cls: "pdw-navcard-ic" }), String(it.icon || "arrow-up-right"));
      row.createSpan({ text: String(it.label || "Link") });
      if (act.kind !== "none") row.onclick = () => runLinkAction(ctx.app, act);
    }
  },
};
