// Widget ảnh/trang trí (banner, ảnh, collage, sticker, cột trang trí, danh sách liên kết, thẻ bìa) + helper nền/liên kết — tách từ builtin-widgets.ts (thuần di chuyển).
import { prependSvgMarkup, setSvgMarkup } from "../svg-markup";
import { guardUrl } from "../data/net-gate";
import { openNote } from "../prefs";
import { App, setIcon, TFile } from "obsidian";
import type { WidgetDef } from "../registry";
import { linkAction } from "./link-action";
import { asArr, str as toText } from "../data/json-read";
import { linkList, stickerTile } from "./workspace-render";
import { coverArt, markCoverHost } from "../views/cover-art";
import { vt } from "../i18n";

export function resolveVaultImage(app: App, src: string): string {
  const clean = src.replace(/^\[\[|\]\]$/g, "").trim();
  const linked = app.metadataCache.getFirstLinkpathDest(clean, "");
  if (linked) return app.vault.getResourcePath(linked);
  const byPath = app.vault.getAbstractFileByPath(clean);
  if (byPath instanceof TFile) return app.vault.getResourcePath(byPath);
  return guardUrl(src);
}

export function isUrl(src: string): boolean {
  return /^https?:\/\//.test(src);
}

export function renderAssetBackground(
  el: HTMLElement,
  app: App,
  c: Record<string, unknown>,
  cls: string,
  fallbackHue: string
): void {
  const src = (c.src || c.coverSrc || "") as string;
  const kind = c.kind || (src ? "image" : "gradient");
  if ((kind === "image" || kind === "url") && src) {
    const img = el.createEl("img", { cls });
    // Ảnh không có trong vault / URL chết → nền vẽ sẵn thay cho biểu tượng ảnh vỡ.
    img.onerror = () => {
      img.remove();
      prependSvgMarkup(el, coverArt((c.hue || c.tone || fallbackHue) as string, toText(c.title || cls)));
      markCoverHost(el);
    };
    img.src = kind === "url" || isUrl(src) ? src : resolveVaultImage(app, src);
    img.style.objectPosition = (c.position || c.coverPos || "center") as string;
  } else {
    setSvgMarkup(el, coverArt((c.hue || c.tone || fallbackHue) as string, toText(c.title || cls)));
    markCoverHost(el);
  }
}

export function runLinkAction(app: App, act: Exclude<ReturnType<typeof linkAction>, { kind: "none" }>): void {
  if (act.kind === "note") {
    openNote(app, act.value);
  } else if (act.kind === "command") {
    (app as unknown as { commands: { executeCommandById(id: string): boolean } }).commands.executeCommandById(act.value);
  } else {
    window.open(act.value, "_blank");
  }
}

export const bannerWidget: WidgetDef = {
  type: "banner",
  title: "Banner",
  icon: "panel-top",
  desc: vt("Ảnh/gradient ngang cho template"),
  defaultSize: { w: 12, h: 2 },
  category: "personal",
  flush: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "subtitle", label: vt("Mô tả"), type: "text" },
    { key: "kind", label: vt("Kiểu"), type: "select", options: ["gradient", "image", "url"] },
    { key: "src", label: vt("Ảnh (vault / URL)"), type: "vault-image" },
    { key: "position", label: vt("Vị trí ảnh"), type: "select", options: ["center", "top", "bottom"] },
    { key: "tone", label: vt("Tông màu"), type: "select", options: ["blue", "amber", "green", "red", "slate", "teal", "pink"], group: "style" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-banner");
    el.setAttribute("data-tone", (c.tone as string) || "blue");
    renderAssetBackground(el.createDiv({ cls: "pdw-banner-media" }), ctx.app, c, "pdw-banner-img", "blue");
    const copy = el.createDiv({ cls: "pdw-banner-copy" });
    if (c.subtitle) copy.createDiv({ cls: "pdw-banner-sub", text: c.subtitle as string });
    copy.createEl("h1", { cls: "pdw-banner-title", text: (c.title as string) || "Dashboard" });
  },
};

export const imageWidget: WidgetDef = {
  type: "image",
  title: vt("Ảnh"),
  icon: "image",
  desc: vt("Ảnh vault/URL hoặc gradient placeholder"),
  defaultSize: { w: 3, h: 3 },
  category: "personal",
  flush: true,
  fields: [
    { key: "title", label: vt("Nhãn"), type: "text" },
    { key: "kind", label: vt("Kiểu"), type: "select", options: ["gradient", "image", "url"] },
    { key: "src", label: vt("Ảnh (vault / URL)"), type: "vault-image" },
    { key: "position", label: vt("Vị trí ảnh"), type: "select", options: ["center", "top", "bottom"] },
    { key: "hue", label: vt("Màu gradient"), type: "select", options: ["blue", "amber", "green", "red", "slate", "teal", "pink"], group: "style" },
    { key: "tileLabel", label: vt("Tile: nhãn header (icon+chữ trên ô)"), type: "text" },
    { key: "tileIcon", label: "Tile: icon header", type: "icon-pick" },
    { key: "footer", label: vt("Tile: chân (vd New page)"), type: "text" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-image");
    // Chế độ "tile" (khớp mockup): header icon+nhãn TRÊN ô ảnh bo góc + footer mờ.
    if (c.tileLabel) {
      el.addClass("pdw-image--tile");
      const head = el.createDiv({ cls: "pdw-image-tilehead" });
      if (c.tileIcon) setIcon(head.createSpan({ cls: "pdw-image-tilehead-ic" }), toText(c.tileIcon));
      head.createSpan({ text: toText(c.tileLabel) });
      const media = el.createDiv({ cls: "pdw-image-tilemedia" });
      renderAssetBackground(media, ctx.app, c, "pdw-image-img", "amber");
      if (c.footer) {
        const foot = el.createDiv({ cls: "pdw-image-tilefoot" });
        setIcon(foot.createSpan({ cls: "pdw-image-tilefoot-ic" }), "plus");
        foot.createSpan({ text: toText(c.footer) });
      }
      return;
    }
    renderAssetBackground(el, ctx.app, c, "pdw-image-img", "amber");
    if (c.title) el.createSpan({ cls: "pd-chip pd-chip-onphoto pdw-image-label", text: c.title as string });
  },
};

function parseAssetItems(input: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(input)) return input.filter((item) => item && typeof item === "object") as Array<Record<string, unknown>>;
  if (typeof input !== "string" || !input.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(input);
    return asArr(parsed).filter((item) => item && typeof item === "object") as Array<Record<string, unknown>>;
  } catch {
    return [];
  }
}

export const collageWidget: WidgetDef = {
  type: "collage",
  title: "Collage",
  icon: "images",
  desc: vt("Bộ ảnh/sticker trang trí từ vault/URL hoặc gradient"),
  defaultSize: { w: 3, h: 5 },
  category: "personal",
  flush: true,
  fields: [
    { key: "title", label: vt("Nhãn"), type: "text" },
    {
      key: "items",
      label: vt("Các mảnh ghép"),
      type: "media-items",
      itemFields: [
        { key: "label", label: vt("Nhãn"), type: "text" },
        { key: "src", label: vt("Ảnh"), type: "vault-image" },
        { key: "hue", label: vt("Tông màu"), type: "hue" },
      ],
    },
    { key: "tone", label: vt("Tông màu"), type: "select", options: ["blue", "amber", "green", "red", "slate", "teal", "pink"], group: "style" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-collage");
    el.setAttribute("data-tone", (c.tone as string) || "pink");
    const items = parseAssetItems(c.items);
    const defaults: Array<Record<string, unknown>> = ["pink", "amber", "green", "teal", "red", "slate"].map((hue, i) => ({
      title: `${(c.title as string) || "piece"} ${i + 1}`,
      hue,
    }));
    (items.length ? items : defaults).slice(0, 8).forEach((item, i) => {
      const piece = el.createDiv({ cls: "pdw-collage-piece" });
      piece.setAttribute("data-i", String(i));
      renderAssetBackground(piece, ctx.app, item, "pdw-collage-img", toText(item.hue || c.tone || "pink"));
      if (item.label || item.title) piece.createSpan({ cls: "pdw-collage-label", text: String(item.label || item.title) });
    });
  },
};

export const stickerWidget: WidgetDef = {
  type: "sticker",
  title: "Sticker",
  icon: "badge",
  desc: vt("Sticker/icon trang trí nhỏ"),
  defaultSize: { w: 2, h: 2 },
  category: "personal",
  fields: [
    { key: "label", label: vt("Nhãn"), type: "text" },
    { key: "icon", label: "Icon", type: "icon-pick" },
    { key: "kind", label: vt("Kiểu"), type: "select", options: ["icon", "image", "url", "gradient"] },
    { key: "src", label: vt("Ảnh (vault / URL)"), type: "vault-image" },
    { key: "tone", label: vt("Tông màu"), type: "select", options: ["blue", "amber", "green", "red", "slate", "teal", "pink"], group: "style" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.setAttribute("data-tone", (c.tone as string) || "amber");
    const kind = c.kind || (c.src ? "image" : "icon");
    const media = (kind === "image" || kind === "url") && c.src ? (host: HTMLElement) => renderAssetBackground(host, ctx.app, c, "pdw-sticker-img", "amber") : undefined;
    stickerTile(el, c, media);
  },
};

export const decorColumnWidget: WidgetDef = {
  type: "decor-column",
  title: "Decor column",
  icon: "panel-right",
  desc: vt("Cột sticker/ảnh trang trí cho dashboard cá nhân"),
  defaultSize: { w: 2, h: 8 },
  category: "personal",
  flush: true,
  fields: [
    { key: "title", label: vt("Nhãn"), type: "text" },
    {
      key: "items",
      label: vt("Các ô trang trí"),
      type: "media-items",
      itemFields: [
        { key: "label", label: vt("Nhãn"), type: "text" },
        { key: "icon", label: "Icon", type: "icon" },
        { key: "src", label: vt("Ảnh"), type: "vault-image" },
        { key: "tone", label: vt("Tông màu"), type: "hue" },
      ],
    },
    { key: "tone", label: vt("Tông màu"), type: "select", options: ["blue", "amber", "green", "red", "slate", "teal", "pink"], group: "style" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-decorcol");
    el.setAttribute("data-tone", (c.tone as string) || "green");
    if (c.title) el.createDiv({ cls: "pdw-decorcol-title", text: c.title as string });
    const items = parseAssetItems(c.items);
    const defaults = [
      { label: "Study", icon: "graduation-cap", tone: "green" },
      { label: "Focus", icon: "timer", tone: "amber" },
      { label: "Notes", icon: "book-open", tone: "teal" },
      { label: "Mood", icon: "sparkles", tone: "pink" },
    ];
    (items.length ? items : defaults).slice(0, 10).forEach((item, i) => {
      const cell = el.createDiv({ cls: "pdw-decorcol-cell" });
      cell.setAttribute("data-i", String(i));
      if (item.src) {
        renderAssetBackground(cell, ctx.app, item, "pdw-decorcol-img", toText(item.tone || c.tone || "green"));
      } else {
        const icon = cell.createDiv({ cls: "pdw-decorcol-icon" });
        setIcon(icon, toText(item.icon || "sparkles"));
        if (item.label) cell.createSpan({ cls: "pdw-decorcol-label", text: toText(item.label) });
      }
    });
  },
};

export const linkListWidget: WidgetDef = {
  type: "link-list",
  title: "Link list",
  icon: "list-plus",
  desc: vt("Nhóm shortcut / quick add"),
  defaultSize: { w: 3, h: 3 },
  category: "business",
  // Bản gọn (rail): ô cao cố định làm danh sách dài bị cắt + hiện thanh cuộn → co theo nội dung.
  hugContent: (c) => c.compact === true || c.rail === true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "items", label: vt("Các mục"), type: "link-items" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    let raw = asArr(c.items);
    if (typeof c.items === "string") {
      try {
        const parsed: unknown = JSON.parse(c.items);
        if (Array.isArray(parsed)) raw = asArr(parsed);
      } catch {
        raw = [];
      }
    }
    // S14.3 — bấm item chạy hành động (mở note / lệnh / URL). Không có hành động → chỉ hiển thị.
    const KIND: Record<string, string> = { note: "note", command: "cmd", url: "url" };
    const rows = raw.map((entry) => {
      const it = entry as Record<string, unknown>;
      const act = linkAction(it);
      return {
        label: toText(it.label || it.text || "Link"),
        icon: toText(it.icon || "arrow-up-right"),
        desc: toText(it.desc || (act.kind === "none" ? "" : act.value)),
        kind: KIND[act.kind] || "",
        onClick: act.kind === "none" ? undefined : () => runLinkAction(ctx.app, act),
      };
    });
    linkList(el, c, rows, c.compact === true || c.rail === true);
  },
};

/** Card dự án có cover (ảnh vault/URL hoặc art theo hue) + progress. */
export const coverCardWidget: WidgetDef = {
  type: "cover-card",
  title: vt("Card dự án (cover)"),
  icon: "image",
  desc: vt("Card dự án có cover + progress"),
  defaultSize: { w: 2, h: 3 },
  category: "personal",
  flush: true,
  fields: [
    { key: "title", label: vt("Tên dự án"), type: "text" },
    { key: "sub", label: vt("Mô tả (vd 8/12 việc · P1)"), type: "text" },
    { key: "progress", label: vt("Tiến độ (0-100)"), type: "number" },
    { key: "status", label: vt("Nhãn góc (vd Active)"), type: "text" },
    { key: "coverKind", label: vt("Kiểu cover"), type: "select", options: ["gradient", "image", "url", "none"] },
    { key: "coverSrc", label: vt("Ảnh (vault / URL)"), type: "vault-image" },
    { key: "coverPos", label: vt("Vị trí ảnh"), type: "select", options: ["center", "top", "bottom"] },
    { key: "hue", label: vt("Màu gradient"), type: "select", options: ["blue", "amber", "green", "red", "slate", "teal"], group: "style" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-cover");
    el.setAttribute("data-hue", (c.hue as string) || "blue");
    const coverSrc = c.coverSrc as string;
    const kind = (c.coverKind || (coverSrc ? "image" : "gradient")) as string;
    if (kind !== "none") {
      const cover = el.createDiv({ cls: "pdw-cover-art" });
      if ((kind === "image" || kind === "url") && coverSrc) {
        const img = cover.createEl("img", { cls: "pdw-cover-img" });
        img.onerror = () => {
          img.remove();
          prependSvgMarkup(cover, coverArt((c.hue as string) || "blue", inst.id));
          markCoverHost(cover);
        };
        img.src = kind === "url" ? coverSrc : resolveVaultImage(ctx.app, coverSrc);
        if (c.coverPos) img.style.objectPosition = c.coverPos as string;
      } else {
        setSvgMarkup(cover, coverArt((c.hue as string) || "blue", inst.id));
        markCoverHost(cover);
      }
      if (c.status) cover.createSpan({ cls: "pd-chip pd-chip-onphoto", text: c.status as string });
    }
    const body = el.createDiv({ cls: "pdw-cover-body" });
    body.createDiv({ cls: "pdw-cover-title", text: (c.title as string) || vt("Dự án") });
    body.createDiv({ cls: "pdw-cover-sub", text: (c.sub as string) || "" });
    const p = Math.max(0, Math.min(100, Number(c.progress) || 0));
    body.createDiv({ cls: "pdw-cover-bar" }).createEl("i", { attr: { style: `width:${p}%` } });
  },
};
